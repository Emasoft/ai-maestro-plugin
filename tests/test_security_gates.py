"""Tests for the secret-scan and bandit gates in scripts/publish.py.

These gates decide whether a push or a release can proceed, so each one is
checked both ways: it blocks on a real finding and passes on a clean repo.

No mocks: every test runs the real scanner on a throwaway git repo. gitleaks is
not installed on the CI runners, so the two tests that need it are skipped
there; the test for a missing gitleaks runs everywhere.
"""
from __future__ import annotations

import inspect
import random
import shutil
import string
import subprocess
import sys
from pathlib import Path

import pytest

# Make scripts/ importable without installing the plugin as a package.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import publish  # noqa: E402  (sys.path mutation above is intentional)

needs_gitleaks = pytest.mark.skipif(shutil.which("gitleaks") is None, reason="gitleaks not installed")


def _repo(root: Path, name: str, text: str) -> Path:
    """Create a git repo in ``root`` holding one committed file."""
    (root / name).write_text(text, encoding="utf-8")
    identity = ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false"]
    for args in (["init", "-q"], ["add", name], [*identity, "commit", "-q", "--no-verify", "-m", "x"]):
        subprocess.run(["git", *args], cwd=root, check=True, timeout=60)
    return root


def _fake_token() -> str:
    """A GitHub-shaped token built at run time, so this file never holds one."""
    rng = random.Random(7)
    return "gh" + "p_" + "".join(rng.choices(string.ascii_letters + string.digits, k=36))


def test_missing_gitleaks_blocks(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Without gitleaks on PATH both the scan and the combined gate fail."""
    monkeypatch.setenv("PATH", str(tmp_path))
    assert publish.run_secret_scan(tmp_path) != 0
    assert publish.security_gates_pass(tmp_path) is False


@needs_gitleaks
def test_secret_in_history_blocks_even_with_allow_comment(tmp_path: Path) -> None:
    """A committed token blocks, and an inline allow comment does not exempt it."""
    root = _repo(tmp_path, "a.py", f'TOKEN = "{_fake_token()}"  # gitleaks:allow\n')
    assert publish.run_secret_scan(root) != 0
    assert publish.security_gates_pass(root) is False


def test_bandit_blocks_on_a_finding(tmp_path: Path) -> None:
    """A tracked file that runs a shell string is reported by bandit."""
    root = _repo(tmp_path, "a.py", "import subprocess\nsubprocess.run('ls ' + input(), shell=True)\n")
    assert publish.run_bandit(root) == 1


def test_bandit_passes_on_clean_code(tmp_path: Path) -> None:
    """A harmless tracked file gives exit 0, so the failure above is a real finding."""
    assert publish.run_bandit(_repo(tmp_path, "a.py", "X = 1\n")) == 0


@needs_gitleaks
def test_clean_repo_passes_both_gates(tmp_path: Path) -> None:
    """The combined gate passes when neither scanner finds anything."""
    assert publish.security_gates_pass(_repo(tmp_path, "a.py", "X = 1\n")) is True


def test_failed_gate_stops_the_release(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """The release stage exits instead of continuing when a gate fails."""
    monkeypatch.setenv("PATH", str(tmp_path))
    with pytest.raises(SystemExit) as stopped:
        publish.stage_security(tmp_path)
    assert stopped.value.code == 1


def test_both_publish_paths_call_the_gates() -> None:
    """The pre-push gate and the release pipeline each call the security gates."""
    callers = {
        name
        for name, func in inspect.getmembers(publish, inspect.isfunction)
        if {"security_gates_pass", "stage_security"} & set(func.__code__.co_names)
    }
    assert callers == {"stage_security", "run_gate", "main"}
