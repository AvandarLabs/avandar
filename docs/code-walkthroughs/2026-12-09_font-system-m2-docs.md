# Video producer docs describe text fit as shipped

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>6</td><td>Insertions (+)</td><td>72</td></tr>
> <tr><td>Added</td><td>0</td><td>Deletions (-)</td><td>459</td></tr>
> <tr><td>Deleted</td><td>1</td><td>Net change</td><td>-387</td></tr>
> </table>

</small>

## 1. Purpose

The video producer's<sup>G30</sup> agent instructions (`apps/ava-video-producer/AGENTS.md`)
name, among others, five documents to read before changing scenes<sup>G18</sup> or
renderers, choosing stock presets<sup>G14</sup>, or writing storyboards<sup>G24</sup>. When stock presets
switched to measuring the text they actually paint, three of those documents kept
describing the declared-slot model<sup>G5</sup> that came before. They told a preset author
to declare each label through "pure registered producers<sup>G16</sup>" under slot IDs such
as `header.directedTraversal`, though neither exists in the code; to expect an
error when a label crowded neighbouring text, a check that no longer runs; and
to trust counts of 26 and 27 stock presets not fitting the Studio themes<sup>G26</sup>, where the
Studio admission test<sup>G25</sup> allows two. The two documents for storyboard authors
left themed text fit<sup>G29</sup> out: `docs/scene-api.md` called all scene text fitting a
character-width estimate, and `docs/video-pipeline.md` omitted the text check
`video validate` runs first. The font system's<sup>G9</sup> plan read as open tasks, and
its spec as an open proposal.

This change:

- Replaces the shared scene library<sup>G19</sup> document's per-preset<sup>G14</sup> text slot<sup>G28</sup> listings
  with a link to the stock text fit guide<sup>G23</sup> and a short reference list.
- Replaces the stock motion library<sup>G22</sup> document's three subsections on six
  coordinate and map presets<sup>G14</sup> with one list of what is particular to their text
  fit.
- Replaces the video theme<sup>G31</sup> document's counts of presets<sup>G14</sup> fitting each Studio
  theme<sup>G26</sup> with a pointer to the Motion Atlas<sup>G12</sup>, and drops an error no code reports.
- Tells storyboard<sup>G24</sup> authors that scene<sup>G18</sup> text measurement depends on the theme's
  fonts, and that `video validate` checks text fit first.
- Deletes the font system's<sup>G9</sup> plan, and archives its spec in
  `docs/superpowers/archive/`.
- Adds this change's design spec and implementation plan under
  `docs/superpowers/`.

## 2. Background technical context

```text
apps/ava-video-producer/
├── src/stock/
└── themes/
docs/roadmaps/
```

<small>

| Unit | What it is |
| --- | --- |
| `stock` | The 170 stock presets<sup>G14</sup>, ready-made animated graphics such as charts, maps and code windows. Each measures the text of its labels where it paints them, through shared text primitives<sup>G27</sup> or, where its drawing code paints a label itself, through the shared `measureSlotForPaint`. |
| `themes` | The five built-in video themes<sup>G31</sup>, which set a film's colours and fonts. The Studio themes<sup>G26</sup>, `figtree-studio` and `inter-studio`, use curated fonts<sup>G3</sup>, and `classic`, `avandar` and `starter` use Classic's<sup>G2</sup> legacy fonts. |
| `docs/roadmaps` | Holds `2026-12-08-video-producer-font-system-roadmap.md`, whose milestone M2 is this branch. M3 deletes the film font signature<sup>G6</sup>; M8 fixes the two presets<sup>G14</sup> that do not fit the Studio themes<sup>G26</sup>. |

</small>

## 3. Shape of the solution

The change edits five documents under `apps/ava-video-producer/docs/`,
deletes one, moves one, adds its own spec and plan, and touches no code. Each
edit takes a statement about how the video producer<sup>G30</sup> checks that text fits,
where the statement described the declared-slot model<sup>G5</sup> or left out themed text
fit<sup>G29</sup>, and either removes it or replaces it with one that names only code that
exists on this branch.

