---
name: severity-is-not-probability
description: "how should I argue a defect's severity / is this bug worth fixing if it is unlikely / low probability so deprioritize / rare defect triage / likelihood versus impact for data loss / silent unrecoverable defect ranking / cheap mitigation rare bug / prioritizing silent data-loss paths / does a rare bug matter / severity assessment method for rare failures / arguing impact not odds / when is a low-chance defect urgent / risk carries on impact and recoverability not likelihood / probability based severity arguments / the odds are tiny why fix it / compute the 1e-9 chance and ignore it / rare but catastrophic defect policy / how to rank a silent data-loss bug / impact over likelihood triage"
ocd: 2026-10-05
lmd: 2026-10-05
publish-globally: false
metadata:
  node_type: memory
  type: reference
  tier: aspect
---

# severity-is-not-probability


^ATOM-8KZ0-WNEF [desc: "arguing severity from probability invites deprioritization — carry it on silent + unrecoverable + cheap-mitigation, and check the likelier failure is something else", keywords: is_this_bug_worth_fixing low_probability_defect how_to_argue_severity rare_bug_deprioritize likelihood_versus_impact silent_data_loss_ranking cheap_mitigation_rare_bug the_odds_are_tiny 1e-9_collision_risk severity_from_probability_wrong likelier_failure_something_else conformance_failure_fires_every_time impact_over_odds_triage rare_catastrophic_defect_policy silent_unrecoverable_mitigation compute_the_probability_and_ignore_it data_loss_defect_priority rare_event_severity_assessment prioritize_by_failure_mode_not_odds, type: feedback, ocd: 2026-10-05, lmd: 2026-10-05]

Carry a defect's severity on impact — silent + unrecoverable + cheap-to-mitigate — never on its probability. A low per-event chance (~1e-9) invites deprioritization while the real exposure is the failure mode that fires every time. Always check whether the LIKELIER failure is something else entirely: the case that taught this was a case-sensitive TRDD-id collision check on a mixed-case board — the deterministic conformance miss (76% of the board unreadable to the lookup) was the actual data-loss path, not the ~1e-9 collision it was guarding.


## See also

- [[trdd-id-and-approval-vocabulary]]

## Notes and lessons learned
