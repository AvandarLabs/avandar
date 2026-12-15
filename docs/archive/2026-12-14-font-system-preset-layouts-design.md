# Font System M8: Preset Layouts That Overrun or Do Not Fit the Studio Themes (Design)

- **Roadmap:** `docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`, milestone M8.
- **Sources:** `AVA-792` (stock labels that overrun the box drawn for them while text fit accepts them) and `AVA-793` (Pooled Donor Allocation and Compute Capacity Consolidation do not fit the Studio themes), including the lower-priority dense and edge examples each lists.
- **Branch:** `feat/fs-m8-preset-layouts`, cut from `ffac7e9ca` on `feat/video-producer-font-system`.
- **Kickoff decisions applied:** C4, the three presets that overrun under Classic get an approved visual correction under Classic too, for those three only (Schema Column Evolution, Work Decomposition, Nested Drilldown Window). C5, Classic themes gain no positional check, edited or not, and the docs say so. The revisable default "Pooled Donor Allocation and Compute Capacity Consolidation are fixed under the Studio themes only, with Classic markup unchanged" is kept (M8-D5).
- **Out of scope by the roadmap:** a positional check for Classic, the fit model itself, and any Classic change for a preset other than the three named in C4. Stock fit diagnostics (stroke inset, overshoot reason, coordinate validation) belong to M7, which runs in parallel; M8 edits none of its files.

Paths are relative to `apps/ava-video-producer` unless they start with `docs/roadmaps`, `docs/specs` or name the repository root.

## Intent

Every built-in example the two issues name is either drawn inside the box drawn for each of its labels, under `classic`, `figtree-studio` and `inter-studio`, or refused with a fit issue that names its input field. The two presets whose defaults cannot be drawn under the Studio themes can be, and leave the known list of the Studio admission test. Under Classic, only the three presets of C4 draw differently. The docs state that Classic has no positional check and that authors who edit typography should start from a Studio theme.

## Live state at the start revision

### How the numbers below were measured

Every number in this section was measured against `ffac7e9ca` on 2026-12-14 with the code that ships, not estimated.

- **Drawn overruns** (`AVA-792`): each example was drawn with `drawStock` (`src/stock/textFit/__tests__/ownBoxStockTextFitTestHelpers.tsx`) at every frame of its loop (0 to 179) under each shipped theme. Text and rectangle envelopes come from `SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup` (`tests/helpers/SvgPaintAssertions/`), the helper the preset tests already use. It skips paint at opacity 0, applies translate and scale, measures Classic text by its line box (font size times line height) and curated text by its measured ink. A label is paired with the rectangle it is drawn on by paint order. An overrun is how far the label's envelope passes an edge of that rectangle, in 960 by 600 stock canvas units.
- **Fit verdicts** (`AVA-793`): `getStockRequestTextFitReport` (`src/showcase/textFit/getStockRequestTextFitReport.ts`), the function behind the Motion Atlas error list (`src/videoThemeEditor/catalogFitReport/catalogFixtureHelpers.ts`), on the sampled frames. Slot detail (ink, box, failing frames) comes from `getRenderedTextFitReport` over all 180 frames with an `onSlot` probe that calls `getTextFitInsideOwnBounds` on each reported slot.
- **Motion Atlas error list:** the same report over every preset's default and declared fixtures, leaving out declared CJK, Greek and emoji legacy stress fixtures as `useCatalogFitReport` does (`excludeLegacyScriptStressFixtures: true`). `figtree-studio`: 17 of 647 examples fail. `inter-studio`: 19 of 647 fail. Both match the issue.

### `AVA-792`: drawn overruns

| Preset | Example | Theme | Label | Drawn box at the worst frame | Worst overrun | Frames |
| --- | --- | --- | --- | --- | --- | --- |
| Schema Column Evolution | default, minimum, changed | Classic | added header label x 724.9 to 791.9 | added header x 709.9 to 710.2 (opening) | 81.7 right | 13 to 26 |
| Schema Column Evolution | default, minimum, changed | Figtree Studio | x 724.9 to 782.6 | same | 72.4 right | 13 to 25 |
| Schema Column Evolution | default, minimum, changed | Inter Studio | x 724.9 to 784.5 | same | 74.3 right | 13 to 25 |
| Schema Column Evolution | dense | Classic | two lines, x 724.9 to 952.9 | same | 242.7 right | 13 to 41 |
| Schema Column Evolution | dense | Figtree Studio | x 724.9 to 943.7 | same | 233.6 right | 13 to 39 |
| Schema Column Evolution | dense | Inter Studio | x 724.9 to 949.5 | same | 239.3 right | 13 to 40 |
| Work Decomposition | dense | Classic | parent title, two lines, x 83.5 to 596.5 | original slab x 90 to 590 | 6.5 each side | 13 to 88 |
| Work Decomposition | dense | Figtree Studio | one line, x 71.2 to 608.8 | same | 18.8 each side | 13 to 89 |
| Work Decomposition | dense | Inter Studio | two lines, x 74.0 to 606.1 | same | 16.1 each side | 13 to 89 |
| Nested Drilldown Window | dense | Classic | record 3 label, two lines, y 213.0 to 249.4 | receding slip y 210 to 230 | 19.4 below | 75 to 117 |
| Nested Drilldown Window | default | Classic | record 1 label, y 213.0 to 231.2 | receding slip y 210 to 230 | 1.2 below | 92 to 117 |
| Nested Drilldown Window | changed | Classic | record 2 label, y 213.0 to 231.2 | receding slip y 210 to 230 | 1.2 below | 54 to 73 |