**The shared scene library<sup>G19</sup> and stock motion library<sup>G22</sup> documents now link to the
stock text fit guide<sup>G23</sup> instead of listing, for each preset<sup>G14</sup>, the labels it used
to declare before drawing.** Before
this change, `docs/shared-scene-library.md` spent 206 lines, and
`docs/stock-motion-library.md` 64, listing, for each preset they
covered, the text slots<sup>G28</sup> it declared and the clearance the old checker
computed around them, including measured gaps to neighbouring text. Both the
per-preset declarations and that checker were deleted when presets moved to
paint-measured text fit<sup>G13</sup>, so most of those sentences named code that no longer
exists or described checks that no longer run. The code that lays out a
single text slot, `getStockTextLayoutFromSlot`, survives, and the text
primitives<sup>G27</sup> now call it. With nothing current to check
most of those claims against, both passages were replaced rather than
corrected sentence by sentence.

Each now links to `docs/font-system/paint-measured-conversion.md`, the
authoring guide to paint-measured text fit<sup>G13</sup>. The shared scene library's<sup>G19</sup> new
`### Stock text fit` subsection ends its "Shared stock contracts and geometry"
section, because a heading placed before that section's last two paragraphs would have filed them under
stock text fit. It lists the shared code and limits the guide relies on, each
named so a search of `src`, `scripts` and `tests` finds it.
Among them are the text primitives<sup>G27</sup> that report what they paint, and the fit
hint<sup>G7</sup> a preset's<sup>G14</sup> drawing code passes them. Two are limits: an animated label,
such as a counter, may list at most 64 strings in advance, standing in for
every state it can show, and the kernel density preset's animated radius label can be
checked only over a fixed range of values. Two more are the hint fields
that hold text set in one of Classic's<sup>G2</sup> legacy fonts to exactly the width
limits it had before, and the rule that text primitives refuse<sup>G15</sup> text set in a
curated font<sup>G3</sup> when the drawing code marks it as drawn inside or next to a
hand-drawn rough outline. The stock motion library's<sup>G22</sup> new subsection lists only what is
particular to its six coordinate and map presets. Both lists end by saying
that nothing checks a label against neighbouring text or shapes, so a label
that fits its own box can still overlap another. The rough-outline rule does
not contradict that: the drawing code sets the refusal whenever the theme
draws the outline roughly, without measuring any gap. The old prose implied a
neighbour check existed, so a preset author who read it would expect an overlap to be
reported. Two rows of the shared scene library's primitives table change
because their text referred to registered producers<sup>G16</sup>, and the "Original
interface slots" row, which described the registered producers of four
presets, is deleted.

**The video theme<sup>G31</sup> document drops an error that no code reports any more, and
its counts of presets<sup>G14</sup> that fit each Studio theme<sup>G26</sup>.** Its `legacy-neighbor`
bullet described a refusal<sup>G15</sup> of curated-font text whose clearance depended on a
neighbouring label set in one of Classic's<sup>G2</sup> legacy fonts. No drawing code
produces that refusal: `legacy-neighbor` survives only as a member of a
TypeScript union, an entry in the map that gives each refusal reason the field
its error message names (such as `sketch.box` for `rough-box`), and two test
fixtures. Its Studio theme catalog coverage section quoted per-theme
counts, such as 144 of 170 stock defaults<sup>G21</sup> fitting `figtree-studio`, and attributed
the failures to "strict generic clearance", the neighbour check that
paint-measured text fit<sup>G13</sup> dropped. It also counted storyboards<sup>G24</sup>, fixed films<sup>G8</sup> and
helper<sup>G10</sup> previews, which the Motion Atlas's<sup>G12</sup> background catalog report<sup>G1</sup> does not
check. The replacement states no count. It names two places that report which
presets fit each Studio theme today. One is the background catalog report, shown below, which skips
declared fixtures<sup>G4</sup> with Chinese, Japanese, Korean, Greek or emoji text because
the curated fonts<sup>G3</sup> do not cover those scripts. The other is
`src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`,
which lists `compute-capacity-consolidation` and `pooled-donor-allocation` as
known exceptions and fails when any other stock default does not fit one of
the two Studio themes, or when either exception starts fitting one.

![The Motion Atlas toolbar under the figtree-studio theme, with the summary line marked A and the View all errors button marked B](walkthrough-assets/atlas-catalog-report-toolbar.png)

