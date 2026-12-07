# Standardized Review Protocol Roadmap Status

Tracking integrated progress for the six-milestone decoupling effort defined in
[`docs/superpowers/specs/2026-12-06-review-protocol-design.md`](superpowers/specs/2026-12-06-review-protocol-design.md).

## Milestone Status

| Milestone | Scope | Repository | Status | Integrated Revision | Artifacts | Verification Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| M1 | Canonical XDG layout, addressing rules, versioned schemas, lockfile contract, commit policy, fixtures, and `review_store.py` | `avandar` | Complete | Merged prior to runthrough | [M1 Spec](superpowers/specs/2026-12-06-review-protocol-design.md), [M1 Plan](superpowers/plans/2026-12-06-review-protocol-m1.md) | 24/24 canonical helper tests |
| M2 | Lift-and-shift `scripts/dif` into `apps/difit-wrapper` with repo lint, workspace, and CI wiring and zero upward `agent-skills/` refs | `avandar` | Complete | `1fcb092d` | [M2 Spec](superpowers/specs/2026-12-06-difit-wrapper-m2-design.md), [M2 Plan](superpowers/plans/2026-12-06-difit-wrapper-m2.md) | `difit-wrapper` Rust lint, tests, and decoupling guard |
| M3 | Split monolithic `/diff-review` into three tool-agnostic public skills (`review-prep`, `review-critique`, `review-respond`) with vendored helper drift and zero-coupling tests | `avandar` | Complete | `5c566efd` | [M3 Spec](superpowers/specs/2026-12-06-review-skills-m3-design.md), [M3 Plan](superpowers/plans/2026-12-06-review-skills-m3.md), [M3 Walkthrough](code-walkthroughs/2026-12-06_m3-review-skills.md) | 163 review-skills tests (Python 3.10.22 and 3.15.2), 49 legacy `diff-review` tests, `pnpm lint`, `pnpm type-check`, `avandar-code-review`, Codex final review, real `npx skills add` standalone installs, and PDF E2E check |
| M4 | Adapt `apps/difit-wrapper` to the M1 schemas, XDG layout, and M3 skills | `avandar` | Complete | `2958ed65` | [M4 Spec](superpowers/specs/2026-12-07-difit-wrapper-m4-design.md), [M4 Plan](superpowers/plans/2026-12-07-difit-wrapper-m4.md), [M4 Walkthrough](code-walkthroughs/2026-12-07_m4-difit-wrapper.md) | `cargo fmt --check`, strict `clippy`, 649+ Rust tests + live `web_shell_live` smoke, 49 frontend tests, `cargo build --release`, `review-skills` suite (163 tests), `pnpm lint`, agent sync checks, byte-identical M1 fixtures, `avandar-code-review`, independent branch reviews, and independent walkthrough |
| M5 | Adapt `AvandarLabs/ava-review.nvim` to the M1 schemas, XDG layout, and M3 skills | `ava-review.nvim` | Complete | `cacee3d6` (status `a8bdcacf`) | `ava-review.nvim` M5 spec, plan, and walkthrough | `just check`, `just build`, 4/4 `helper_interop` tests against canonical `review_store.py`, `avandar-code-review`, final review, and independent walkthrough |
| M6 | Optional companion artifact UI in `ava-review.nvim` (M6a), legacy `/diff-review` retirement and `.difit/` cleanup in `avandar` (M6b) | `ava-review.nvim` + `avandar` | In progress | - | - | - |

## Notes and Deferred Items

- Legacy `/diff-review` and `.difit/` remain operational until M6 retires them.
- Branch protection adding the new `review-skills` CI job as a required check lives outside this repository and is deferred to post-run repository settings.
- Users with legacy personal voice override files under `~/.diff-review/` copy them once to `${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/`.