Inside their box at every frame: the existing header label of every Schema Column Evolution example, every other Work Decomposition example, and every Nested Drilldown Window label under the Studio themes in the examples they accept (`default`, `changed`, `all-detail`). The `minimum` Nested Drilldown example has empty labels.

Refused under the Studio themes today, with the field named: Schema Column Evolution `minimum` (`laterRecord.id`, `unsupported-sequence`, the CJK id `界`, a glyph coverage refusal that M8 leaves alone), and Nested Drilldown Window `dense` (`records.0.label` and `records.3.label`, `height-overflow` and `word-overflow`).

Each label is faint at its worst frame (the added header label's group opacity is the header's `expansion`, near 0 at frame 13; a receding slip fades with `1 - child`), but later in each window it is plainly visible. Under Classic, the `dense` added header label is 0.50 opaque and 113.0 units past the header's right edge at frame 30, and 0.78 opaque and 40.6 past it at frame 36, a frame the preview contact sheet samples.

### `AVA-793`: Studio fit failures

| Preset | Examples | Studio theme | Slot (field) | Reason | Measured | Frames |
| --- | --- | --- | --- | --- | --- | --- |
| Pooled Donor Allocation | default, minimum, dense, changed, 1-13-fan, 13-1-fan, 1-13-side-by-side, 13-1-side-by-side, thirteen-to-one-envelope | both | `tokens.N.M.ordinal` (`contributions.N.earmarkedRequestId`) | `height-overflow` | ink bottom 166.906, box bottom 166.892: 0.014 over. Ink is 7.0 (Figtree) to 7.4 (Inter) tall in a box 9 tall | 19 to 77 or 19 to 97, only while tokens move |
| Compute Capacity Consolidation | default, changed | both | `hosts.2.capacityCpuHours` | `height-overflow` | digit ink 357.59 to 366.00 (Figtree), 357.27 to 366.00 (Inter); folded bay box top 359.62 at frame 114 | 114 to 179 |
| Compute Capacity Consolidation | dense, available-several-empty | both | `hosts.1`, `hosts.2`, `hosts.3` `.capacityCpuHours` | `height-overflow` | same, ink up to 8.86 tall above the baseline | 109 to 179 |
| Release Repair Obligations | changed | both | `issues.0.artifact.ordinal`, `issues.1.artifact.ordinal` | `word-overflow` | ink right 68.75 (Figtree), 68.89 (Inter); margin notch bound right 68.27 to 68.46 (Figtree), 67.85 to 68.02 (Inter): 0.29 to 1.04 over | all |
| Capability Matrix | changed | Inter only | `options.local.label` | `height-overflow` | heading ink top 94.89, focus frame inner top 95.00: 0.11 over | all |
| Proportional Symbol Area | minimum | Inter only | `sites.0.number` | `height-overflow` | ordinal ink top 323.27, circle chord top 323.48: 0.21 over | all |
| Catchment Union Gaps | dense | both | `households.9.index`, `households.11.index` ("10", "12") | `word-overflow` | ink 11.67 to 12.66 wide; house allows 10.23 (Inter) to 10.95 (Figtree): 0.7 to 2.4 over | all |
| Spatial Grid Binning | dense | both | `points.9.token` to `points.11.token` ("10" to "12") | `word-overflow` | ink 14.95 (Figtree), 15.56 (Inter) wide; token allows 12.19 to 12.88: 2.1 to 3.4 over | all |
| Pipeline Step Splice | whitespace | both | `preview.inputValue`, `preview.outputValue` | `invalid-input` | tab and newline characters in a single-line literal; not geometry | all |
| Nested Drilldown Window | dense | both | `records.0.label`, `records.3.label` | `height-overflow`, `word-overflow` | see the Nested Drilldown Window section | all |