> *The Motion Atlas<sup>G12</sup> opened with `?theme=figtree-studio` after its background
> catalog report<sup>G1</sup> has finished: the summary line counts the built-in animation
> examples that fit this theme, each a stock preset's<sup>G14</sup> default input or another
> example input it declares, and the button opens the list of those that do not.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The background catalog report's<sup>G1</sup> summary line, which reads "Checking built-in animation examples" while the report is still running. |
> | **B** | **View all errors**, which expands the list of built-in animation examples that do not fit, each with its reason. |

**The two documents for storyboard<sup>G24</sup> authors now say that how scene<sup>G18</sup> text is
measured depends on the theme's fonts, and that `video validate` checks text
fit first.** `docs/scene-api.md` said scene font fitting is "a conservative
character-width estimate". That holds only for text set in one of Classic's<sup>G2</sup>
legacy fonts, as under the `classic`, `avandar` and `starter` themes. Text set
in a curated font<sup>G3</sup>, as under the two Studio themes<sup>G26</sup>, is measured with that
face's committed font metrics through `getTextLayoutFromText`, because scene
layout chooses between measuring and estimating by the font the text resolves
to, not by the theme's name. Measuring and estimating both stop with the same
"Text cannot fit legibly" error when copy cannot fit at a readable size. `docs/video-pipeline.md`
described `validate` as parsing the schema and checking media, but `validate`
in `scripts/video/validate.ts` first checks that every shot's and caption's
text fits on every frame, and when it does not, throws before checking the
storyboard against the schema for the requested theme or probing any media. The command runner in
`scripts/video/runVideoCommand.ts` first parses only the storyboard's
structure, with `storyboardStructureSchema`, then calls that `validate`
function before `preview` or `render` renders anything. For the `validate`,
`preview` and `render` commands it passes the theme named with `--theme`, or
`classic` when the flag is omitted. For the `plan` command it passes no theme,
which `validate` treats as `classic`. `scripts/video/parseArgs.ts` accepts `--theme` only for
`validate`, `preview` and `render`, so `plan` always checks text under
`classic`.

**The implementation plan for curated fonts<sup>G3</sup> is deleted, and its design spec is
archived as a historical record.** The plan,
`apps/ava-video-producer/docs/font-system/implementation-plan.md`, was a list
of unchecked task boxes, though the font system<sup>G9</sup> it planned has shipped in a
different form, so it is deleted. The design spec moves to
`docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md`
with its body unchanged and a nine-line header above it. The header gives the
dates the design was recorded and later revised, says the shipped system
differs, names `renderTextFit` as one name in the body that does not exist,
and links the three documents that describe current behaviour: the stock text
fit guide<sup>G23</sup>, `docs/font-system/font-assets.md` on maintaining the curated font
files, and `docs/video-theme.md`. The revision dates, the move date of
2026-12-09 and the `renderTextFit` example depart from the header this branch's spec proposed,
which said the design was last revised on 2026-11-22, dated the move
2026-12-08 and gave no example of a missing name. Only planning records in
`docs/superpowers` and `docs/roadmaps` name either old path, as backticked
paths rather than links, so no link changes.

Decisions:

- **The shared scene library<sup>G19</sup> and stock motion library<sup>G22</sup> documents keep a short
  list of still-true text fit facts beside the link to the stock text fit
  guide<sup>G23</sup>, rather than the link alone.** A link alone would drop still-true
  facts such as the 64-string limit and the kernel density preset's<sup>G14</sup> radius
  range, and deleting only the false sentences would leave about 270
  lines of per-preset fit proofs, which the deleted text calls certificates,
  to verify claim by claim.
- **The counts of how many stock defaults<sup>G21</sup>, declared fixtures<sup>G4</sup>, storyboards<sup>G24</sup>,
  fixed films<sup>G8</sup> and helper<sup>G10</sup> previews fit each Studio theme<sup>G26</sup> are removed, not
  regenerated.** The background catalog report<sup>G1</sup> checks only stock defaults and most of their declared fixtures, so the other counts
  could not be regenerated from it, and the planned fixes to the two failing
  presets<sup>G14</sup> would make any stock count stale.
- **The sentence in `docs/video-theme.md` saying an MP4 export waits for the
  preview player to confirm a fingerprint of the film's fonts
  (`filmFontSignature`)
  is left unchanged, although the font system<sup>G9</sup> roadmap puts it in this branch's scope.**
  The sentence already overstates the check, since no production code compares
  that fingerprint with an expected one, but the roadmap's next milestone, M3,
  deletes the signature, so rewriting it now would rewrite the same line twice.
