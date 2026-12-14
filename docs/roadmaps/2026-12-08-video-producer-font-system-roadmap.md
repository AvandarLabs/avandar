# Video Producer Font System: Review Follow-ups Roadmap

- **Repository:** `avandar` (integration branch: `feat/video-producer-font-system`, the branch of PR 338, which targets `develop`)
- **Goal:** Land the surviving findings of the 2026-12-07 architectural review of PR 338's non-stock half, together with the follow-ups already filed, inside PR 338. The font system should carry no second description of what gets painted, no check that nothing runs, and no code that nothing reaches.
- **Non-Goals:** Reopening the paint-measured stock text fit model. Adding font families, weights or scripts. Removing the editor's one-click fixes (kept by decision). Replacing the stage counter range search (judged correct and exact). Removing the browser digest check on curated fonts (AVA-783, dropped by decision). A positional check for Classic themes, edited or not (Classic stays frozen by decision). Width checks for stage text that has none today (a known gap by decision, filed for triage). Merging into `develop`, and any push other than the single push of the integration branch that the owner authorized for the end of the run.
- **Planning Rule:** Milestones define outcomes, boundaries, dependencies, and acceptance criteria only. Write specs and implementation plans just-in-time against live `HEAD` when each milestone starts.

All paths below are relative to `apps/ava-video-producer` unless they start with `docs/roadmaps` or name the repository root.

## Milestone Overview

| ID | Milestone | Source Issues | Depends On | Parallelizable With | Status |
| --- | --- | --- | --- | --- | --- |
| M1 | Font gates recorded, font bytes checked in the normal suite | Review finding 2 | None | M2, M10, M11 | Done |
| M2 | Docs match the shipped text fit model | Review finding 5 | None | M1, M10, M11 | Done |
| M3 | Load every curated font, delete the per-film closure and signature | `AVA-782`, review finding 1 | M1 | M2, M10, M11 | Done |
| M4 | Remove code nothing reaches, add the editor reason code | Review findings 4 and 8 | M3 (shared files) | M7, M8, M10, M11 | Done |
| M5 | One stage preflight, built on each scene's own layout | Review finding 3 | M4 | M7, M8, M10, M11 | Done |
| M6 | Preflight runs once per command, slow presets profiled | `AVA-789`, review finding 6 | M3, M4 | M5, M10, M11 | Done |
| M7 | Stock fit diagnostics | `AVA-786`, `AVA-787`, `AVA-788` | None | M8, M10, M11 | Pending |
| M8 | Preset layouts that overrun or do not fit the Studio themes | `AVA-792`, `AVA-793` | None | M7, M10, M11 | Pending |
| M9 | Classic and curated split stays inside the text primitives | `AVA-784` | M5, M8 | M10, M11 | Pending |
| M10 | Producer suite passes in one parallel run and runs in CI | `AVA-790` | None | All except M12 | Done (CI proof at the final push) |
| M11 | Studio themes state only what differs from Classic | Review finding 7 | None | All except M12 | Done |
| M12 | Retire the conversion gate script | Owner decision | M1 to M11 | None | Pending |

Dropped with the owner's agreement: `AVA-783` (stop re-hashing committed fonts in the browser). The check is about 30 lines, runs once per document over at most 191 KB, and is the only automatic check in the live preview that a served font matches the metrics the layout used.

## Dependency Flow

```text
M1 -> M3 -> M4 -> M5
            M4 -> M6        (M6 also needs M3)
M7, M8                      (independent of the chain above, parallel with each other)
M5, M8 -> M9
M2, M10, M11                (independent)
M1 .. M11 -> M12
```

Recommended serial order when nothing runs in parallel: M1, M10, M2, M3, M4, M5, M6, M7, M8, M9, M11, M12. M10 is early on purpose: once the suite passes in one parallel run, every later milestone gets a trustworthy full-suite signal.

## Cross-Cutting Constraints and External Contracts