Under Classic, Compute Capacity Consolidation draws the capacity digit of a folded host over its bay: the line box 354.0 to 369.6 sits over a folded bay 362 to 370 (8 units above it; the digit's ink, about 8.6 units tall above the baseline at 366, rises about 4.6 units above the bay) in the default, changed, dense and available-several-empty examples, from frame 110 to 178. In `dense` and `available-several-empty` the line box of the smallest host (capacity 1 of 8, a bay 13.75 tall) is above its bay from frame 1. Classic stays as it is for this preset by the kickoff default (settled question 3).

### What causes each failure

- **Schema Column Evolution** (`src/stock/presets/SchemaColumnEvolution/EvolutionHeader.tsx`). The added header rectangle grows from width 0 to 260 with `expansion` (frames 12 to 48 at the default tempo), while the label sits at a fixed offset (`x + 535`, wrap width 230) inside `<g opacity={expansion}>` (line 84). The label is drawn at full width from the first frame the box starts to open. Its fit hint already uses the header's settled width (comment at line 32), which is the documented rule for "a label that stays in place while its backdrop animates in around it", so no check sees the overrun. The label moves with its box (`x` slides from 190 to 80), so that rule does not hold here.
- **Work Decomposition** (`src/stock/presets/WorkDecomposition/WorkCutLinesAndParentLabel.tsx`). The parent title wraps at 540 (line 59) and starts centred inside a slab 500 wide (`OriginalWorkSlab.tsx`, `x={90}`, `width={500}`) from frame 12 until it rises above the bracket during 86 to 124. The comment at line 35 records the mismatch. Its curated bounds take the canvas width, so the check never holds it to the slab.
- **Nested Drilldown Window** (`getDrillRecordLayoutFromInputAndFrame.ts` line 137, `DrillRecord.tsx` lines 30 to 50). A record that is not a detail shrinks from height 40 to 20 while it fades (`1 - child`, or `1 - parent` for a one-level selection). Classic wraps its label at 268 and draws it at its full height (one line ends 21.2 below the slip top, two lines 39.4). The curated container instead fixes the height by phase: 20 for every selected-parent record that is not a detail, at every frame, even while its slip is still 40 tall, and 28 for a record covered by the next slip in the middle-phase stack (`_getRecordLabelHeight`).
- **Pooled Donor Allocation** (`DonorToken/DonorRequestOrdinal.tsx`, `DonorToken/DonorToken.tsx`). The ordinal's baseline (`y={17}`) sits exactly on the bottom edge of its bounds (`{ x: -7, y: 8, width: 14, height: 9 }`), which is the tip of the earmark tag's notch (`M-7 8 H7 V20 L0 17 L-7 20 Z`). Curated ink is rounded outward to a 1/64 unit grid in canvas coordinates (`src/textMetrics/getBoundsFromEdges.ts`). At a fractional token position the digit's bottom rounds past the notch tip by less than 1/64, so the check fails only while tokens move and passes at rest. The issue's reading ("text is too tall") is not what happens: the ink is 7.0 to 7.4 tall in a box 9 tall.
- **Compute Capacity Consolidation** (`HostBay/HostBay.tsx` line 31, `HostLabels.tsx`). An emptied host's bay folds from its capacity height to 8 units (`Motion.mix({ t: fold, from: capacityHeight, to: 8 })`). The capacity digit stays at baseline 366 inside the bay, and a 12 unit digit is 8.4 to 8.9 tall, so it cannot fit an 8 unit bay.
- **Release Repair Obligations** (`ReleaseArtifact/ReleaseNotchGeometry.constants.ts`, `getReleaseNotchBounds.ts`). The `margin-notches` mark is a triangle 16 deep (`tipX: 16`) whose usable width narrows toward its tip. Studio tabular digits are wider than Arial's and do not fit it.
- **Capability Matrix** (`getCapabilityColumnFocusBox.ts` line 17). The focus frame's top is at y 94; Inter's cap height reaches 0.11 above its inner edge.
- **Proportional Symbol Area, Catchment Union Gaps, Spatial Grid Binning, Pipeline Step Splice:** see their rows in decision 6.

## Design

### The rule each decision follows

For every example the spec chooses one of four outcomes and records why:

1. **Change the drawing:** the label is drawn differently (wraps, appears later) so it stays inside the box that is drawn.
2. **Widen the box:** the drawn shape grows to hold the label. Under a Studio-only fix, no text moves: the conversion gate fails on `curatedPositions` when text moves under a curated theme for an input both revisions draw, so a Studio-only fix changes shapes, never text, wherever another input of the same preset already draws under a Studio theme.
3. **Reveal the label with its box:** the label is not drawn until its box is drawn large enough to hold it.
4. **Refuse:** the example stays refused, and the refusal names its input field.

Every fit hint changed by M8 describes the box as it is drawn at that frame. The rule in `docs/font-system/paint-measured-conversion.md` that holds a label to its backdrop's settled box stays for the labels that use it elsewhere; M8 removes Schema Column Evolution's added header label from it.

A Studio-only change branches on the font source of the role that paints the label, as `BatchTitle.tsx` and `DrillRecord.tsx` already do (`VIDEO_FONT_REGISTRY[role.fontId].source === "curated"`). Each such branch is a geometry fork that Classic parity requires; M9 lists them when it recounts.

### 1. Schema Column Evolution: reveal the label with its box (M8-D1)

- The added header label is not drawn until the header has finished opening (`expansion === 1`, frame 48 at the default tempo). It then fades in with the theme's `motion.reveal` from that frame. Nothing else in the preset moves or changes timing.
- Its fit hint becomes the drawn header box. At every frame the label is drawn, the header is fully open at the settled `x`, so the existing bounds (the header's inner box, its width further limited by `openingSpace` to 249.5) already lie inside the drawn box. They stay as they are, so no curated verdict loosens. The comment at line 32 is rewritten to say the label is drawn only once its header is open.
- Applies to all four examples and all three themes. Classic is corrected under C4.
- The label first paints when `motion.reveal` of the header's opening frame turns above 0, which is frame 49 at the default tempo and moves with the theme's tempo. The preset's own visible-text test oracle (the frame from which the added label counts as painted) moves from frame 12 to that frame.
- **Rejected:** a clip path that wipes the label in with the growing header. The text fit check cannot see a clip, so it would still measure the whole label, and the paint envelope helper the preset tests use rejects `clip-path` on text (`SvgFrameAttributes.ts`). Fading the label in as soon as the measured label fits the growing box was also rejected: its timing would depend on the theme's font, so the same input would animate differently per theme.

### 2. Work Decomposition: change the drawing, wrap at the slab (M8-D2)

- The parent title wraps at 480 (the slab's 500 minus 10 on each side) instead of 540, at every pose. It stays centred on x 340, the slab's centre, so it stays inside the slab while it sits there and inside the bracket (x 66 to 614) once settled.
- Its curated bounds take the slab's inner horizontal extent (x 90.5 to 589.5, the slab's one-unit stroke inset) instead of the canvas width, at every pose. The slab's position and size move into `WorkSlabGeometry.constants.ts`, read by both `OriginalWorkSlab` and the title's fit, so the box and the check have one description.
- Only titles wider than 480 change. Among the examples that is `dense`: the 28 `W` title wraps to two lines under all three themes (Classic already draws it on two lines today, 513 wide; Figtree Studio draws one line 537.6 wide).
- Classic admission does not change for a valid input: `parentLabel` is at most 28 characters (`WorkDecomposition.schema.ts`), and at 480 any 28 characters of the widest Arial glyphs (`W`, `@`, about 19 to 20.3 units at this size) break into two lines within `maxLines={2}`. The gate's `classicVerdict` must stay empty for this preset to confirm it.
- **Rejected:** widening the slab to 540. The slab, its cut lines, the pieces' proportional partition and the brackets all derive from it, so every example would change.

### 3. Nested Drilldown Window: widen the box, a receding slip keeps its label's room (M8-D3)

- A record that is not a detail still fades as it recedes, but its slip shrinks no further than its label: its height is never less than the label's measured bottom edge below the slip's top plus the half stroke, never more than its starting height of 40 (so a theme with taller lines cannot grow a slip past the 42 unit record pitch, and such a label stays refused), and otherwise follows today's 40 to 20 path. The measurement is the one the label is drawn with (the Classic wrapped slot at 268, or the curated wrapped slot), so the slip and the check read one description.
- The curated container for every record becomes the slip as drawn at that frame, or the visible band above the next slip where a following slip in the same middle-phase stack covers it (28 today). The constant 20 for a selected-parent record that is not a detail goes away.
- Effect under Classic: the receding strip in `default` and `changed` settles at about 21.7 instead of 20 (the one-line label's line box ends 21.2 below the slip top); in `dense`, receding record 3 stays about 39.9 tall instead of flattening to 20. The plan records the exact heights from the Classic measurement. Under the Studio themes a one-line receding label already fits in 20, so `default` and `changed` draw as before.
- The `dense` example stays refused under both Studio themes. Measured with the change drawn: `records.0.label` (`word-overflow`, `height-overflow`) and `records.3.label` (`word-overflow`, at the slip's corner: ink starts at x 52.0, the container allows 52.5). In the middle phase, records 0 and 6 stack 28 apart and record 6 covers record 0's second line. That pitch is what lets eight records fit the canvas: eight slips 28 apart from y 324 end at 560, while 42 apart the last would start at 618, below the 600 unit canvas. The acceptance test pins exactly those two fields.
- Under Classic, `dense` draws record 0's second line partly covered by record 6's slip during the middle phase (about frames 40 to 118). That is a neighbouring slip covering a label, which neither issue names and which the docs already say is not checked; M8 leaves it (settled question 2).
- **Alternative:** stop receding slips shrinking at all (`to: isDetail ? 50 : 40`). Simpler, with no measured geometry, but every receding slip in every two-level example would stay 40 tall under all themes, and the creative direction describes groups receding "into a parent strip" (settled question 1).

### 4. Pooled Donor Allocation: widen the box under the Studio themes (M8-D4)

- Under a curated data role, the earmark tag hangs one unit lower (`M-7 8 H7 V21 L0 18 L-7 21 Z`) and the ordinal's bounds grow to height 10 (y 8 to 18). The ordinal itself does not move. Its ink bottom, at most 17.2 with round-digit overshoot and the 1/64 rounding, clears the new notch tip by about 0.8.
- Classic keeps the 8 to 20 tag and its markup.
- **Rejected:** raising the ordinal's baseline under the Studio themes. It moves text. No Pooled Donor input draws under a Studio theme today, so the gate would probably accept it, but the gate compares each input and stress row separately, and a box change cannot add a `curatedPositions` entry at all.

### 5. Compute Capacity Consolidation: widen the box under the Studio themes (M8-D5)

- Under a curated data role, an emptied host's bay folds to 16 units, or to its capacity height when that is smaller, instead of 8, so a fold never grows a bay. With the bay's one-unit hairline, a 16 unit bay's box top is at 354.5 and the tallest Studio digit's ink top is at 357.14 (Inter `2`), a clearance of about 2.6. The smallest host in any example (capacity 1 of 8 in `dense`, `unchanged-all-occupied` and `available-several-empty`, height 13.75) keeps its height; its digit fits it under both Studio themes today with 0.5 (Inter) to 0.8 (Figtree) to spare. A host whose capacity height is shorter than its digit is refused at `hosts.N.capacityCpuHours` before and after M8.
- Classic keeps the 8 unit fold and draws the digit over it as today (settled question 3).
- A theme edit that makes the digit taller than the folded bay is refused at `hosts.N.capacityCpuHours`, as today. A fold height derived from the measured digit was rejected: the bay would depend on the label's measurement and need it before the bay is drawn, for no gain over a constant the check already guards.

### 6. Lower-priority examples (M8-D6)

The roadmap includes the lower-priority examples "where the fix is the same kind". M8 takes that to mean: a fixed shape, not one whose size encodes data, gains less than about 2 units under the Studio themes only, and no text moves.

| Example | Theme | Decision | Why |
| --- | --- | --- | --- |
| Release Repair Obligations `changed` | both Studio | Widen the box: under a curated data role the margin notch is 20 deep instead of 16, in the shared `RELEASE_NOTCH` the notch drawing and its bounds both read | Same kind as decision 5. About 2.3 more usable width at the ordinal's band covers the 1.04 overflow. The tip stays 12 units clear of the caption at `artifactX + 32` |
| Capability Matrix `changed` | Inter Studio | Widen the box: under a curated role the focus frame's top moves up one unit and its height grows one unit, in `getCapabilityColumnFocusBox`, which both the frame and the heading's container read | Same kind as decision 4. Clears the 0.11 overflow by about 0.9. Applied to both Studio themes so the frame does not depend on which curated face is set |
| Proportional Symbol Area `minimum` | Inter Studio | Refuse, `sites.0.number` | The circle's area encodes the site's value, so it cannot grow. Centring the ordinal would move text for every input Inter Studio draws today, which the gate fails |
| Catchment Union Gaps `dense` | both Studio | Refuse, `households.9`, `households.11` | Two-digit house numbers exceed a house icon sized for one digit by up to 2.4. Widening the icon changes every house under the Studio themes to serve a stress example |
| Spatial Grid Binning `dense` | both Studio | Refuse, `points.9` to `points.11` | Two-digit counts exceed the 17 unit token by up to 3.4, and tokens are packed into grid cells |
| Pipeline Step Splice `whitespace` | both Studio | Refuse, `preview.inputValue`, `preview.outputValue` | Tab and newline characters in a single-line literal. Not a geometry limit |
| Nested Drilldown Window `dense` | both Studio | Refuse, `records.0.label` (decision 3) | The middle-phase stack pitch cannot grow |

Classic is unchanged for all of these presets.

### 7. The Studio admission test's known list (M8-D7)

`KNOWN_SVG_OVERLAP_PRESETS` in `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts` loses both presets. An empty known list and its "unexpectedly passing" branch would be code nothing reaches, so both go, and the test asserts that every stock preset's default passes under both Studio themes.

## Classic parity

- Classic markup is identical for every preset except Schema Column Evolution, Work Decomposition and Nested Drilldown Window. Pooled Donor Allocation, Compute Capacity Consolidation, Release Repair Obligations and Capability Matrix change only under a curated role; the gate's `classicMarkup` must stay empty for them against the recorded baselines.
- For the three corrected presets, Classic changes only as decisions 1 to 3 describe, and no Classic verdict changes: the gate's `classicVerdict` must be empty for them before their baselines are re-recorded.
- The three corrections are not Classic-only drawing: they also move text under the Studio themes (Work Decomposition `dense` rewraps its title, Schema Column Evolution's added label paints later). The gate records where curated text sits at frames 0, 30, 60, 90, 120, 150 and 179 and fails on any change, so before the re-record its `curatedPositions` lists those rows for the three presets. That is expected, not a Studio regression: each entry is traced to decision 1, 2 or 3, and an entry that traces to none of them blocks the re-record. A recorded baseline file holds every theme's rows for one preset, so the re-record into the scratch folder rewrites the Classic markup rows and these Studio position rows together.
- The Classic baselines are re-recorded only after Pablo has reviewed the contact sheets (Verification, step 4).

## Docs

- **Statement location (M8-D8):** `docs/video-theme.md`, section "Compatibility behavior and supported-combination limits", as a new bullet after "Classic isolation", where a theme author looks before editing typography:

  > **Classic has no positional check:** in stock graphics, text set in a legacy face (`arial`, `courier`, `figtree` or `systemMono`, which is every role in `classic`) is checked only against the width and line budgets `develop` had, never against the box drawn for it. Editing such a theme's typography (family, size, line height or tracking) can push text out of its box or off the canvas with no error. To change typography, start from `figtree-studio` or `inter-studio`, whose fit check holds every label to its own box and names the field that does not fit.

- One sentence in `docs/font-system/paint-measured-conversion.md`, section "Checks at a drawing site", for preset authors: under Classic only the authored width and line budgets are checked, and the bounds and containers in a `fit` hint are checked under curated themes only.
- No preset metadata changes: the creative direction of Schema Column Evolution ("Frames 12-48 ... unfold one new column from the header seam"), Nested Drilldown Window ("other groups recede into a parent strip") and Compute Capacity Consolidation ("hosts fold into the chosen idle-state outline") stays true.
- No inventory describes the changed geometry. The plan confirms with a search for each touched constant.

## Test strategy (red/green)

"Inside its box" means the envelope from `SvgPaintAssertions` (Classic line box, curated ink) lies inside the drawn rectangle, measured the way this spec measured it. Each test below is written first and fails at `ffac7e9ca` for the reason stated.

1. **Schema Column Evolution, drawn box.** For each example under each shipped theme it accepts, at every frame the added header label is drawn, its envelope lies inside the drawn added header. Red: all four examples under Classic, and `default`, `dense`, `changed` under both Studio themes (frames 13 to 41). `minimum` under the Studio themes asserts a refusal naming `laterRecord.id`.
2. **Work Decomposition, drawn box.** For each example under each theme, while the title's top is at or below the slab's top, its envelope's x range lies inside the slab. Red: `dense` under all three themes. A second test checks that the title's curated bounds span the slab's inner horizontal extent, read from the same constants the slab is drawn with. Red today, because the bounds span the canvas.
3. **Nested Drilldown Window, drawn box.** For `default`, `changed` and `all-detail` under each theme, and `dense` under Classic, every record label's envelope lies inside its own slip at every frame it is drawn. Red: `default`, `changed` and `dense` under Classic. `dense` under the Studio themes asserts a refusal that names only `records.N.label` fields and includes `records.0.label`.
4. **Studio admission.** Removing the known list (M8-D7) makes `studioFontAdmission.integration.test.ts` fail on `pooled-donor-allocation` and `compute-capacity-consolidation`. Green after decisions 4 and 5.
5. **Studio examples.** Every example of Pooled Donor Allocation, Compute Capacity Consolidation and Release Repair Obligations, and Capability Matrix `changed`, passes `getStockRequestTextFitReport` under both Studio themes. This is the existing own-box matrix, not a new file: `REJECTED_FIXTURES` in `src/stock/textFit/__tests__/ownBoxStockTextFit.constants.ts` lists those examples as expected Studio rejections today, and `ownBoxStockTextFit.integration.test.tsx` already asserts every example of every preset under all three themes. Removing each preset's entries from that list is the red step (the test then fails for exactly those examples) and is green after decisions 4 to 6. The list is a shared test file the first draft of this spec missed. Capability Matrix `dense` stays a glyph coverage refusal and is not part of this test.
6. **Refusals that stay.** Each refused example in decision 6 is refused under the Studio themes it fails, with every issue naming a field of that example. Green at the start and kept, so a later change cannot start drawing them outside their box.

Frame ranges in tests 1 to 3 cover the measured overrun windows plus a settled frame, so each test file stays within the suite's usual run time; the plan picks them.

Tests that must stay green unchanged: each touched preset's own tests, `ownBoxStockTextFit.integration.test.tsx`, the sentinel theme tests, and `studioThemesFollowClassic.integration.test.ts`.

## Verification plan

1. **Suite.** Focused test files, then the full producer suite, `pnpm type-check:video-producer` from the repository root, and strict lint, run one at a time.
2. **Conversion gate.** Copy the recorded baselines to a scratch folder and never edit the originals. From `apps/ava-video-producer`, run `PRESETS=schema-column-evolution,work-decomposition,nested-drilldown-window,pooled-donor-allocation,compute-capacity-consolidation,release-repair-obligations,capability-matrix RECORD_DIR=<scratch> node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts`.
   - Pooled Donor Allocation, Compute Capacity Consolidation, Release Repair Obligations and Capability Matrix: `"failures":0` against the recorded baselines. Every `curatedLoosened` and `stressChanged` entry is classified one by one; each is expected to be an own-box fix from decisions 4 to 6.
   - The three corrected presets, before re-recording: `classicVerdict`, `curatedStricter`, `drawsFailingInput` and `throwsOnPassingInput` empty. Every `classicMarkup` and `curatedPositions` entry is listed and traced to decision 1, 2 or 3.
3. **Motion Atlas error list** under each Studio theme, by the same report the Atlas runs, and once in the browser: serve the showcase on a port other than 4273, open the Motion Atlas with `?theme=figtree-studio` and then `?theme=inter-studio`, choose "View all errors", and screenshot headless into `.temp/feat-fs-m8-preset-layouts/`. Expected: Figtree Studio 4 of 647 (`pipeline-step-splice:whitespace`, `nested-drilldown-window:dense`, `catchment-union-gaps:dense`, `spatial-grid-binning:dense`); Inter Studio 5 of 647 (the same four and `proportional-symbol-area:minimum`).
4. **Contact sheets before any re-record.** For every changed Classic example (Schema Column Evolution `default`, `minimum`, `dense`, `changed`; Work Decomposition `dense`; Nested Drilldown Window `default`, `changed`, `dense`), write the request to a JSON file and run `pnpm motion preview <preset> --input <file> --theme classic` (render concurrency 1) at `ffac7e9ca` and at the final revision. The standard sampled frames (0, 18, 36, 90, 150, 179) show the corrected moments for Schema Column Evolution (18 and 36), Work Decomposition `dense` (18 and 36) and Nested Drilldown Window `dense` (90). Schema Column Evolution `default`, `minimum` and `changed` overrun only at frames 13 to 26, between the samples, so each of those sheets adds one still at frame 20, rendered by the same still renderer with a scratch script outside the repository (no repository change). Nested Drilldown Window `default` and `changed` overrun by 1.2 units in windows (frames 92 to 117 and 54 to 73) that also fall between the samples, but their receding slip is drawn at under 5% opacity there, so a still from inside the window shows no visible difference: an added still was measured and dropped, and the drawn-box test of decision 3 is the evidence for those two examples, which the review request says. Each sheet states which frames are standard and which are added. Pablo reviews the before and after sheets. Only then are the three presets re-recorded with `MODE=baseline` into the scratch copy, and the gate run again to `"failures":0`. The re-recorded files stay in the scratch folder and the report.
5. **Studio pictures.** The same contact sheets under `figtree-studio` for the four Studio-only fixes and the three corrected presets, read by the controller (not a gate for Pablo), because the gate cannot see a picture.

### Acceptance mapping

| Roadmap acceptance | Evidence |
| --- | --- |
| Each named example is drawn inside its box under every shipped theme, or refused with a reason that names the field | Tests 1 to 3, 5 and 6; the Motion Atlas lists in step 3 |
| Both presets leave the known list of the Studio admission test | Test 4 |
| Classic markup identical for every other preset, gate at zero failures for the touched presets | Step 2 |
| Corrected Classic pictures reviewed as contact sheets before the baseline is re-recorded | Step 4 |
| Motion Atlas error list checked under each Studio theme | Step 3 |

## Decisions

| ID | Decision | Reason |
| --- | --- | --- |
| M8-D1 | Schema Column Evolution: the added header label is drawn only once its header has opened, then fades in | The label cannot fit a growing box; a clip is invisible to the check and to the paint helper |
| M8-D2 | Work Decomposition: title wraps at 480, curated bounds held to the slab | The 540 wrap budget was wider than the 500 slab; Classic admission unchanged for valid input |
| M8-D3 | Nested Drilldown Window: a receding slip shrinks no further than its label; container is the drawn slip | Fixes every receding overrun with the least visual change; `dense` stays refused under Studio at the stack |
| M8-D4 | Pooled Donor Allocation: earmark tag one unit longer under curated roles | The baseline sat on the notch tip and 1/64 rounding failed it in motion; no text moves |
| M8-D5 | Compute Capacity Consolidation: under curated roles an emptied bay folds to the smaller of 16 and its capacity height; Classic unchanged (kickoff default kept) | The 8 unit folded bay was shorter than the digit |
| M8-D6 | Lower-priority: Release Repair Obligations and Capability Matrix fixed as boxes under curated roles; the other five refused | Same kind only where a fixed shape grows a little and no text moves |
| M8-D7 | Delete the Studio admission test's known list | Empty after M8; its branch would be unreachable |
| M8-D8 | Classic statement in `docs/video-theme.md`, with one sentence in `docs/font-system/paint-measured-conversion.md` | Where theme authors and preset authors each look |

## Questions settled with the owner

These could not be settled from the code. Pablo answered all four on 2026-12-15 as recommended: 1(a), 2(a), 3(a), 4(a).

1. **Nested Drilldown Window receding slip.** (a) Shrink no further than the label (M8-D3, recommended: smallest visual change, keeps the "parent strip"). (b) Stop receding slips shrinking at all: simpler code, but every two-level example draws 40 tall receding slips under every theme.
2. **Nested Drilldown Window `dense` under Classic, second line covered in the middle-phase stack.** (a) Leave it (recommended: a neighbouring slip covering a label, which neither issue names and the docs say is not checked; the pitch cannot grow). (b) Hide a covered second line while the slip is stacked, a further Classic change C4 does not name.
3. **Compute Capacity Consolidation under Classic.** The capacity digit is drawn over a folded bay (line box 8 above it). (a) Keep Classic unchanged (recommended: the kickoff default, and C4 limits Classic corrections to three presets). (b) Correct Classic too, which needs Pablo's approval as a fourth Classic correction.
4. **Lower-priority scope.** (a) Fix Release Repair Obligations `changed` and Capability Matrix `changed` in M8 (M8-D6, recommended: same kind, small, no text moves). (b) Leave both refused and file one follow-up with the other refused examples.

## Out of scope

- A positional check for Classic (C5), and any Classic change outside the three presets of C4.
- The fit model: the 1/64 ink rounding, the reason code `invalid-input` for control characters in a single-line literal, and how containers inset at rounded corners.
- The `AVA-792` Classic cases with letter spacing 2: Reject and Replace, Document Region Drift Check, Map Cluster Unfold, the Nested Drilldown Window title and the Work Decomposition default title. They need an edited Classic theme, which by C5 has no positional check, and the docs statement (M8-D8) warns authors. M8's Work Decomposition wrap at 480 is measured for the shipped Classic theme only. The cosmetic Readiness Latch Classic wrap that ends at x 960.1 is also left as recorded.
- M7's files and fixes (stroke inset, overshoot reason, coordinate validation).
- Studio failures that neither issue lists and that are glyph coverage refusals (`unsupported-sequence`): Capability Matrix `dense`, Spatial Grid Binning `changed`, Schema Column Evolution `minimum`. The Motion Atlas omits them as legacy script stress fixtures.

## Risks

- **Re-recording hides a regression.** Re-recording the three Classic baselines makes the gate pass by definition for them. The pre-re-record gate output, classified entry by entry, and the reviewed contact sheets are the only evidence; both go in the report.
- **M7 overlap.** M7 changes stock fit diagnostics in the same text fit code. M8 changes preset drawing sites and one test only, so a conflict at integration is unlikely, but both milestones run the gate on shared baselines; each uses its own scratch copy.
- **Measured geometry in Nested Drilldown Window.** M8-D3 makes a slip's height depend on its label's measurement. If measuring before drawing the slip reports the label twice, the plan uses the existing `fit: { skip: true }` pattern the Classic path already uses.
- **Theme tempo.** M8-D1 ties the label's appearance to the header's opening, which scales with the theme's tempo; tests use the default tempo and one test with a scaled tempo confirms the label still waits for the header.
- **Suite time.** Frame-by-frame drawing tests are slow; bounded frame ranges keep each file near the suite's other preset tests.

## Size estimate

From reading, not from making the change: about 120 lines of drawing code across seven presets, about 300 lines of tests, and about 10 lines of docs. The controller reports the measured line change.

## Checks run while writing this spec

- Drew Schema Column Evolution, Work Decomposition and Nested Drilldown Window at every frame of every example under all three shipped themes and measured each named label against the rectangle it is drawn on (the `AVA-792` table).
- Ran the Motion Atlas report over every preset's default and fixtures under both Studio themes: 17 and 19 failures of 647, matching the issues.
- Ran the slot probe over all frames for each failing Studio slot of the twelve presets in the two issues (the `AVA-793` table), and drew Compute Capacity Consolidation under Classic to measure the folded bay.
- Confirmed the 1/64 outward ink rounding in `src/textMetrics/getBoundsFromEdges.ts` and that the Pooled Donor ordinal passes at rest.
- Confirmed the preview sample frames (`scripts/stock/StockFingerprintModule/StockFingerprintModule.ts`: 0, 18, 36, 90, 150, 179) and the `motion preview --input --theme` flags.
- Ran the conversion gate for the seven touched presets against a scratch copy of the recorded baselines: `"failures":0` for each (rows: Schema Column Evolution 432, Work Decomposition 273, Nested Drilldown Window 627, Pooled Donor Allocation 828, Compute Capacity Consolidation 771, Release Repair Obligations 576, Capability Matrix 864). Release Repair Obligations already lists two `stressChanged` entries at the start revision, unrelated to M8: its default input under the `wide-tracking` copies of both Studio themes, rejected in the baseline (`labels.ready` `height-overflow`, `labels.register` `word-overflow`), is accepted today. The plan classifies them as pre-existing.