- **The font system<sup>G9</sup> design spec is archived under a dated name,
  `2026-11-22-video-producer-font-system-design.md`, with its nine-line historical
  header as a blockquote above the original text.** Keeping the name `spec.md` would
  break the archive's `YYYY-MM-DD-<topic>-design.md` pattern, and no archived
  design uses a front-matter status field.

Not handled:

- This branch's own design spec,
  `docs/superpowers/specs/2026-12-08-font-system-m2-docs-design.md`, still
  shows its replacement text as drafted before review, while commits
  `bcfb7e9f4`, `bdd7c26d0`, `911f7dba6` and `1d5886f73` corrected nine
  sentences, the
  archive header's move date and the position of the shared scene library's<sup>G19</sup>
  `### Stock text fit` subsection in the edited documents.
- `docs/scene-api.md` names `tests/scenes.test.ts`, which does not exist; the
  reference predates this branch.
- Five relative links were already broken at the compared base and stay
  broken: three in `docs/stock-motion-library.md` and `docs/video-pipeline.md`
  point at missing files, and two in `docs/shared-scene-library.md` differ from
  the tracked `PlanarPolygon.ts` and `OrthogonalGrid.ts` paths only in letter
  case.
- Code comments in ten files under `src/stock/`, among them
  `LiteralDataText.tsx` and `getLiteralDataTextSlot.ts`, and the names of two
  tests still use the declared-slot model's<sup>G5</sup> word "producer".
- Unedited rows of the shared scene library's<sup>G19</sup> tables keep their mixed column
  padding, because the repository has no Markdown formatter and realigning
  them would rewrite unrelated rows.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Check out the branch. No database, seed data or sign-in is needed, and
   only the optional step 11 runs the app. Run every command from the
   repository root unless a step says otherwise. Each command that prints a
   patch passes `--no-ext-diff`, because a global `diff.external` setting would
   otherwise replace the patch with another tool's output, and the `grep` that
   follows would find nothing.
2. Confirm the change touches documentation only:

   ```sh
   git diff --no-ext-diff --name-status -M 1284906ff...HEAD
   ```

   Expect nine paths: five `M` documents under `apps/ava-video-producer/docs/`,
   one `D` for `apps/ava-video-producer/docs/font-system/implementation-plan.md`,
   one `R` from `apps/ava-video-producer/docs/font-system/spec.md` into
   `docs/superpowers/archive/`, and two `A` planning documents under
   `docs/superpowers/`.
3. Read the rewritten passages at `HEAD`:
   - `apps/ava-video-producer/docs/shared-scene-library.md`: the
     `FitText` / `wrapTextToLines` and `LiteralDataText` rows of the primitives
     table, then the `### Stock text fit` subsection at the end of the "Shared
     stock contracts and geometry" section.
   - `apps/ava-video-producer/docs/stock-motion-library.md`: the last
     subsection, `### Text fit in the coordinate and map presets`.
   - `apps/ava-video-producer/docs/video-theme.md`: the list under
     `### Compatibility behavior and supported-combination limits`, and
     `### Studio theme catalog coverage`.
   - `apps/ava-video-producer/docs/scene-api.md`: the paragraph that begins
     "Keep heading copy short."
   - `apps/ava-video-producer/docs/video-pipeline.md`: the `validate` row of
     the command table, and the first bullet under "Validation checks:".