- **Classic parity.** Under the Classic theme the producer draws and accepts exactly what `develop` does. Any milestone that touches drawing, layout, schemas or font loading proves this before it integrates. The one approved exception is M8's visual correction of three presets.
- **Field identity.** A fit error names the input field it came from, in the editor and in the CLI.
- **One description.** No milestone may add a second description of what a scene or preset paints. A check calls the code that draws, or a function the drawing code also calls.
- **Repository rules.** The root `CLAUDE.md`, the app's `AGENTS.md` and `docs/rules/` apply: functions of 45 lines or fewer, the max-lines limit, one component per file, no Lingui in the app, theme tokens instead of literals, red/green TDD.
- **Licence guard and secrets.** Every executable producer entry point keeps the shared licence guard. Nobody opens, prints, copies or creates `.env.local` or `.env.video-producer.local`.
- **Rendering and browser tests.** Render concurrency stays at one. End-to-end specs run one at a time, headless, with local timeouts of 45 seconds or less. Never run the whole end-to-end suite.
- **Conversion gate.** `scripts/textFit/comparePaintMeasured.mts` stays available until M12. A milestone that changes stock drawing, stock text fit or the stock fit entry point keeps the gate at zero failures for the presets it touches.
- **Font gates.** After M1, any milestone that changes a font asset, a metric record, the manifest or the generator reruns `fonts:verify`, `fonts:test` and `fonts:oracle`.
- **Docs travel with code.** A milestone that changes an interface or behaviour described in the app's inventories updates those inventories in the same milestone.
- **Size is reported.** Each milestone reports its measured line change against the head it started from. Estimates in this roadmap come from reading, not from making the change.
- **Integration.** Every milestone merges into `feat/video-producer-font-system`. Nothing merges into `develop` from this roadmap. The branch is pushed once, at the end, after the integrated revision is verified.
- **Planning documents.** Each milestone's spec is committed to `docs/specs/` and moves to `docs/archive/` in the change that implements it. Its plan stays in the gitignored `docs/plans/`, and its walkthrough goes in `docs/code-walkthroughs/`, as on `develop`.

## Kickoff Decisions (2026-12-08)

The owner made these decisions at kickoff. Each milestone's spec writer treats them as settled and checks them against the live head.

| Milestone | Decision |
| --- | --- |
| M1 | A font gate failure the milestone cannot fix inside the font pipeline does not stop independent milestones. It blocks the final push until the gates pass or the owner accepts the failure. |
| M2 | Delete `docs/font-system/implementation-plan.md`. Move `docs/font-system/spec.md` to `docs/superpowers/archive`, marked historical. |
| M3 | Delivery metadata records one font-set digest, not a per-film font list. |
| M4 | The catalog's single-item re-check is deleted, not re-wired. |
| M5 | Stage text with no width check today stays a known gap, filed in Linear for triage. |
| M8 | The three presets that overrun under Classic get an approved visual correction under Classic too, for those presets only. Classic themes gain no positional check, edited or not, and the docs say so. |
| M10 | The owner adds `REMOTION_PUBLIC_KEY` and `REMOTION_PRIVATE_KEY` as GitHub Actions secrets before the final push. |
| M12 | The run coordinator retires the gate script once the rest of the roadmap is integrated and verified. |

These are defaults. A milestone's spec may change one when the live code gives a reason, and records why.

| Milestone | Default |
| --- | --- |
| M1 | Gate results go into a dated admission record in `docs/font-system/font-assets.md`. |
| M3 | Loading every curated font stays the rule as families are added, to be revisited if the set passes about 1 MB. A missing or corrupt curated file stops every film with a named error. |
| M4 | A standalone stock request reports one issue per field, unless a consumer depends on the joined message. |
| M5 | A counter that cannot fit is refused under curated themes only. Classic is unchanged. |
| M6 | Internal render helpers stop re-checking. Every CLI and showcase entry point still checks once. The two slow presets land within about five times the median sampled check. |
| M7 | A stroke colour insets fully when its alpha is above zero and not at all at zero, the same rule as stroke opacity. The overshoot case reports `unsupported-geometry` and names the easing. |
| M8 | Pooled Donor Allocation and Compute Capacity Consolidation are fixed under the Studio themes only, with Classic markup unchanged. |
| M9 | Branches that Classic parity needs stay, and are listed with their reason. |
| M10 | The CI job runs only when producer files or their shared dependencies change. |

## M1: Font gates recorded, font bytes checked in the normal suite

