# Converting a stock preset to paint-measured text fit

A converted preset draws with its `develop` drawing code, checks text where it is painted, and has no declared slot producer. This is the procedure for one preset. Run every command from `apps/ava-video-producer` unless it says otherwise.

## What a converted preset looks like

- Its contract has `renderTextFit: true`, no `textLayout` and no `getSlots`. A contract built with `makeLegacyContractFromDefinition` spreads that call and adds the flag, as `src/stock/presets/NetworkGraph/NetworkGraph.contract.ts` does. A hand-authored contract sets the flag directly.
- Its input schema is structural: lengths, shape, enums, references. It has no width refinement.
- Its drawing files match `develop` except where a text site needs a hint, a Classic reference width, or a lint fix.
- It has one row in `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx` and no slot tests under `src/stock/__tests__`.

## Checks at a drawing site

- A text primitive (`Text`, `FitText`, `Pill`, `Eyebrow`, `Caption`, `CircleNode`, `StockLabel`, `MeasuredSvgText`) reports what it paints when preflight renders it, and refuses the same run while drawing. In a paint-measured preset both paths hold every run to the canvas, hinted or not.
- Add a `fit` hint (`src/stock/textFit/textFit.types.ts`) to give a run a `slotId` and `fieldPath`, so a failure names the input field, and to state a box the preset draws for the label: `bounds` or `container`.
- Where `develop` already passes a width and a line count to `FitText`, that is the wrapping budget. Do not restate it. A wrapped run still needs the canvas as bounds, because its second line can leave the frame.
- Text inside a translated or moving group is checked where it is painted: in the group's coordinates, at that frame's pose, including authored rise or travel.
- A label that stays in place while its backdrop animates in around it is held to the backdrop's settled box. Say so in a comment at the site. A label that moves with its box is still checked at the pose where it is painted.
- A box with rounded corners is narrower near its top and bottom. Take the inset from the painted corner at the text's vertical position.
- Every width gate `develop` had in the schema (a `createLabelSchema` call with `bounds`, or any Arial or Courier width refinement) is restated at the drawing site as `classicReference` with the same font size and width. Classic rejects exactly where `develop` rejected, under any theme.
- Native SVG text that Classic never bounded (fractions, counts, marks) stays unbounded under Classic, in preflight as well as in drawing.
- Animated text (counters, typed text) lists every state it can take in `envelopeTexts`.
- A drawing site that needs the measured run (a caret, an underline, a grid of cells) gets it from `measureSlotForPaint` (`src/stock/textFit/measureSlotForPaint.ts`), which takes single-line and wrapped slots, or paints through `MeasuredSvgText` (`src/stock/graphics-common/MeasuredSvgText.tsx`).
- Neighbouring shapes are not checked. Do not use `TextFitObstacles`, `TextFitTranslate`, `TextFitVisible` or `TextFitObstacle`.

## Procedure

1. Record the baseline before any edit, on the untouched tree:
   `PRESETS=<ids> MODE=baseline node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts`
   Never record a baseline after editing the preset.
2. List the width gates in the preset's `develop` schema: `git show 61095ec72:apps/ava-video-producer/src/stock/presets/<Name>/<Name>.schema.ts`. Write them down. Step 6 restates each one.
3. Restore the drawing files from `develop`: `git checkout 61095ec72 -- <paths>` for files that existed there. Keep the branch's contract, schema, fixtures, metadata and controls files.
4. Delete what the branch added for the slot model in that preset: the slot producer and everything only it imports, `*CheckedLabel.tsx` copies, slot contexts, text-geometry, obstacle, clearance and pose files.
5. Opt the contract in: remove `textLayout`, add `renderTextFit: true`, and point `inputSchema` at the structural schema.
6. Make the restored code compile and draw. Add hints and Classic reference widths as described above. Keep a note of every line that differs from `develop` and why.
7. Delete the preset's slot tests under `src/stock/__tests__` and inside the preset folder. Where a harness or fixture file there serves several presets, remove only this preset from it.
8. Add the preset to `REJECTED_FIXTURES` in `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, with the ids of the fixtures the curated themes must reject.
9. Run the gate: `PRESETS=<ids> node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts`
10. Run the table test, the preset's own tests, and `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`. When that last test reports a resolved known overlap, remove the preset from `KNOWN_SVG_OVERLAP_PRESETS` as its message says.
11. Type check from the repo root with `pnpm type-check:video-producer`, and lint the files you touched with `pnpm exec oxlint <paths>`.

## The gate

`scripts/textFit/comparePaintMeasured.mts` evaluates the default input, every fixture, and stress mutations of the default input (every string set to 10, 20, 40 and 80 characters as one unbroken word and as short words, every number multiplied by 1000) under `classic`, `figtree-studio` and `inter-studio`. It also evaluates the default input under three stressed copies of each theme: `tall-lines`, `wide-tracking` and `large-type`. It writes `.temp/paint-measured/<preset>.compare.json` at the root of the worktree and exits 1 when any of these is not empty:

| Field | Meaning |
| --- | --- |
| `classicMarkup` | Classic markup changed on some frame of a shipped input |
| `classicVerdict` | Classic accepts or rejects an input differently, under the plain theme or a stressed one |
| `curatedStricter` | A curated theme rejects an input it used to accept |
| `curatedPositions` | Text moved under a curated theme |
| `drawsFailingInput` | Preflight rejects an input that drawing still paints |
| `throwsOnPassingInput` | Preflight accepts an input that drawing refuses |

Two lists do not fail the gate and must be classified entry by entry. `curatedLoosened` holds inputs a curated theme used to reject and now accepts, with the slot and reason the old model named. `stressChanged` holds default inputs whose verdict under a stressed curated theme changed in either direction. Each entry is either a neighbour-clearance rule, dropped on purpose, or an own-box difference. An own-box overflow that is now accepted is a defect to fix.

The gate cannot see text that both models accept but that sits outside its own box, for example a label that fits the width it was given while its box is narrower. Read the drawing against the list above as well.

## When a preset does not fit this procedure

If a preset cannot pass the gate without a change to shared code, or without rebuilding a model of its own drawing, restore it, leave it on its declared slots, and report what it needs.