4. From `apps/ava-video-producer`, list every backticked name on an added line
   of the five documents. Expect 69 lines:

   ```sh
   git diff --no-ext-diff -U0 1284906ff...HEAD -- docs/shared-scene-library.md docs/stock-motion-library.md docs/video-theme.md docs/scene-api.md docs/video-pipeline.md | grep '^+[^+]' | grep -o '`[^`]*`' | tr -d '`' | LC_ALL=C sort -u
   ```

5. Still in `apps/ava-video-producer`, resolve the code identifiers among those
   names at `HEAD`. Every printed count must be above zero:

   ```sh
   for name in TextFitHint measureSlotForPaint MeasuredSvgText getRenderedTextFitReport frameCoverage getLiteralDataTextSlot getPillTextSlot getCircleNodeLabelPositions getRadialNodes envelopeTexts getChartCounterRange getCounterEnvelopeTexts classicValidation classicReference getKernelRadiusTextsFromRange getTextLayoutFromText LabelSlots slotContext; do printf '%s %s\n' "$name" "$(git grep -l -F -w -e "$name" HEAD -- src scripts tests | wc -l | tr -d ' ')"; done
   ```

6. Still in `apps/ava-video-producer`, confirm no phrase from the declared-slot
   model<sup>G5</sup> is left in the five documents. Expect no output:

   ```sh
   rg -n -i "registered producer|slot producer|pure producer|legacy-neighbor|declared text slots|neighboring text ink|generic clearance|themed parser|text contracts|text inventor|144/170|143/170|758" docs/shared-scene-library.md docs/stock-motion-library.md docs/video-theme.md docs/scene-api.md docs/video-pipeline.md
   ```

   - **Before this change:** at `1284906ff` the same search printed 16 lines
     in three documents, among them the "Original interface slots" row and the
     "Declared text slots<sup>G28</sup>" tables in the shared scene library<sup>G19</sup>, the "themed
     parser" in the stock motion library<sup>G22</sup>, and the `legacy-neighbor` bullet and
     `144/170` count in the video theme<sup>G31</sup> document.
   - **Now:** no output.

7. Still in `apps/ava-video-producer`, confirm that no drawing code produces
   `legacy-neighbor`. Expect four lines: the union member in
   `stockTextLayout.types.ts`, the entry in the map in
   `getFieldFromUnsupportedGeometry.ts` that gives each refusal<sup>G15</sup> reason the field
   its error message names, and two test fixtures:

   ```sh
   git grep -n "legacy-neighbor" HEAD -- src
   ```

8. Still in `apps/ava-video-producer`, confirm the `filmFontSignature`
   sentence, which the third decision in section 3 leaves for M3, is
   untouched. The first command prints one line, 97, one line
   earlier than before because a bullet above it was deleted. The second
   prints exactly two hunk headers, `@@ -92 +91,0 @@` and
   `@@ -102,5 +101,10 @@`:

   ```sh
   grep -n filmFontSignature docs/video-theme.md | cut -c1-60
   git diff --no-ext-diff -U0 1284906ff...HEAD -- docs/video-theme.md | grep '^@@'
   ```

9. From the repository root, check the archived spec. The first command shows
   the title, a blank line, the nine-line `>` header, a blank line and the
   original `Status:` line. The second lists commits dated 2026-12-07,
   2026-12-04 and 2026-11-22, matching the header. The last two print nothing:

   ```sh
   sed -n 1,13p docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md
   git log --format='%h %ad %s' --date=short 1284906ff -- apps/ava-video-producer/docs/font-system/spec.md
   git grep -n renderTextFit HEAD -- apps/ava-video-producer/src apps/ava-video-producer/scripts apps/ava-video-producer/tests
   rg -n "font-system/(spec|implementation-plan)\.md" --hidden -g '!.git' -g '!node_modules' -g '!docs/superpowers/**' -g '!docs/roadmaps/**' -g '!docs/code-walkthroughs/**' .
   ```

10. Optional: from `apps/ava-video-producer`, run the Studio admission test<sup>G25</sup>
    the video theme<sup>G31</sup> document now names. It checks every stock preset's<sup>G14</sup>
    default input under both Studio themes<sup>G26</sup>, takes about a minute, and passes
    with `pass 9` and `fail 0`:

    ```sh
    node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts
    ```

11. Optional: look at the background catalog report<sup>G1</sup> the video theme<sup>G31</sup> document
    now points to. The video producer's<sup>G30</sup> licence guard<sup>G11</sup> reads the Remotion<sup>G17</sup> keys
    from `.env.video-producer.local` at the repository root, made from
    `.env.video-producer.example`; never print it. From
    `apps/ava-video-producer`, start the showcase<sup>G20</sup> on a free port:

    ```sh
    pnpm showcase --port 4291
    ```

    Open `http://localhost:4291` with this path:

    > `/motion.html?theme=figtree-studio`

    Wait until the summary line (A in the figure in section 3) stops reading
    "Checking built-in animation examples" and reads "Built-in animation
    examples: N of M fit · K don't fit this theme yet". Click **View all errors (K)** and confirm the list
    names each stock preset<sup>G14</sup> and fixture that does not fit, with its reason.
    Repeat with `?theme=inter-studio`, then stop the server with Ctrl+C.

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Background catalog report | The check the Motion Atlas<sup>G12</sup> runs in the background for the theme it shows: it measures the text of every stock default<sup>G21</sup> and of each declared fixture<sup>G4</sup> without Chinese, Japanese, Korean, Greek or emoji text under that theme, and counts which fit. The code calls it the catalog fit report (`catalogFitReport`). |
| **G2** Classic | The video producer's<sup>G30</sup> original text layout rules, kept frozen for text set in a legacy font (Arial, Courier, the original Figtree or the system monospace font): label widths are estimated from fixed character widths, not measured. The `classic`, `avandar` and `starter` themes set all their text in legacy fonts. |
| **G3** Curated font | A font the video producer<sup>G30</sup> ships as files in the repository, with generated metrics for every character it supports, so text set in it is measured rather than estimated. The three main ones are Figtree Studio, Inter and JetBrains Mono, and the two Studio themes<sup>G26</sup> set all their text in them. |
| **G4** Declared fixture | One of the named example inputs a stock preset<sup>G14</sup> ships besides its default, such as `minimum` or `dense` for the kernel density preset (code: the preset's `fixtures`). The background catalog report<sup>G1</sup> checks them too, except those with Chinese, Japanese, Korean, Greek or emoji text. |
| **G5** Declared-slot model | How stock presets<sup>G14</sup> checked text fit before paint-measured text fit<sup>G13</sup>: each preset registered functions that listed every label it would draw as a text slot<sup>G28</sup>, and a separate check measured those slots, including the gaps between neighbouring labels. The stock text fit guide<sup>G23</sup> calls it the declared model, and no code implements it now. |
| **G6** Film font signature | A fingerprint of which fonts a film sets each kind of text in, including text inside its nested stock presets<sup>G14</sup> (code: `filmFontSignature`). The live preview player includes one when it confirms a theme, but no production code checks it against an expected value, and milestone M3 of the font system<sup>G9</sup> roadmap removes it. |
| **G7** Fit hint | Optional facts a stock preset's<sup>G14</sup> drawing code passes to a text primitive<sup>G27</sup> with a label (the `fit` prop, type `TextFitHint`): the input field the label shows, so an error can name it, and any box, animated states or Classic<sup>G2</sup> width limit to check the label against. |
| **G8** Fixed film | One of the three example films, `demo`, `motion-lab` and `title-study`, written directly as code rather than generated from a storyboard<sup>G24</sup>. The old Studio coverage counts included them, but the background catalog report<sup>G1</sup> does not check them. |
| **G9** Font system | The video producer's<sup>G30</sup> support for curated fonts<sup>G3</sup>: the font files and their generated metrics, the two Studio themes<sup>G26</sup> that use them, and the text fit checks that measure text set in them. |
| **G10** Helper | A shared function that computes animation values, such as an easing curve, a duration or a camera path. The Motion Atlas<sup>G12</sup> previews each helper, and the old Studio coverage counts included those previews. |
| **G11** Licence guard | The check every video producer<sup>G30</sup> command runs before doing anything else: it reads the Remotion<sup>G17</sup> licence keys, which come from `.env.video-producer.local` at the repository root, and stops with setup instructions when one is missing. The code spells it license guard. |
| **G12** Motion Atlas | The video producer's<sup>G30</sup> browser gallery (`motion.html`, served by the showcase<sup>G20</sup>) that plays every stock preset<sup>G14</sup> and other examples live under a chosen theme and downloads them as MP4s. Its background catalog report<sup>G1</sup> shows which stock defaults<sup>G21</sup> and declared fixtures<sup>G4</sup> fit that theme. |
| **G13** Paint-measured text fit | How stock presets<sup>G14</sup> check their text now: each time a preset is drawn, each text primitive<sup>G27</sup> measures the text it actually paints, in the font it paints it in, and reports whether it fits its box and the canvas. It replaced the declared-slot model<sup>G5</sup>. |
| **G14** Preset | A stock preset: one of the 170 ready-made animated graphics, such as a chart, a map or a code window, that a film can show, each with a stable ID such as `kernel-density-spread`. Each preset measures its labels through text primitives<sup>G27</sup> or the shared `measureSlotForPaint`. |
| **G15** Refusal (refuse) | An error a text primitive<sup>G27</sup> reports, instead of a fit result, when it cannot measure the space a label has, for example text set in a curated font<sup>G3</sup> inside or next to a hand-drawn rough outline. The code reports it as `unsupported-geometry` and names the theme field behind it, such as the `sketch.box` field for a `rough-box` refusal. |
| **G16** Registered producer | In the declared-slot model<sup>G5</sup>, a function a stock preset<sup>G14</sup> registered to list its text slots<sup>G28</sup>, without drawing anything, so they could be measured ahead of drawing. The old documents also called it a slot producer or a pure producer, and none exists in the code now. |
| **G17** Remotion | The React library the video producer<sup>G30</sup> draws films with and renders them to MP4. It needs licence keys, which the licence guard<sup>G11</sup> checks. |
| **G18** Scene | A reusable layout that draws one shot of a film made from a storyboard<sup>G24</sup>, such as a title, a graph or a metric, including the shot's headings and other text. One scene, `StockScene`, shows a stock preset<sup>G14</sup>. |
| **G19** Shared scene library | The inventory document `docs/shared-scene-library.md`, which lists the reusable pieces films are built from: motion helpers<sup>G10</sup>, visual components, scenes<sup>G18</sup>, and the shared text and geometry code that stock presets<sup>G14</sup> draw with. |
| **G20** Showcase | The video producer's<sup>G30</sup> local web server, started with `pnpm showcase`, that serves the Motion Atlas<sup>G12</sup> and the other gallery pages to a browser. |
| **G21** Stock default | A stock preset<sup>G14</sup> drawn with the default input it ships with (code: `defaultInput`). The background catalog report<sup>G1</sup> and the Studio admission test<sup>G25</sup> both check every preset's default. |
| **G22** Stock motion library | The reference document `docs/stock-motion-library.md`, titled "Motion Atlas<sup>G12</sup>: stock motion graphics", which describes the Motion Atlas and the stock presets<sup>G14</sup> it shows. |
| **G23** Stock text fit guide | The authoring guide `docs/font-system/paint-measured-conversion.md`, titled "Stock text fit", which tells a preset<sup>G14</sup> author how to make a stock preset's labels pass paint-measured text fit<sup>G13</sup>. |
| **G24** Storyboard | The JSON plan for one film: its canvas, its shots in order, and their captions and narration. The `video` command validates, previews and renders it. |
| **G25** Studio admission test | The integration test `studioFontAdmission.integration.test.ts`, which checks the two Studio themes<sup>G26</sup>. One of its checks fails when a stock default<sup>G21</sup> other than its two listed exceptions does not fit a Studio theme, or when an exception starts fitting. |
| **G26** Studio theme | One of the two built-in video themes<sup>G31</sup>, `figtree-studio` and `inter-studio`, that set all text in curated fonts<sup>G3</sup>: Figtree Studio or Inter, with JetBrains Mono for code. A preset<sup>G14</sup> fits a Studio theme when all its text fits in those fonts. |
| **G27** Text primitive | One of the shared components a stock preset<sup>G14</sup> draws its labels with, such as `Text`, `FitText` or `Pill`. Each measures the text it paints and reports whether it fits. |
| **G28** Text slot | One label of a stock preset<sup>G14</sup> as the text fit check sees it: its text, its position and the box it must fit, under a stable name called its slot ID. Under the declared-slot model<sup>G5</sup> each preset listed its slots before drawing, and now the drawing code reports each one as it paints, through a text primitive<sup>G27</sup> or `measureSlotForPaint`. |
| **G29** Themed text fit | The check that all of a film's text fits when set in the fonts of the theme the film uses, measured for curated fonts<sup>G3</sup> and estimated under Classic<sup>G2</sup>. `video validate` runs it before its other checks, under the theme passed with `--theme`. |
| **G30** Video producer | The repository's internal tool for making Avandar product videos, in `apps/ava-video-producer`: it renders a storyboard<sup>G24</sup> into a film and includes the Motion Atlas<sup>G12</sup> for browsing its animated graphics. |
| **G31** Video theme | A named set of design values, such as colours, fonts and animation timing, that a film is drawn with, stored as a JSON file under `themes/`. The video producer<sup>G30</sup> ships five: `classic`, `avandar`, `starter` and the two Studio themes<sup>G26</sup>. |

</small>