- **Outcome:** The three font gates (browser oracle, byte-for-byte regeneration, generator regression) have each run on the supported reference host against the branch head, and their results are recorded where a reviewer of PR 338 can read them. The ordinary producer test suite fails when a committed curated font, metric record or notice differs from the digest the font manifest records for it.
- **Source issues:** Review finding 2. The gates sit outside normal test discovery, nothing runs them, and the generator and the measurement core were refactored after the metric records were last generated.
- **Dependencies:** None.
- **In scope:** A Node-only test in the normal suite that compares every file the manifest lists with its recorded digest. Provisioning the pinned browser, the pinned Python environment and the pinned font sources as `docs/font-system/font-assets.md` describes. Running `fonts:oracle`, `fonts:verify` and `fonts:test`, and recording host, browser digest, date and outcome. Fixing what a failing gate exposes when the fix is within the font pipeline. Writing the font manifest to one location instead of two identical ones, only once the gates are green. Correcting the stale oracle test file name in `docs/font-system/font-assets.md`.
- **Out of scope:** Raising a tolerance to make a face pass. Admitting new families. CI wiring (M10). Removing the browser digest check.
- **Acceptance criteria:**
  - Changing one byte of a committed curated font makes the normal suite fail and name the file.
  - Each of the three gates has a recorded result on the reference host for the integrated head, or a recorded, specific failure that blocks the milestone.
  - One font manifest file remains, and `fonts:verify` passes after that change.
- **Readiness & verification:** macOS arm64 with the Remotion licence file present (confirmed on the execution host on 2026-12-08). Network access to download the pinned browser, CPython 3.13.13 through `uv`, and the pinned font sources, each verified against a committed digest.
- **Deferred to milestone spec:** Where the digest test lives. The layout of the admission record.

## M2: Docs match the shipped text fit model

- **Outcome:** Every producer document an agent is told to read first describes the paint-measured model that shipped. No document tells a reader to write slot producers, to expect neighbour clearance errors, or to trust counts taken from the deleted model.
- **Source issues:** Review finding 5.
- **Dependencies:** None.
- **In scope:** The stock text passages of `docs/shared-scene-library.md` and `docs/stock-motion-library.md`. The stale statements in `docs/video-theme.md` (the `legacy-neighbor` refusal, the Studio catalog coverage counts, the export acknowledgement sentence). Deleting `docs/font-system/implementation-plan.md`, which reads as an unchecked task list, and moving `docs/font-system/spec.md`, which reads as an open proposal, to `docs/superpowers/archive` with a header that marks it historical. The statements about font fitting in `docs/scene-api.md` and about `validate` in `docs/video-pipeline.md`.
- **Out of scope:** Code changes. Documentation that a later milestone invalidates, which that milestone updates itself.
- **Acceptance criteria:**
  - Every identifier named in a rewritten section resolves in the code.
  - Catalog coverage counts are either regenerated from the current catalog report or removed, and they no longer contradict `AVA-793`.
  - The plan is gone, the spec sits in the archive marked historical, and no remaining document links to either as current instructions.
- **Readiness & verification:** A search for each named identifier. The background catalog report in the Motion Atlas for any count that is kept.
- **Deferred to milestone spec:** How much of the still-true stock text material stays in the two library documents.

## M3: Load every curated font, delete the per-film closure and signature

- **Outcome:** Every render host and every browser preview loads all curated font instances once per document. No code computes which fonts a film needs, and no film font signature exists. A scene or preset cannot paint a curated face that was never loaded.
- **Source issues:** `AVA-782`, review finding 1. The closure is a second description of what gets painted: it renders each stock graphic at sampled frames and reads hand-kept lists of roles per scene. A role missing from it paints in another face with no error. The signature it produces is never compared in production.
- **Dependencies:** M1, so the digest test protects the fonts that every host now loads.
- **In scope:** Font loading on every host: stock entry, product entry, main and showcase renders, live player, helper players and thumbnails. Staging every curated file for isolated renders. A plan fingerprint that covers every curated font's bytes. One font-set digest in delivery metadata. Removing `src/showcase/fontDependencies`, the signature plumbing, the signature and revision fields on fit reports that nothing reads, the expected-signature inputs that no production caller supplies (film and typography), the font signature cache, the unused stock readiness gate, and the font-role collection inside the stock fit entry point. Simplifying font readiness now that the asset list is constant. Moving the helper player onto the shared acknowledgement. Updating the end-to-end flow that reads the acknowledged font signature, and the docs that describe the three identities.
- **Out of scope:** The browser digest check and the readiness gate stay. The host policies for legacy Figtree and product fonts stay. The theme hash keeps its per-role typography bindings. The gallery's fit report cache is judged in M6.
- **Acceptance criteria:**
  - A film whose only use of a font weight sits in a role the old role lists did not name draws that text in the intended weight.
  - A Classic parity run across the Atlas shows no change.
  - Changing a curated font file invalidates a cached preview, and a wrong digest stops staging and loading with a named error.
  - The preview-to-export flow still blocks a stale export and still exports the acknowledged draft.
  - A nested preset override that changes a font is still detected by the preview acknowledgement.
  - No occurrence of the film font signature remains in source, scripts or tests.
  - The measured line change is reported.
