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
| M6 | Optional companion artifact UI in `ava-review.nvim` (M6a), legacy `/diff-review` retirement and `.difit/` cleanup in `avandar` (M6b) | `ava-review.nvim` + `avandar` | Complete | `a581ef54` (M6a in `ava-review.nvim`), `07679193` (M6b in `avandar`) | M6a: `ava-review.nvim` spec, plan, and walkthrough. M6b: [Spec](superpowers/specs/2026-12-07-legacy-diff-review-retirement-m6-design.md), [Plan](superpowers/plans/2026-12-07-legacy-diff-review-retirement-m6.md), [Walkthrough](code-walkthroughs/2026-12-07_m6-legacy-cleanup.md) | M6a: `just check`, `just build` (`v0.11.0`, RPC v16), `helper_interop` 4/4, real `review-prep` `companion_interop` 1/1, `avandar-code-review`, independent final review, and independent `review-prep` walkthrough. M6b: `cargo fmt --check`, strict Clippy, 676 Rust tests plus the live difit test, release build, launcher syntax and help, 163 review-skill tests, `pnpm lint`, `pnpm type-check`, 30 CI matcher tests, frontend sync and skill linking, changed-files formatter, fixture byte parity, Avandar code review, independent final review, and independent `review-prep` walkthrough |

## Notes and Deferred Items

- M6b retired the legacy `/diff-review` skill and every `.difit/` access in
  `dif`. Migration guidance follows below.
- Branch protection adding the new `review-skills` CI job as a required check lives outside this repository and is deferred to post-run repository settings.
- Users with legacy personal voice override files under `~/.diff-review/` copy them once to `${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/`.
- After M6, `review-prep` writes a walkthrough as a controller round with
  routed subagents. See
  [the controller design](superpowers/specs/2026-12-10-review-prep-controller-design.md).
- Deferred follow-up outside this repository: the global Super Wrapper
  finishing step still runs `/diff-review` in Initial mode to produce code
  walkthroughs. Once M6b lands, that step finds no skill and skips itself, so
  finishing runs produce no walkthrough until the step points at
  `review-prep`.

## Migrating from `/diff-review`

1. **Skill commands.** `/diff-review` no longer exists. Use the skill that
   matches what you asked for:

   | You used to ask `/diff-review` to | Use |
   | --- | --- |
   | Prepare a review (Initial) | `review-prep` |
   | Review a pull request or local diff as the reviewer | `review-critique` |
   | Answer open comments (Continue) | `review-respond` |
   | Regenerate the guide or manage viewed files | `review-prep` (guide mode) |
   | Reprint the summary | `review-prep` (summary) |
   | Write a walkthrough | `review-prep` (walkthrough) |
   | Clean up stale review state | `review-prep` (cleanup, XDG only) |

   `pnpm diff-review` still opens the `dif` viewer, which prompts these skills
   itself.

2. **Configuration.** `dif` no longer reads `.difit/dif.config.json`. Until
   you copy your values, it uses the defaults `claude` and `codex`. From the
   worktree that held your settings:

   ```sh
   cat .difit/dif.config.json
   pnpm diff-review config set claude_cmd="<your claude_cmd value>"
   pnpm diff-review config set codex_cmd="<your codex_cmd value>"
   pnpm diff-review config
   ```

   The last command shows the values and the new file path,
   `${XDG_CONFIG_HOME:-$HOME/.config}/difit-wrapper/<repo-key>/dif.config.json`.
   One `set` now covers every worktree of the repository. See
   [`apps/difit-wrapper/docs/config.md`](../apps/difit-wrapper/docs/config.md).

3. **Old review files.** `dif` has not shown or imported `.difit/`
   transcripts, guides, summaries, or viewed state since M4. After copying
   anything you want to keep, such as walkthrough PDFs under `.difit/pdfs/`,
   you may delete the directory from the worktree root with `rm -rf .difit`.
   Nothing reads it, and the `.gitignore` and `.dockerignore` entries keep
   leftovers out of commits and build contexts until you do.

4. **Voice overrides.** Unchanged from M3: copy any `~/.diff-review/` voice
   files once to `${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/`.

5. **Personal agent configuration.** Anything outside the repository that
   invokes `/diff-review`, such as the global Super Wrapper finishing step,
   must switch to `review-prep`. That update is the deferred follow-up above.
