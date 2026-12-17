# Stock text fit

Every stock preset checks its text where it paints it. Preflight renders the graphic to static markup, and every text primitive reports the run it painted. There is no declared slot producer. Run every command from `apps/ava-video-producer` unless it says otherwise.

## What a preset looks like

- Its input schema is structural: lengths, shape, enums, references. It has no width refinement.
- Its drawing files state, at each text site, the box the label must stay in and the Classic reference width where `develop` had one.
- It has one row in `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`.

## Checks at a drawing site

- A text primitive (`Text`, `FitText`, `Pill`, `Eyebrow`, `Caption`, `CircleNode`, `StockLabel`, `MeasuredSvgText`) reports what it paints when preflight renders it, and refuses the same run while drawing. In a paint-measured preset both paths hold every run to the canvas, hinted or not.
- Add a `fit` hint (`src/stock/textFit/textFit.types.ts`) to give a run a `slotId` and `fieldPath`, so a failure names the input field, and to state a box the preset draws for the label: `bounds` or `container`.
- Under Classic only the authored width and line budgets are checked: the `bounds` and `container` in a `fit` hint hold a label to its box under curated themes only.
- Where `develop` already passes a width and a line count to `FitText`, that is the wrapping budget. Do not restate it. A wrapped run still needs the canvas as bounds, because its second line can leave the frame.
- Text inside a translated or moving group is checked where it is painted: in the group's coordinates, at that frame's pose, including authored rise or travel. One exception: a group that enters from beyond the canvas edge is checked against the canvas at its settled position, because text still outside the frame is entering, not overflowing.
- A label that stays in place while its backdrop animates in around it is held to the backdrop's settled box. Say so in a comment at the site. A label that moves with its box is still checked at the pose where it is painted.
- A box with rounded corners is narrower near its top and bottom. Take the inset from the painted corner at the text's vertical position.
- Every width gate `develop` had in the schema (a `createLabelSchema` call with `bounds`, or any Arial or Courier width refinement) is restated at the drawing site as `classicReference` with the same font size and width. Classic rejects exactly where `develop` rejected, under any theme.
- Native SVG text that Classic never bounded (fractions, counts, marks) stays unbounded under Classic, in preflight as well as in drawing.
- Animated text (counters, typed text) lists every state it can take in `envelopeTexts`.
- A drawing site that needs the measured run (a caret, an underline, a grid of cells) gets it from `measureSlotForPaint` (`src/stock/textFit/measureSlotForPaint.ts`), which takes single-line and wrapped slots. It paints the result through `PaintedFitText`, `PaintedLiteralDataText` or `PaintedSvgText`, with `position` when a group supplies part of the pose. `MeasuredSvgText` (`src/stock/graphics-common/MeasuredSvgText.tsx`) measures and paints native text in one step.
- A preset does not ask which font profile is active, neither through a layout's `profile` nor through the registry's `source`. The painters decide. A `fit` hint gives its `container` under every font, because Classic's wrapped layout ignores it. A single-line slot with a width-only or target rule still reads the container's width under Classic, so check that rule before giving it a container. Lint refuses both questions, and the import of a profile's own painter, in `src/stock/presets/`.
- A difference in geometry that Classic needs stays in the preset, under an exemption: `/* oxlint-disable-next-line video-theme/no-preset-profile-branches -- <reason> */`. The reason says what Classic draws or checks differently there.
- Preflight renders 19 sampled frames while a film is edited and every frame of the loop when a film is validated or exported (`frameCoverage` in `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx`). One check measures each distinct text run once, however many frames paint it. Drawing refuses the same runs on every frame it draws.
- Neighbouring shapes are not checked.

## The gate

`scripts/textFit/comparePaintMeasured.mts` compares the current text fit with baselines recorded from the declared model that preceded this one. It evaluates the default input, every fixture, and stress mutations of the default input (every string set to 10, 20, 40 and 80 characters as one unbroken word and as short words, every number multiplied by 1000) under `classic`, `figtree-studio` and `inter-studio`. It also evaluates the default input under three stressed copies of each theme: `tall-lines`, `wide-tracking` and `large-type`. It writes `.temp/paint-measured/<preset>.compare.json` at the root of the worktree and exits 1 when any of these is not empty:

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