- **Readiness & verification:** The theme parity tool, with its reference captured before any edit. The design-token end-to-end specs, run individually. The conversion gate for the change in the stock fit entry point. The full producer suite.
- **Deferred to milestone spec:** How much of the readiness hook remains. How the nested-override case is covered once the signature is gone.

## M4: Remove code nothing reaches, add the editor reason code

- **Outcome:** None of the listed code paths that only tests can reach remains, and the editor chooses its guidance and fixes from a machine-readable reason instead of error wording.
- **Source issues:** Review findings 4 and 8.
- **Dependencies:** M3, because both edit the film preflight and showcase script files.
- **In scope:** The two layout operations with no production caller (the fitted-size ladder and the multi-style envelope), with their test file and types. The catalog's single-item re-check, which is skipped wherever a `Worker` exists, with its helpers, its test and the docstring that still claims it: delete, do not re-wire. The structure-only schema twins for stock requests, continuity and shots, leaving one request schema. Storyboard-level caption overrides that no caller sets. The `admitted` flag and its duplicate id list. The two unused baseline modes. The test that reads a theme file back. A reason code on theme capability issues, with the editor switching on it.
- **Out of scope:** The stage counter range search. The italic field on text roles. The font guard that exists in both lint and a test. The editor's one-click fixes.
- **Acceptance criteria:**
  - Storyboards and stock requests are accepted and rejected exactly as before, and the Classic rows of the conversion gate are unchanged.
  - The Motion Atlas catalog summary still covers every built-in example after a theme edit.
  - Rewording a capability error message does not change which guidance or fixes the editor offers.
  - Type checks, lint and the full suite pass, and the measured line change is reported.
- **Readiness & verification:** Type checks, lint, the full producer suite, the conversion gate, and the design-token end-to-end specs run individually.
- **Deferred to milestone spec:** Which error message format a standalone stock request keeps. Whether any deletion needs a staged order to keep the suite green.

## M5: One stage preflight, built on each scene's own layout

- **Outcome:** Stage scene text fit is evaluated once per entry point, with field-level issues, by calling the same layout function the scene draws with. A scene constant cannot change without its preflight changing.
- **Source issues:** Review finding 3. Two walkers visit every shot back to back, twelve checks restate a scene's layout call as literals, and a tilted-window counter that cannot fit is drawn at its largest size while preflight accepts it.
- **Dependencies:** M4, which edits the same validator files.
- **In scope:** Removing the themed stage walk from the storyboard schema refinement while keeping its theme-dependent rules that are not text fit. Sharing one pure layout function between each scene and its check for the restated fits: scene heading, bar comparison panels, typography caption, media title, kicker and callout, window headlines, brand lockup and metric. The tilted-window counter: preflight reports the field when no size fits, and the scene draws at its minimum size instead of its target.
- **Out of scope:** Adding width checks to text that has none today, as on `develop`: title card, wordmark, graph edge labels and continuity editorial text. This stays a recorded known gap, filed in Linear for triage. Rendering scenes in Node with a collector, which would need new machinery.
- **Acceptance criteria:**
  - Classic stage markup is identical before and after.
  - An overlong heading under a Studio theme is reported at the same field as before.
  - A counter that cannot fit fails validation at its own field.
  - Changing a scene layout constant changes the verdict of its check without editing the check.
