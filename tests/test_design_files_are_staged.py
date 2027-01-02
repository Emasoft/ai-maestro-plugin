"""Every script that writes a file under design/ also stages it (issue #81).

A design file left untracked cannot be recovered by git. Real scripts and real
git repos; only the git timeout is injected, because it cannot be produced reliably.
"""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

import pytest

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts" / "prrd-trdd"
sys.path.insert(0, str(SCRIPTS))

import prrd_lib  # noqa: E402  (sys.path mutation above is intentional)


def _git(root: Path, *args: str) -> str:
    """Run git in ``root`` and return its output."""
    done = subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True, timeout=60, check=True)
    return done.stdout


def _script(root: Path, name: str, *args: str) -> subprocess.CompletedProcess[str]:
    """Run one of the design scripts inside ``root`` without any manager token."""
    env = {k: v for k, v in os.environ.items() if k not in ("AID_AUTH", "AMAMA_PRRD_TRUST")}
    return subprocess.run(
        [sys.executable, str(SCRIPTS / name), *args], cwd=root, env=env, capture_output=True, text=True, timeout=120
    )


def _ok(done: subprocess.CompletedProcess[str]) -> None:
    assert done.returncode == 0, done.stderr


def _assert_all_staged(root: Path) -> None:
    """Nothing under design/ is untracked or differs from the index."""
    assert _git(root, "ls-files", "--others", "--", "design") == ""
    assert _git(root, "diff", "--name-only", "--", "design") == ""


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    """An empty git repo with the design folders created by the real script."""
    _git(tmp_path, "init", "-q")
    _ok(_script(tmp_path, "bootstrap_design.py", str(tmp_path)))
    return tmp_path


def test_bootstrap_stages_its_markers(repo: Path) -> None:
    """The .gitkeep files are in the index, not just visible to git."""
    assert "design/tasks/.gitkeep" in _git(repo, "ls-files")
    _assert_all_staged(repo)


def test_prrd_writers_stage_the_prrd(repo: Path) -> None:
    """Creating the PRRD and then adding a rule both leave it fully staged."""
    _ok(_script(repo, "get-prrd.py", "--init"))
    _assert_all_staged(repo)
    _ok(_script(repo, "prrd-edit.py", "--user", "add", "silver", "a new rule"))
    assert "a new rule" in _git(repo, "show", ":design/requirements/PRRD.md")
    _assert_all_staged(repo)


def test_proposal_is_staged(repo: Path) -> None:
    """A filed proposal is a new file, so it must be added."""
    _ok(_script(repo, "get-prrd.py", "--init"))
    _ok(_script(repo, "prrd-edit.py", "propose", "--proposes", "add", "silver", "a proposal"))
    assert "design/requirements/proposals/PROPOSAL-" in _git(repo, "ls-files")
    _assert_all_staged(repo)


@pytest.mark.parametrize("tracked", [True, False])
def test_approved_card_is_staged_with_its_new_content(repo: Path, tracked: bool) -> None:
    """git mv keeps the old content in the index; the new column must be there."""
    name = "TRDD-20260101_000000+0000-ABCD1234-x.md"
    card = repo / "design" / "proposals" / name
    card.write_text("---\ntrdd-id: ABCD1234\ntitle: x\ncolumn: proposal\n---\n\n# x\n", encoding="utf-8")
    if tracked:
        _git(repo, "add", f"design/proposals/{name}")
    _ok(_script(repo, "amama_proposal_approvals.py", "--project", str(repo), "approve", "ABCD1234", "--user"))
    assert "column: planned" in _git(repo, "show", f":design/tasks/{name}")
    _assert_all_staged(repo)


def test_only_the_written_file_is_staged(repo: Path) -> None:
    """Other untracked files next to it stay out of the index."""
    (repo / "design" / "requirements" / "private.txt").write_text("x", encoding="utf-8")
    _ok(_script(repo, "get-prrd.py", "--init"))
    assert _git(repo, "ls-files", "--others", "--", "design").split() == ["design/requirements/private.txt"]


def test_ignored_design_is_written_but_never_forced(tmp_path: Path) -> None:
    """A private, ignored design folder keeps working and stays out of git."""
    _git(tmp_path, "init", "-q")
    (tmp_path / ".gitignore").write_text("design/requirements/\n", encoding="utf-8")
    done = _script(tmp_path, "get-prrd.py", "--init")
    _ok(done)
    assert "not staged" in done.stderr
    assert (tmp_path / "design" / "requirements" / "PRRD.md").is_file()
    assert _git(tmp_path, "ls-files") == ""


def test_works_outside_git(tmp_path: Path) -> None:
    """Without a repo the scripts still write their files, without a warning."""
    done = _script(tmp_path, "bootstrap_design.py", str(tmp_path))
    _ok(done)
    assert done.stderr == ""


def test_failed_add_is_loud(repo: Path) -> None:
    """A locked index gives exit 5 and says that the file was already written."""
    (repo / ".git" / "index.lock").write_text("", encoding="utf-8")
    done = _script(repo, "get-prrd.py", "--init")
    assert done.returncode == 5
    assert "was written, but git add failed" in done.stderr
    assert (repo / "design" / "requirements" / "PRRD.md").is_file()


def test_slow_git_is_loud(repo: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]) -> None:
    """A git call that times out gives exit 5 and the command to run by hand."""

    def too_slow(cmd: list[str], **kwargs: object) -> None:
        raise subprocess.TimeoutExpired(cmd, 6)

    monkeypatch.setattr(prrd_lib.subprocess, "run", too_slow)
    with pytest.raises(SystemExit) as stopped:
        prrd_lib.stage_in_git(repo / "design" / "tasks" / ".gitkeep")
    assert stopped.value.code == 5
    assert "run: git add --" in capsys.readouterr().err


def test_git_calls_fit_inside_the_lock_wait(repo: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Staging runs under prrd_lock, so its calls together must end before a waiter gives up."""
    allowed: list[float] = []
    real_run = subprocess.run

    def recorded(cmd: list[str], **kwargs: float) -> subprocess.CompletedProcess[str]:
        allowed.append(kwargs["timeout"])
        return real_run(cmd, **kwargs)  # type: ignore[call-overload,no-any-return]

    monkeypatch.setattr(prrd_lib.subprocess, "run", recorded)
    prrd_lib.stage_in_git(repo / "design" / "tasks" / ".gitkeep")
    assert len(allowed) == 3
    assert sum(allowed) < prrd_lib._LOCK_MAX_WAIT_S