- **Readiness & verification:** The themed stage tests, the theme parity tool for Classic, and `video validate` on a plan built to fail.
- **Deferred to milestone spec:** Where each shared layout function lives. Whether a caller that parses a storyboard with a theme and no report needs a replacement.

## M6: Preflight runs once per command, slow presets profiled

- **Outcome:** Each CLI command evaluates a plan's text fit once per distinct input and coverage, and no preset takes about a second for one sampled check.
- **Source issues:** `AVA-789`, review finding 6.
- **Dependencies:** M3 and M4. M3 removes the larger repetition, so measurement starts from its result.
- **In scope:** The repeat check and props-file theme fallback in the picture render step. The repeat checks in motion render and motion preview. One theme snapshot per command. Counting fit passes per command after M3. Profiling Linked Parameter Rehearsal and Reject and Replace and removing what they measure repeatedly. Judging the stock fit cache and the gallery fit cache with measurements, and removing a cache that no longer saves a render.
- **Out of scope:** The refusal inside the text primitives at draw time, which is by design. The composition's own preflight in Remotion Studio.
- **Acceptance criteria:**
  - An overflowing input still stops `video render` and `motion render` before staging.
  - Before and after timings are recorded for the preflight of `motion render all` and for the two presets, compared as ratios.
  - Each cache that remains has a recorded measurement that justifies it.
- **Readiness & verification:** The preflight integration tests, timing runs on an otherwise idle machine, and the conversion gate for any preset whose drawing code changes.
- **Deferred to milestone spec:** Which defence-in-depth tests are kept and how they are restated. The target time for the two presets.

## M7: Stock fit diagnostics

- **Outcome:** Three stock fit cases report what an author can act on: a fully transparent stroke colour no longer insets a label's box, an overshooting easing is reported as an overflow that names the easing, and an out-of-range coordinate is an ordinary validation issue with its field path.
- **Source issues:** `AVA-786`, `AVA-787`, `AVA-788`. Grouped because all three are small fixes in the same stock fit code, verified with the same gate.
- **Dependencies:** None.
- **In scope:** The stroke inset rule for a colour with zero alpha, and a stated rule for partial alpha. The reason reported for Coordinate Quality Triage under overshoot. Schema rejection of out-of-range latitude and longitude in Fictional Conflict Globe.
- **Out of scope:** Preset geometry (M8). The gate's catch-all for a throwing report, which disappears with the gate in M12.
- **Acceptance criteria:**
  - Each issue's recorded reproduction gives the corrected result under the themes it names.
  - Classic accepts and draws what it did before, with the conversion gate at zero failures for the touched presets.
- **Readiness & verification:** The conversion gate with its recorded baselines, and the per-preset tests.
- **Deferred to milestone spec:** What a partly transparent stroke colour does. The exact reason code for the overshoot case.

## M8: Preset layouts that overrun or do not fit the Studio themes

- **Outcome:** The built-in examples named in the two issues either fit and stay inside the box drawn for them, or are refused with a clear reason. The two presets whose defaults cannot be drawn under the Studio themes can be.
- **Source issues:** `AVA-792`, `AVA-793`. Grouped because both change preset geometry under the same constraint, and one preset appears in both.
- **Dependencies:** None.
- **In scope:** Schema Column Evolution, Work Decomposition and Nested Drilldown Window overruns in shipped examples, corrected under Classic as well as the Studio themes. That Classic change is an approved visual correction for these three presets only, and their Classic baseline is re-recorded after their contact sheets are reviewed. Pooled Donor Allocation and Compute Capacity Consolidation under both Studio themes. The lower-priority dense and edge examples each issue lists, where the fix is the same kind. A statement in the docs that Classic has no positional check and that authors who edit typography should use a Studio theme.
- **Out of scope:** Any change to what Classic draws for a preset other than the three corrected ones. A positional check for Classic themes. The fit model itself.
- **Acceptance criteria:**
  - Each named example is drawn inside its box under every shipped theme, or is refused with a reason that names the field.
  - Both presets leave the known list of the Studio admission test.
  - Classic markup is identical for every preset other than the three corrected ones, with the conversion gate at zero failures for them.
  - The corrected Classic pictures of the three presets were reviewed as contact sheets before their baseline was re-recorded.
- **Readiness & verification:** The conversion gate with its recorded baselines, the Motion Atlas error list under each Studio theme, and contact sheets of the changed presets.
- **Deferred to milestone spec:** Per example, whether to change the drawing, widen the box, or reveal the label with its box.

## M9: Classic and curated split stays inside the text primitives

- **Outcome:** A preset or scene passes the same props under both profiles and does not ask which profile is active, wherever the shared primitive can decide.
- **Source issues:** `AVA-784`. Recounted on 2026-12-07: 86 `profile ===` branches in 84 preset files, 17 call-site branches in 12 stage files of which 11 can fold into the stage helpers, and two places in the editor that hard-code curated font ids.
- **Dependencies:** M5 and M8, which change the stage helpers and the presets this milestone recounts.
- **In scope:** Recounting after M5 and M8. Moving each foldable branch into the primitive or helper that already knows the profile. The editor's hard-coded curated ids.
- **Out of scope:** Geometry forks that Classic parity requires, which stay and are listed.
- **Acceptance criteria:**
  - The remaining branches are listed with the reason each must stay.
  - Classic markup is identical, with the conversion gate at zero failures for every touched preset.
  - Curated output is unchanged for every built-in example.
- **Readiness & verification:** The conversion gate across all touched presets, the theme parity tool, and the full suite.
- **Deferred to milestone spec:** The order of conversion and the batch size per review.

## M10: Producer suite passes in one parallel run and runs in CI

- **Outcome:** One parallel run of the producer suite passes on a developer machine, and CI runs the suite on pull requests, including the font digest test from M1.
- **Source issues:** `AVA-790`.
- **Dependencies:** None. Best done early.
- **In scope:** Tests that edit a real source file or write into the real themes folder get their own copy. The 10 second spawn limits. The CI job for the producer suite.
- **Out of scope:** The explicit font gates that need a reference browser or Python, which stay manual.
- **Acceptance criteria:**
  - Three consecutive full parallel runs pass locally.
  - A CI workflow change exists that runs the suite when producer files or their shared dependencies change. It is proven on the single push at the end of the run, and that proof is recorded.
- **Readiness & verification:** The full producer suite, run alone on the machine. CI proof needs the end-of-run push and the two Remotion licence keys as GitHub Actions secrets, which only the owner can add.
- **Deferred to milestone spec:** How the job reads the licence keys without exposing them to browser code or logs.

## M11: Studio themes state only what differs from Classic

- **Outcome:** A theme that extends Classic can state one field of a text role. The two Studio themes carry `family` plus what really differs, and follow a later change to a Classic role.
- **Source issues:** Review finding 7. In each Studio theme 166 of 240 role fields repeat Classic, because the theme schema requires four fields on any role that appears.
- **Dependencies:** None. Lowest priority.
- **In scope:** Relaxing the required-field rule for a theme that is not complete. Trimming both Studio themes and their item overrides. A test that a merged theme with a missing field is still rejected.
- **Out of scope:** Classic's own values. The token catalog.
- **Acceptance criteria:**
  - The resolved `figtree-studio` and `inter-studio` themes are deep-equal before and after, and their theme hashes are unchanged.
  - The editor's save path still writes a theme the schema accepts.
- **Readiness & verification:** The theme schema and resolution tests, the Studio admission test, and the design-token end-to-end specs run individually.
- **Deferred to milestone spec:** How the editor's theme writer behaves with sparse roles.

## M12: Retire the conversion gate script

- **Outcome:** `scripts/textFit/comparePaintMeasured.mts` and the documentation of the gate are gone, after every milestone that relies on the gate has integrated and the integrated revision is verified.
- **Source issues:** Owner decision of 2026-12-08: retire it once the roadmap's implementation works, as the run coordinator's own closing task.
- **Dependencies:** M1 to M11.
- **In scope:** Deleting the script and the gate section of `docs/font-system/paint-measured-conversion.md`. Confirming a durable copy of the recorded baselines exists outside the worktree before anything that depends on them is removed.
- **Out of scope:** Committing the baselines. Replacing the gate with a new tool.
- **Acceptance criteria:**
  - No reference to the script remains.
  - The final gate run over all presets, taken before the deletion, is recorded with zero failures.
- **Readiness & verification:** One full gate run on the integrated revision, about 40 minutes.
- **Deferred to milestone spec:** Nothing. This is a bounded deletion and needs no spec or plan.
