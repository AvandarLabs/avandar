# Font System M7: Stock Fit Diagnostics (Design)

- **Roadmap:** `docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`, milestone M7.
- **Sources:** Linear `AVA-786` (a fully transparent stroke colour still insets a label's own box), `AVA-787` (Coordinate Quality Triage reports `invalid-input` under an overshooting travel easing), `AVA-788` (Fictional Conflict Globe throws on an out-of-range latitude). All three were found while converting stock presets to paint-measured text fit in PR 338.
- **Branch:** `feat/fs-m7-stock-fit-diagnostics`, cut from `ffac7e9ca` on `feat/video-producer-font-system` (the integrated head after M1 to M6, M10 and M11).
- **Kickoff defaults applied:** both M7 defaults are kept. A stroke colour insets fully when its alpha is above zero and not at all at zero, the same rule as stroke opacity (M7-D1). The overshoot case reports `unsupported-geometry` (M7-D6) and names the easing (M7-D5).
- **Status:** approved by Pablo on 2026-12-14, including M7-D4. Revised on 2026-12-15 after a self-review and the planning probes: corrections C1 to C12 from the plan are folded in, the scope of the stroke rule is stated (M7-D11), and the rejected narrower `when` is recorded under M7-D7. No approved decision changed.
- **Parallel milestone:** M8 runs at the same time from the same start revision and owns preset geometry. Nothing here edits an M8 preset (Schema Column Evolution, Work Decomposition, Nested Drilldown Window, Pooled Donor Allocation, Compute Capacity Consolidation) or its geometry (M7-D10).

Paths are relative to `apps/ava-video-producer` unless they start with `docs/roadmaps` or `docs/specs`, or name the repository root.

## Intent

Three stock fit cases start telling an author what to change. A label whose box has a stroke nobody can see (its colour's alpha is 0) gets that box back, as a stroke with opacity 0 already does. Moving text in Coordinate Quality Triage that rides an overshooting travel curve is refused as `unsupported-geometry`, and the message names the curve, instead of `invalid-input`. An out-of-range latitude in Fictional Conflict Globe is an ordinary validation issue at `incidents.N.latitude` instead of an exception. Under the Classic theme the producer accepts and draws exactly what it did before. The conversion gate's catch-all for a throwing report stays; M12 deletes it with the gate.

## Live state at the start revision

Every fact below was checked at `ffac7e9ca`. The "before" results come from a reproduction script run on that revision (see "Checks run while writing this spec"); they are the red half of each reproduction.

### AVA-786: a transparent stroke colour still insets the box

- **Where the inset is decided.** `src/stock/graphics-data/SourceMerge/SourceChip.tsx:54` builds the kind label's container with `stroke: rect.strokeOpacity > 0 ? rect.strokeWidth / 2 : 0`. The rect's stroke colour is `color` (`SourceChip.tsx:40`), which never enters the decision. `withContainer` (`src/stock/textFit/textFitSlotHelpers.ts`) then narrows the label's `availableBounds` by that stroke on every side, plus the rounded-corner inset.
- **Which colour the reproduction changes.** Source index 1 draws in the graphic's accent, not its own content colour (`src/stock/graphics-data/SourceMerge/SourceMergeHeading.tsx:32-38`). So the recorded reproduction sets `color.accent`. A literal content colour cannot carry alpha (`legacyColorSchema` is `#rrggbb`), but a theme colour can (`colorValueSchema` accepts `#rrggbbaa`).
- **The same opacity-only rule elsewhere.** Six more own-box insets decide on opacity alone. Five have the stroke colour at hand; `getPillTextSlot` is one call away from it:

| # | Site at `ffac7e9ca` | Inset | Opacity | Stroke colour |
| --- | --- | --- | --- | --- |
| 1 | `src/stock/graphics-data/SourceMerge/SourceChip.tsx:54` | `rect.strokeWidth / 2` | `rect.strokeOpacity` (`chipStrokeAlpha`) | `color` |
| 2 | `src/stock/graphics-networks/RadialNetwork/RadialHub/HubLabels.tsx:28-29` | `shapes.stroke(style.hubStrokeWidth) / 2` | `style.hubStrokeAlpha` | `accent` (`RadialHub.tsx:32`) |
| 3 | `src/stock/graphics-common/Pill.tsx:125` (`_withRoundedPillBounds`) | `0.5` | `pill.strokeAlpha` | the Pill's `color` prop (`PillShape.tsx:27`) |
| 4 | `src/stock/graphics-common/getSharedGraphicTextSlots.ts:137` (`getPillTextSlot`) | `0.5` | `pill.strokeAlpha` | the caller's pill colour (not passed today) |
| 5 | `src/stock/graphics-interface/StatusCycle/StatusBadge.tsx:50` | `0.5` | `pill.strokeAlpha` | `color` prop |
| 6 | `src/stock/graphics-interface/DotMatrix/CohortBadge.tsx:50` | `0.5` | `pill.strokeAlpha` | `color` prop |
| 7 | `src/stock/presets/NodeTraversal/TraversalRouteSummary/RouteSummaryCard.tsx:117` | `0.5` | `card.strokeAlpha` | `accent` (`Card` strokes in its `color`, `Card.tsx:37-38`) |

- **Outlines with no opacity rule.** About fifteen more own-box containers inset by their stroke unconditionally (for example `SchemaPanel.tsx:36`, `useEndpointCardFit.ts:29`, `StagePanel.tsx:32`, `CardContent.tsx:36`, `ScanRow.tsx:29`, `useMergePanelFit.ts:26`, and preset boxes such as `GridCell.tsx:37` and `DashboardWidgetPanel.tsx:67`). None of them has a stroke opacity setting, so none of them has the rule this issue extends. Two of them sit in M8 presets (`NestedDrilldownWindow`, `PooledDonorAllocation`). See M7-D11.
- **New or inherited strictness.** Inherited. The declared-slot check that the paint-measured conversion replaced computed the chip inset as `chip.chipStrokeAlpha > 0 ? chip.chipStrokeWidth * theme.semantic.stroke.scale : 0` (`_getBounds` in `src/stock/presets/SourceMerge/getSourceMergeSourceLayout.ts` at `6c181d8ca^`, deleted by `6c181d8ca` "measure source merge text where it draws"). It never read the colour either. `develop` has no own-box check for this label at all: it has no `getSourceMergeSourceLayout.ts`, and its `Pill` measures nothing. So the conversion carried the strictness over; it did not introduce it.

### AVA-787: overshoot reads as invalid input

- **Why `invalid-input`.** `TriageRowToken` (`src/stock/presets/CoordinateQualityTriage/TriageRowToken.tsx:12-26`) gives each row index a container that follows the token, so the text never leaves its own circle. But the token itself travels along `motion.ramp(..., motion.travel.easing)` (`makeCoordinateTriageFromInputAndFrame.ts:91-106`). With the easing `[0.25, 0, 0.75, 2]` it overshoots off the canvas. `getTextFitInsideOwnBounds` clips the box to the canvas (`src/stock/textFit/getTextFitInsideOwnBounds.ts:9-22`), the clipped box has no area, and `getSingleLineBoundsInputIssues` reports it as `invalid-input` at the field `availableBounds` (`src/stock/contracts/stockTextLayout/getSingleLineBoundsIssues.ts:12-31`). The frame-90 report confirms `field: "availableBounds"`.
- **Only the token text rides the curve.** `PlottedRow`, `PlottedRowAssociation` and the point marker draw at the target, not at `row.x`/`row.y`.
- **What sibling presets do.** Disclosure Aperture, Feedback Refinement, Portable Work Transfer, Prose Measurement Ledger and Utterance To Model Draft call `getUncertifiedMotionEasingFromTheme` (`src/stock/primitives/getUncertifiedMotionEasingFromTheme.ts`). It returns `unsupportedGeometry: "scale-arrive"` and `unsupportedGeometryField: "motion.travel.easing"` (or `motion.easingProfiles.<profile>`) whenever a checked curve can leave `[0, 1]`, and the text slot then fails with `unsupported-geometry`. Tradeoff Pivot reaches the same result through its own check (`src/stock/presets/TradeoffPivot/TradeoffLeafLabel.tsx:66-100`). The reason the siblings give for certifying the whole curve: preflight renders sampled frames, so an overshoot between two samples would be missed.
- **No preset names the easing in its message today.** `_toFilmIssue` (`src/showcase/textFit/evaluateStockRequestTextFit.ts:52-86`) keeps the input field path and drops the slot issue's own `field`, where `motion.travel.easing` sits. Its message is `issue.message ?? "${reason} (${fontId}/${instanceId})"`, and no motion-curve issue sets `message`. The drawing error (`buildOwnBoundsIssuesMessage`, `getTextFitInsideOwnBounds.ts:37-48`) prints the input field path, not the curve. Disclosure Aperture also omits `unsupportedGeometryField`, so its issue `field` falls back to `motion.entranceStyle` (`getFieldFromUnsupportedGeometry.ts:13`) although it checks travel.

### AVA-788: an out-of-range latitude throws

- **The bounds already exist.** `inputSchema` (`src/stock/presets/FictionalConflictGlobe/FictionalConflictGlobe.schema.ts`) declares `latitude: z.number().finite().min(-60).max(70)` and `longitude: z.number().finite().min(-180).max(180)`.
- **Why it throws anyway.** A `too_big` issue is continuable in Zod 4, so the object's `superRefine` (`FictionalConflictGlobe.schema.ts:28-62`) still runs. Its endpoint visibility rule calls `projectGlobePoint` for every incident (`:47-56`), and `projectGlobePoint` throws `Latitude must be finite and within ninety degrees of the equator.` for an absolute latitude above 90 (`src/stock/geography/projectGlobePoint/projectGlobePoint.ts:11-15`). The throw escapes `safeParse`, `getStockRequestTextFitReport` and drawing alike.
- **Only latitude beyond ±90 throws.** A latitude of 80 already returns `incidents.0.latitude: Too big: expected number to be <=70`, and longitude or `longitudeSweep.end` multiplied by 1000 already return ordinary issues, because `projectGlobePoint` normalises longitude.
- **The gate's catch-all.** `_getReport` in `scripts/textFit/comparePaintMeasured.mts` records a throwing report as `invalid-input`. It fired for 3 of 76,623 rows in the full gate run, all for this preset with `incidents.0.latitude=x1000`.

## Design

### 1. The stroke inset rule (AVA-786)

**Rule.** A stroke takes room from its label's box only if it paints something. Its effective alpha is its opacity times its colour's alpha:

- Effective alpha above 0: the box is inset by the stroke's full inset, exactly as today.
- Effective alpha 0, because the opacity is 0 or the colour's alpha is 0: no inset.
- **Partial alpha** (`0 < alpha < 1` in either factor): full inset. This is the rule partial opacity already follows. The check certifies geometry, not contrast: a faint stroke is still ink around the glyphs, and any threshold between "faint" and "visible" would be arbitrary (M7-D1).
- A colour whose alpha cannot be read counts as opaque, so it keeps today's inset.

**One helper.** A new module `src/stock/textFit/getStrokeInsetFromPaint/getStrokeInsetFromPaint.ts` states the rule once, beside the other container helpers:

```ts
import { toRgba } from "@mantine/core";

/**
 * How far a stroke insets the box a label must fit inside. A stroke that
 * paints anything, however faint, insets by its full `inset`. A stroke whose
 * opacity or colour alpha is 0 paints nothing and insets nothing. A colour
 * that cannot be read counts as opaque.
 */
export function getStrokeInsetFromPaint({
  inset,
  opacity,
  color,
}: Readonly<{ inset: number; opacity: number; color: string }>): number {
  return opacity > 0 && toRgba(color).a > 0 ? inset : 0;
}
```

`toRgba` from `@mantine/core` reads the alpha of `#rrggbbaa` and of comma-separated `rgba()`, and returns alpha 1 for anything else, including `transparent`, `hsla()` and space-separated `rgb()` (checked: `#ff550000` gives 0, `#ff550080` gives 0.502, `#ff5500` and `transparent` give 1, `#0000` gives 1). That covers every form a theme colour can take (`colorValueSchema` in `src/videoTheme/makeValueSchemaFromDefinition.ts` accepts `#rgb`, `#rrggbb` and `#rrggbbaa`) and every literal content colour (`#rrggbb`). The producer has no colour parser of its own to reuse. Stock code already depends on `@mantine/core` (`src/stock/theme/GraphicThemeHooks/GraphicThemeHooks.ts`), so no dependency is added (M7-D2).

**The seven sites use it.** Each site in the table above replaces its opacity-only ternary with `getStrokeInsetFromPaint({ inset, opacity, color })`, passing the values in the table's columns. The colour has to reach two of them, and two components need a small reshuffle to stay inside the 45-line function rule:

- `getPillTextSlot` gains a required `color: string` option. Its three callers pass the colour their pill shape strokes in: `Pill` (its `color` prop, through `usePillSlot`), `StatusBadge` and `CohortBadge` (their `color` prop, through `useBadgeFit({ text, color })`). The test fixture `createSharedPillSlot` (`src/stock/__tests__/sharedHeaderText.fixtures.ts:105`) and the two direct `getPillTextSlot` calls in `sharedHeaderText.geometry.integration.test.ts` pass an opaque colour. A required option makes every caller state the colour; there is no silent default (M7-D3).
- `Pill` stops destructuring `color` out of its props, so `color` reaches `usePillSlot` inside the props it already spreads, and `usePillSlot` passes it on to `_withRoundedPillBounds`. Passing it as a separate argument would take `Pill` to 46 lines.
- `RouteSummaryCard`'s fit hint moves into a small hook, `useRouteCardFit`, in the same file. The component is 43 lines today, and the helper call would take it to 47.

**Scope of the rule (M7-D11).** The rule applies where a container already insets only when its stroke paints, that is, at the seven sites whose inset already depends on the stroke's opacity. Containers that inset unconditionally keep doing so. They have no opacity setting, so the issue's premise ("the same way as a stroke with opacity 0") does not apply to them. Their over-inset can only refuse text that would fit, never admit text that overlaps ink. And bringing them under the rule would touch about fifteen more files, two of them in M8's presets. They are listed under "Follow-ups".

No other drawing changes. Under the shipped themes every colour a stroke can use has alpha above 0 (the only translucent swatches, Classic's `scrim` `#061019a8` and `shadow` `#06101455`, are not stroke colours here and are not 0 anyway), so no shipped verdict, markup or text position can move.

### 2. Coordinate Quality Triage certifies its travel curve (AVA-787)

**Certification.** `TriageRowToken` asks the same question the sibling presets ask, through the same helper, and passes the answer into its fit hint:

```ts
const theme = GraphicThemeHooks.useGraphicTheme();
const travel = getUncertifiedMotionEasingFromTheme({
  theme,
  kinds: ["travel"],
  neighbors: [],
});
// _getTokenFit({ row, strokeWidth, travel }) adds:
//   unsupportedGeometry: travel?.unsupportedGeometry,
//   unsupportedGeometryField: travel?.unsupportedGeometryField,
```

This is the shape `useTransferLabelGeometry` already uses (`src/stock/presets/PortableWorkTransfer/useTransferLabelGeometry.ts`). `getSingleLineTextLayout` checks `unsupportedGeometry` before the bounds input check (`getSingleLineTextLayout.ts:18-30`), so the canvas-clip `invalid-input` can no longer be reached for this slot while the curve is uncertified.

Consequences, stated so a reviewer can confirm them (M7-D4):

- Under a curated theme every row token is refused, at every frame, whenever the effective travel curve can leave `[0, 1]`. Today only tokens whose box leaves the canvas at a checked frame are refused.
- A mild overshoot that keeps every token on the canvas, for example `[0.3, 0, 0.7, 1.1]`, is accepted today and is refused after this change. This is the sibling presets' rule, for their reason: a sampled preflight cannot see an overshoot between samples, and the drawing at that frame would then throw.
- Classic is unchanged. The Classic layout path never reads `unsupportedGeometry` (it is read only in `_getGenericPreflightIssues` and `getSingleLineTextLayout`, both generic), so a Classic theme with the same easing still accepts and draws, as the before run shows.
- No shipped theme overshoots: `classic` binds `motion.travel.easing` to `$atomic.easing.inOut` (`[0.45, 0, 0.55, 1]`), and both Studio themes inherit it. The gate cannot see this change.

**Naming the curve: one message for every motion-curve diagnostic.** A new module `src/stock/contracts/stockTextLayout/buildMotionCurveMessageFromSlot/buildMotionCurveMessageFromSlot.ts`:

```ts
/**
 * The message for text refused because a motion curve that moves it can
 * leave the 0 to 1 range. It names the curve so the author knows which
 * setting to change. Returns undefined for every other slot.
 */
export function buildMotionCurveMessageFromSlot(
  slot: TextSlot,
): string | undefined {
  if (
    slot.unsupportedGeometry !== "scale-arrive" ||
    slot.unsupportedGeometryField === undefined
  ) {
    return undefined;
  }
  return `Motion curve ${slot.unsupportedGeometryField} can leave the 0 to 1 range, so this moving text cannot be checked. Use a curve that stays between 0 and 1.`;
}
```

`getTextSlotIssue` (`src/stock/contracts/stockTextLayout/getTextSlotIssue.ts`) uses it when the issue's reason is `unsupported-geometry` and no message was passed: `message ?? (issue.reason === "unsupported-geometry" ? buildMotionCurveMessageFromSlot(slot) : undefined)`. Every generic slot issue is built there (`getStockTextLayoutFromSlot._getFailure`, for both the wrapped and the single-line paths), so the report message, the CLI line and the drawing error all carry it. The Classic failures built there (`getClassicStockTextLayout.ts:78` and `:198`) never have this reason, so they are unchanged. The docstring of `TextSlotIssue.message` (`stockTextLayout.types.ts`) gains one sentence: motion-curve refusals name the curve.

The rule is keyed on the slot's geometry kind and its explicit field, never on wording (the same principle as M4's capability reason code). `scale-arrive` is the kind every motion-curve diagnostic uses. Requiring an explicit `unsupportedGeometryField` keeps the message from naming the default `motion.entranceStyle` for a slot that never said which curve it checks (M7-D5).

**Exact shape for Coordinate Quality Triage** under Figtree Studio with the authored travel easing `[0.25, 0, 0.75, 2]`. The report has one issue per row token (`rows.0.token` to `rows.3.token` for the four default rows; the report already keeps one issue per slot across frames, as the sibling presets' reports show), each of this shape; the row index is the only difference:

| Report field | Value |
| --- | --- |
| `item` | `coordinate-quality-triage` |
| `slotId` | `rows.1.token` |
| `field` | `input.rows.1.id` (the input field, unchanged: a fit error names its input field) |
| `fieldPath` | `["input", "rows", 1, "id"]` |
| `tokenPath` | `text.graphic.data` (unchanged) |
| `fontId` / `instanceId` | `figtreeStudio` / `400` |
| `reason` | `unsupported-geometry` |
| `message` | `Motion curve motion.travel.easing can leave the 0 to 1 range, so this moving text cannot be checked. Use a curve that stays between 0 and 1.` |

- **CLI** (`TextFitPreflightError`): `coordinate-quality-triage: input.rows.1.id (rows.1.token, text.graphic.data): Motion curve motion.travel.easing can leave the 0 to 1 range, so this moving text cannot be checked. Use a curve that stays between 0 and 1.`
- **Drawing error** (`buildOwnBoundsIssuesMessage`): drawing throws at the first text that fails (`Text.tsx:145-150` throws one slot's issues at a time), and every row token now fails, so the frame-90 drawing names the first row token, `rows.0.token`: `stock-graphic/rows.0.token: unsupported-geometry (field rows.0.id): Motion curve motion.travel.easing can leave the 0 to 1 range, so this moving text cannot be checked. Use a curve that stays between 0 and 1.` Today the drawing names `rows.1.token` only because that is the one token whose box leaves the canvas at frame 90.
- **A named easing profile** (`motion.easingProfile: "snappy"` with an overshooting `motion.easingProfiles.snappy`) gives the same shape with `motion.easingProfiles.snappy` in place of `motion.travel.easing`.
- **The editor** picks guidance by reason. `formatFitCopyFromIssue` already explains `unsupported-geometry` as "an overshooting motion curve whose spacing cannot be checked safely" (`src/videoThemeEditor/FontFitStatus/formatFitCopyFromIssue.ts:82-88`), and the diagnostic list shows `message`, which now names the curve.

**Other presets whose message changes.** Every slot that already passes an explicit motion field gains the message, with no change to its verdict, reason, slot or field: Feedback Refinement, Portable Work Transfer, Prose Measurement Ledger, Utterance To Model Draft and Tradeoff Pivot (its collector report; its own drawing throw at `TradeoffLeafLabel.tsx:91-93` already names the field and is not touched). Disclosure Aperture keeps today's message because it passes no field (see "Follow-ups"). The existing drawing-error assertions match a prefix (for example `/artifacts\.0\.copy\.label: unsupported-geometry \(field artifacts\.0\.label\)/u`), and the appended `: <message>` keeps them green.

### 3. Fictional Conflict Globe validates coordinates before projecting them (AVA-788)

The latitude and longitude bounds stay as declared (`[-60, 70]` and `[-180, 180]`). What changes is that the endpoint visibility rule, the only rule that projects coordinates, runs only on input with no prior issue:

- The existing `superRefine` keeps the incident identity rule and the shortest sweep rule unchanged, so they still report alongside field issues as today.
- The endpoint visibility rule moves, unchanged, into a second `superRefine` with Zod's `when` parameter: `{ when: (payload) => payload.issues.length === 0 }`. Zod 4.4.3 documents `when` on `superRefine` ("the refinement runs only when this returns true"), and a check on this revision confirmed it skips the refinement after a continuable `too_big` issue.
- `SEMANTIC_RULES` and their descriptions do not change, so the serialized contract tests stay as they are.

Result for `incidents.0.latitude` multiplied by 1000 (24000), under every theme: `safeParse` returns one issue at `["incidents", 0, "latitude"]` with Zod's message `Too big: expected number to be <=70`. The report gives `slotId: "incidents.0.latitude"`, `field: "input.incidents.0.latitude"`, `reason: "invalid-input"`, and drawing throws the ordinary schema error `fictional-conflict-globe: incidents.0.latitude: Too big: expected number to be <=70`, the shape an out-of-range longitude already has.

The accepted set does not change: an input is valid only if every rule passes, and when no other issue exists the visibility rule runs exactly as before. The one visible difference is in invalid input: when another issue exists, the visibility issue is no longer listed with it, and appears once the other issues are fixed (M7-D7). This holds for any other issue, including one in an unrelated field such as a caption that is too long. A narrower `when` that waits only for issues under `incidents` and `longitudeSweep` would list the visibility issue beside unrelated ones. It was rejected because it states, in a second place, which fields the projection reads, and the gain is one issue shown a step earlier.

The gate's catch-all in `_getReport` stays. Removing it is M12's job, with the gate.

## Files that change

| File | Change |
| --- | --- |
| `src/stock/textFit/getStrokeInsetFromPaint/getStrokeInsetFromPaint.ts` (new) | The stroke inset rule |
| `src/stock/textFit/getStrokeInsetFromPaint/getStrokeInsetFromPaint.test.ts` (new) | Its unit test |
| `src/stock/graphics-data/SourceMerge/SourceChip.tsx` | Uses the rule for the chip stroke |
| `src/stock/graphics-networks/RadialNetwork/RadialHub/HubLabels.tsx` | Uses the rule for the hub stroke, colour `accent` |
| `src/stock/graphics-common/Pill.tsx` | `color` reaches `getPillTextSlot` and `_withRoundedPillBounds` through the spread props |
| `src/stock/graphics-common/getSharedGraphicTextSlots.ts` | `getPillTextSlot` takes `color` and uses the rule |
| `src/stock/graphics-interface/StatusCycle/StatusBadge.tsx` | Passes `color`; uses the rule for its container |
| `src/stock/graphics-interface/DotMatrix/CohortBadge.tsx` | Passes `color`; uses the rule for its container |
| `src/stock/presets/NodeTraversal/TraversalRouteSummary/RouteSummaryCard.tsx` | Uses the rule for the card stroke, colour `accent`, inside a new `useRouteCardFit` hook |
| `src/stock/contracts/stockTextLayout/buildMotionCurveMessageFromSlot/buildMotionCurveMessageFromSlot.ts` (new) | The motion-curve message |
| `src/stock/contracts/stockTextLayout/buildMotionCurveMessageFromSlot/buildMotionCurveMessageFromSlot.test.ts` (new) | Its unit test |
| `src/stock/contracts/stockTextLayout/getTextSlotIssue.ts` | Adds the message for motion-curve refusals |
| `src/stock/contracts/stockTextLayout/stockTextLayout.types.ts` | Docstring of `TextSlotIssue.message` |
| `src/stock/presets/CoordinateQualityTriage/TriageRowToken.tsx` | Certifies the travel curve in the token's fit hint |
| `src/stock/presets/FictionalConflictGlobe/FictionalConflictGlobe.schema.ts` | Endpoint visibility in its own `superRefine` with `when` |
| `src/stock/__tests__/stockFitDiagnostics.fixtures.ts` (new) | Shared witness helpers for the three integration tests below |
| `src/stock/__tests__/transparentStrokeInset.integration.test.ts` (new) | AVA-786 reproductions at the chip, hub, both badges and the route card |
| `src/stock/__tests__/motionCurveDiagnostics.integration.test.ts` (new) | AVA-787 reproductions, plus the message in Portable Work Transfer and its absence in Disclosure Aperture |
| `src/stock/__tests__/globeCoordinateValidation.integration.test.ts` (new) | AVA-788 reproductions and schema cases |
| `src/stock/__tests__/singleLineGeometrySource.integration.test.ts` | The message through `getStockTextLayoutFromSlot` on both layout paths |
| `src/stock/__tests__/sharedHeaderText.fixtures.ts` | `createSharedPillSlot` passes a colour |
| `src/stock/__tests__/sharedHeaderText.geometry.integration.test.ts` | `getPillTextSlot` and measured `Pill` inset cases; its direct calls pass a colour |
| `docs/video-theme.md`, `docs/stock-motion-library.md`, `docs/shared-scene-library.md` | See "Docs to update" |

The tests are split by behaviour into three integration files because one file would pass the 400-line `max-lines` lint limit and mix three claims. The globe schema cases go in `globeCoordinateValidation.integration.test.ts`, not `FictionalConflictGlobe.test.ts`: that file is already 351 lines, and a second test file beside the preset would break the one-test-file-per-directory rule (`docs/rules/testing.md`).

Not touched: `scripts/textFit/comparePaintMeasured.mts` (its catch-all stays until M12), `evaluateStockRequestTextFit.ts` and `getTextFitInsideOwnBounds.ts` (the message reaches both through `TextSlotIssue.message`), `FictionalConflictGlobe.test.ts`, the containers that inset unconditionally (M7-D11), every M8 preset, and every Disclosure Aperture file.

## Reproductions

Each reproduction is recorded twice: as the red/green integration test below, and as a run of the reproduction script on the start revision and the final head, with both outputs kept in the walkthrough. The inputs are exact.

| Issue | Request | Theme and patches | Frame | Before (`ffac7e9ca`) | After |
| --- | --- | --- | --- | --- | --- |
| AVA-786 | `source-merge`, default input with `sources: [{name: "A", kind: "A", color: "$color.accentAlt"}, {name: "B", kind: "WWW", color: "$color.positive"}]` | `figtree-studio`; `components.SourceMerge.defaultProps: {chipStrokeWidth: 16, chipStrokeAlpha: 1}`; `other.video.semantic.color.accent: "#ff550000"`; `other.video.semantic.text.graphic.pill: {family: "figtreeStudio", size: 13, lineHeight: 1.5}` (the patches recorded in the bulk conversion's `source-probe.jsonl`) | 170 | Refused: `sources.1.kind`, field `input.sources.1.kind`, `word-overflow` (twice). Drawing throws `stock-graphic/sources.1.kind: word-overflow` | Admitted: report `ok`, frame-170 report `ok`, drawing succeeds |
| AVA-786, control | same, accent `#ff5500` | same | 170 | Refused, `word-overflow` | Refused, `word-overflow` (unchanged) |
| AVA-786, partial | same, accent `#ff550080` | same | 170 | Refused, `word-overflow` | Refused, `word-overflow` (full inset) |
| AVA-786, opacity 0 | same, accent `#ff5500`, `chipStrokeAlpha: 0` | same | 170 | Admitted | Admitted (unchanged) |
| AVA-786, Classic | same, accent `#ff5500` or `#ff550000`, no pill patch | `classic` | 170 | Admitted | Admitted (unchanged) |
| AVA-786, other sites | `radial-network` with `components.RadialNetwork.defaultProps.hubStrokeWidth: 26`; a `Pill` of width 52 with text `WWWW`; `status-cycle` with pill size 18.4; `dot-matrix` with pill size 17.2; `node-traversal` with long node labels and `Card` `textBaseline` 8.84. Each with an opaque, a half-transparent (`80`) and a fully transparent (`00`) stroke colour | `figtree-studio` | per witness | All three colours refused (`hub.label`, `tag.label`, `displayCopy.exampleState`, `displayCopy.fictionalData`, `header.route`) | Opaque and half-transparent still refused; fully transparent admitted. Each witness is the smallest setting found that refuses with an opaque stroke and admits with stroke opacity 0 |
| AVA-787 | `coordinate-quality-triage`, default input | `figtree-studio` and `inter-studio`; `other.video.semantic.motion: {easingProfile: "authored", travel: {easing: [0.25, 0, 0.75, 2]}}` | 90 | Refused: `rows.1.token`, field `input.rows.1.id`, `invalid-input`, message `invalid-input (figtreeStudio/400)`; the frame report's own field is `availableBounds`. Drawing throws `stock-graphic/rows.1.token: invalid-input (field rows.1.id)` | Refused: `rows.0.token` to `rows.3.token`, each `unsupported-geometry` with the message and CLI line in design section 2; no `invalid-input`. Drawing throws at `rows.0.token`, as in design section 2 |
| AVA-787, profile | same | `figtree-studio`; `motion: {easingProfile: "snappy", easingProfiles: {snappy: [0.25, 0, 0.75, 2]}}` | 90 | Refused, `invalid-input` | Refused, `unsupported-geometry`, message names `motion.easingProfiles.snappy` |
| AVA-787, mild | same | `figtree-studio`; travel easing `[0.3, 0, 0.7, 1.1]` | 90 | Admitted | Refused, `unsupported-geometry` naming `motion.travel.easing` (M7-D4) |
| AVA-787, Classic | same | `classic`; travel easing `[0.25, 0, 0.75, 2]` | 90 | Admitted, drawn | Admitted, drawn (unchanged) |
| AVA-788 | `fictional-conflict-globe`, default input with `incidents.0.latitude` = 24000 | `classic`, `figtree-studio`, `inter-studio`; no patches | 90 | `safeParse`, the report and drawing all throw `Latitude must be finite and within ninety degrees of the equator.` | One issue: `incidents.0.latitude`, field `input.incidents.0.latitude`, `invalid-input`, `Too big: expected number to be <=70`. Drawing throws `fictional-conflict-globe: incidents.0.latitude: Too big: expected number to be <=70` |
| AVA-788, edge | same with latitude 95 and -91 | same | 90 | Throws | One issue at `incidents.0.latitude` (`<=70` and `>=-60` respectively) |

## Classic parity

- **AVA-786.** Classic shipped colours all have alpha above 0, so every inset stays where it is. Classic's own pill font admits the reproduction with either colour today (Classic admits by its reference budget), and still does.
- **AVA-787.** The Classic path never reads `unsupportedGeometry`; the Classic reproduction stays admitted and drawn.
- **AVA-788.** The accepted set is unchanged under every theme; only a throw becomes an issue.
- **Proof.** The conversion gate compares, for every preset, the Classic verdict and the markup hash of all 180 frames of every shipped input against the recorded baselines (`classicVerdict`, `classicMarkup`). Shared stock fit code changes (`Pill`, `getPillTextSlot`, `getTextSlotIssue`), so the gate runs on all 170 presets. Stage scenes are not touched, so the theme parity tool is not needed.

## Test strategy (red/green)

Tests run under `node:test` (`node --import tsx --import ./scripts/yaml/registerYaml.ts --test <file>`), one file at a time while iterating, on the repository's Node 24. Each red test is written and run before its fix, and its failure is recorded.

### 1. Unit: `getStrokeInsetFromPaint.test.ts` (new, red before the module exists)

A table: `#ff5500` with opacity 1 gives the inset; `#ff550000` gives 0; `#ff550080` gives the full inset; `#ff5500` with opacity 0 gives 0; `#ff550000` with opacity 0.5 gives 0; an unreadable colour (`currentColor`) gives the inset.

### 2. Unit: `buildMotionCurveMessageFromSlot.test.ts` (new)

A `scale-arrive` slot with `unsupportedGeometryField: "motion.travel.easing"` gives the exact message; with `motion.easingProfiles.snappy` it names that path; a `scale-arrive` slot without a field gives `undefined`; a `rough-pill` slot with a field gives `undefined`.

### 3. Integration: three behaviour-named files in `src/stock/__tests__/` (new)

They hold the reproductions table as tests, through `getStockRequestTextFitReport`, `getRenderedTextFitReport` with `frames: [frame]`, and drawing with `drawStock` from `src/stock/textFit/__tests__/ownBoxStockTextFitTestHelpers.tsx`. They follow `paintMeasuredEnclosures.integration.test.ts`, which already builds patched snapshots with `VideoThemeSnapshots.fromLibrary`. Shared witness helpers live in `stockFitDiagnostics.fixtures.ts`.

- **`transparentStrokeInset.integration.test.ts`, AVA-786** (red: every transparent case is refused today). Source Merge: transparent accent admitted in the report, at frame 170, and when drawn; opaque accent still refused at `sources.1.kind` with field `input.sources.1.kind` and `word-overflow`, and drawing throws `/sources\.1\.kind: word-overflow/`; partial alpha refused the same way; opacity 0 admitted; Classic admitted with either colour. The same opaque, partial and transparent triple runs at four more sites with the witnesses in "Reproductions": the radial hub, the `status-cycle` badge, the `dot-matrix` badge and the route summary card. Without these a regression at those sites would surface only if a shipped colour ever had alpha 0.
- **`motionCurveDiagnostics.integration.test.ts`, AVA-787** (red: today's reason is `invalid-input`). Under `figtree-studio` and `inter-studio`: no issue has reason `invalid-input`; the issue at `rows.1.token` has field `input.rows.1.id`, `tokenPath` `text.graphic.data`, reason `unsupported-geometry` and the exact message; the frame-90 drawing throws a message matching `/rows\.0\.token: unsupported-geometry \(field rows\.0\.id\): Motion curve motion\.travel\.easing can leave the 0 to 1 range/`. The snappy profile case names `motion.easingProfiles.snappy`. The mild case is refused with the same reason. Under `classic` the overshoot is admitted and drawn. Two neighbours pin the shared message: Portable Work Transfer's refusals now name the travel curve, and Disclosure Aperture, which passes no field, keeps its generic message.
- **`globeCoordinateValidation.integration.test.ts`, AVA-788** (red: the report and `safeParse` throw today). Under `classic`, `figtree-studio` and `inter-studio`, the report for latitude 24000 does not throw and returns exactly one issue: `incidents.0.latitude`, field `input.incidents.0.latitude`, `invalid-input`, `Too big: expected number to be <=70`. `safeParse` with latitude 24000, 95 and -91 fails without throwing, with an issue at `["incidents", 0, "latitude"]`. Two tests pin M7-D7: the visibility issue waits until a coordinate issue is fixed and then appears at `["incidents"]`, and the identity issue still reports beside a latitude issue.

### 4. Integration: `singleLineGeometrySource.integration.test.ts`

Two tests drive `getStockTextLayoutFromSlot` directly, on both the single-line and the wrapped path: a `scale-arrive` slot with `unsupportedGeometryField: "motion.travel.easing"` gets the exact message, and one without a field gets none. This covers `getTextSlotIssue` without adding a second test file to `src/stock/contracts/stockTextLayout/`.

### 5. Integration: `sharedHeaderText.geometry.integration.test.ts`

`getPillTextSlot` with `color: "#ff550000"` gives `availableBounds` equal to the whole pill rectangle and `width` equal to the pill width; with an opaque colour both are inset by 0.5 on each side, as today. This is the shared slot every `Pill`, `StatusBadge` and `CohortBadge` starts from. A measured `Pill` of width 52 with text `WWWW` under `figtree-studio` covers `_withRoundedPillBounds`: refused with an opaque or half-transparent colour, admitted with a fully transparent one.

### 6. Tests that must stay green unchanged

`DisclosureAperture.test.ts`, `FeedbackRefinement.test.ts`, `portableWorkTransferOwnBox.integration.test.ts`, `ProseMeasurementLedger.paintAdmission.test.ts`, `UtteranceToModelDraft.paintAdmission.test.ts`, the Tradeoff Pivot tests, `geospatialTriageSlots.integration.test.ts`, the Coordinate Quality Triage tests, `FictionalConflictGlobe.test.ts`, `paintMeasuredEnclosures.integration.test.ts`, `paintMeasuredSourceDiagnostics.integration.test.ts`, `sharedHeaderText.rendering.integration.test.ts`, `ownBoxStockTextFit.integration.test.tsx`, `ownBoxDrawingDiagnostics.integration.test.tsx`, `filmTextFit.integration.test.ts` and `studioFontAdmission.integration.test.ts`. If a motion-curve test compares a whole report message, it is updated to the new message and the walkthrough lists it.

## Gate plan

Shared stock fit code changes, so the gate runs on all 170 presets on the final head, against a scratch copy of the recorded baselines. The baselines are never edited. The source is the durable copy in the bulk conversion evidence, `font-paint-measured-bulk/paint-measured/task-17-evidence/baselines/`, and the scratch copy is checksummed before and after each run. M8's re-recorded Classic baselines for its three corrected presets are not used here: this branch does not contain M8's change.

1. **Start revision, three presets.** Already run while writing this spec: `source-merge`, `coordinate-quality-triage` and `fictional-conflict-globe` at `ffac7e9ca`, all at `"failures":0` (details in "Checks run while writing this spec").
2. **During implementation, touched presets.** After each issue's fix, run the presets it touches as a quick signal: AVA-786 `source-merge`, `radial-network`, `status-cycle`, `dot-matrix`, `node-traversal` and every preset whose renderer imports `Pill` (`bar-race`, `line-trace`, `metric-counter`, `network-graph`, `code-focus`, `scan-lines`); AVA-787 `coordinate-quality-triage` plus the motion-curve presets whose message changes (`feedback-refinement`, `portable-work-transfer`, `prose-measurement-ledger`, `utterance-to-model-draft`, `tradeoff-pivot`); AVA-788 `fictional-conflict-globe`.
3. **Final head, all 170.** About 40 minutes, alone on the machine. `$SCRATCH` is an empty folder outside the repository, and `<durable baselines>` is the folder named above (170 `*.baseline.json` files; copy only those, not the `*.compare.json` files beside them):

```sh
cp <durable baselines>/*.baseline.json "$SCRATCH"/
cd apps/ava-video-producer
PRESETS="$(ls "$SCRATCH"/*.baseline.json | xargs -n1 basename | sed 's/\.baseline\.json$//' | paste -sd, -)" \
  RECORD_DIR="$SCRATCH" \
  node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts
```

**Expected:** every preset at `"failures":0`. Per issue:

- AVA-786: no shipped colour has alpha 0, so no verdict, markup or position changes. Any change is a defect.
- AVA-787: no shipped theme overshoots, so nothing changes. Messages are not compared by the gate.
- AVA-788: the three `incidents.0.latitude=x1000` rows were recorded as invalid through the catch-all and are now invalid through the schema. Two invalid rows are not compared (`_checkVerdict`), and `drawsFailingInput` skips invalid rows, so they pass. The catch-all no longer fires for them.

`curatedLoosened` and `stressChanged` are informational and do not count as failures. At the start revision `coordinate-quality-triage` already lists two `stressChanged` rows (see "Checks run while writing this spec"); they must be the same two on the final head. Any other row in either list is explained in the walkthrough.

## Verification

| Check | How | Expected |
| --- | --- | --- |
| New and changed tests | the files in "Test strategy", one at a time | pass, each red test recorded red first |
| Full producer suite | `pnpm test` in `apps/ava-video-producer` on Node 24, alone on the machine (the licence guard passes in this worktree) | pass |
| Types | `pnpm type-check:video-producer` from the repository root | exit 0 |
| Lint | `pnpm lint` from the repository root | no findings in changed files |
| Reproductions | the reproduction script on the final head | every "After" cell in "Reproductions" holds; output kept beside the start-revision output |
| Conversion gate | "Gate plan" step 3 | all 170 presets at `"failures":0` |
| Line change | `git diff --shortstat ffac7e9ca..HEAD`, overall and split into code, tests and docs | reported beside the size estimate |

### Acceptance mapping

| Roadmap criterion | Shown by |
| --- | --- |
| Each issue's recorded reproduction gives the corrected result under the themes it names | "Reproductions"; integration tests in section 3; the script's before and after outputs |
| Classic accepts and draws what it did before | the gate's `classicVerdict` and `classicMarkup` over all 170 presets; the Classic rows of the reproductions |
| Conversion gate at zero failures for the touched presets | all 170, since shared stock fit code changes |
| A fit error names its input field | AVA-787 keeps `input.rows.N.id`; AVA-788 reports `input.incidents.0.latitude` |

## Docs to update

- `docs/video-theme.md`, "Compatibility behavior and supported-combination limits": two bullets. **Stroke insets:** where an outline has its own stroke opacity setting (pills, the status and cohort badges, the source chip, the radial hub and the route summary card), it takes room from its label's box only if it paints something. A stroke whose opacity or colour alpha is 0 takes none, and any visible stroke, however faint, takes its full width. Other outlines always take their width. **Motion curves:** text whose box moves along a curve that can leave 0 to 1 reports `unsupported-geometry` under a curated theme, and the message names the curve (`motion.travel.easing` or `motion.easingProfiles.<name>`). Classic is unchanged.
- `docs/stock-motion-library.md`, the list after the paint-measured paragraph (about line 530): the same two facts in one line each.
- `docs/shared-scene-library.md`, beside the "Rough outlines" bullet (about line 294): the same two facts, in that section's style.
- No inventory documents the Fictional Conflict Globe schema's refinement order, so AVA-788 needs no doc change.

## Decisions

| ID | Decision | Reason | Rejected |
| --- | --- | --- | --- |
| M7-D1 | Inset fully when the stroke's opacity and colour alpha are both above 0, none when either is 0; partial alpha insets fully (roadmap default kept) | The opacity rule already treats partial opacity as visible; the check certifies geometry, not contrast; a threshold would be arbitrary | Scaling the inset by alpha; a visibility threshold |
| M7-D2 | Read colour alpha with `@mantine/core`'s `toRgba`; an unreadable colour counts as opaque | An existing stock dependency that reads every CSS colour form; opaque keeps today's inset | A local `#rrggbbaa` parser |
| M7-D3 | Apply the rule at all seven own-box stroke insets through one helper; `getPillTextSlot` takes a required `color` | The issue is about the rule, not one preset; one description of the rule; a required option prevents a silent default | Source Merge only, leaving six sites with the same defect |
| M7-D4 | Coordinate Quality Triage certifies its whole travel curve, as the sibling presets do, so a mild on-canvas overshoot is newly refused under curated themes | Sampled preflight cannot see an overshoot between samples; matches Disclosure Aperture, Feedback Refinement and Portable Work Transfer | Re-labelling only the canvas-clip refusal (keeps sampling gaps and a second description of the canvas); bounding the token's path by the curve's extremes (new machinery) |
| M7-D5 | Name the curve in `TextSlotIssue.message`, built in `getTextSlotIssue` for `scale-arrive` slots with an explicit field; `tokenPath` stays the text role | One change names the curve in the report, the CLI and the drawing error, for every motion-curve diagnostic; keyed on kind and field, not wording | Setting `tokenPath` to the easing (Tradeoff Pivot's way): needs a `TextFitHint` change and still leaves the drawing error silent; preset-only messages |
| M7-D6 | Reason code `unsupported-geometry` for the overshoot (roadmap default kept) | The code the editor and every sibling already use for an uncertified curve | `word-overflow`, which claims a measured width overflow that never happened |
| M7-D7 | Endpoint visibility runs in its own `superRefine` with `when: (payload) => payload.issues.length === 0`; identity and sweep rules keep running alongside field issues | The documented Zod mechanism; the bounds stay stated once in the schema | Guarding inside the rule by `abs(latitude) <= 90` (a second description of the projection's domain); `when` on the whole refinement (also hides identity and sweep issues) |
| M7-D8 | Keep the gate's catch-all | Roadmap: it goes with the gate in M12 | Removing it here |
| M7-D9 | Run the gate on all 170 presets | `Pill`, `getPillTextSlot` and `getTextSlotIssue` are shared stock fit code | Touched presets only |
| M7-D10 | Edit no M8 preset or preset geometry; M8 must not edit this milestone's shared files (`Pill.tsx`, `getSharedGraphicTextSlots.ts`, `getTextSlotIssue.ts`) without telling the coordinator | M7 and M8 run in parallel from the same revision | None |
| M7-D11 | The rule covers the seven sites whose inset already depends on stroke opacity; containers that inset unconditionally are unchanged and listed as a follow-up | The issue asks that colour alpha 0 behave like opacity 0, and those containers have no opacity rule; their over-inset can only refuse, never admit overlapping text; the change would touch about fifteen more files, two in M8 presets | Every own-box stroke inset in stock code |

## Follow-ups (not in this milestone)

- **Disclosure Aperture names no curve.** `useCuratedFieldFit` (`src/stock/presets/DisclosureAperture/DisclosureFieldText.tsx:51-70`) passes only `crossing?.unsupportedGeometry`, so its issue field falls back to `motion.entranceStyle` although it checks travel, and it does not get the new message. Passing `unsupportedGeometryField: crossing?.unsupportedGeometryField` would fix both. Filed for triage by the run coordinator.
- **Outlines with no opacity setting (M7-D11).** About fifteen containers inset by their stroke unconditionally, so a theme line colour with alpha 0 still takes room from their labels. Bringing them under `getStrokeInsetFromPaint` is a mechanical follow-up once M8 has landed, since two of them are in M8 presets.
- **Duplicate own-box issues.** A single-line slot that overflows its box reports `word-overflow` twice, once from the width constraint and once from `availableBounds` (seen in the AVA-786 reproduction). It is not in scope and changes no verdict.
- **Other refinements that may throw.** The gate's mutations found only this preset's projection throwing inside a refinement. Other presets' refinements are not audited here.
- **Editor fixes for motion-curve refusals.** `buildCandidateFixesForReason` proposes Studio font switches for every `unsupported-geometry` issue, which cannot fix an easing. Proposals are re-evaluated before they are offered as verified, so this is noise, not a wrong fix.

## Out of scope

- Preset geometry, including every M8 preset.
- The gate's catch-all and the gate script (M12).
- Any change to which shipped input a shipped theme accepts.
- Stage scenes and storyboards.

## Risks and known unknowns

- **The stricter curated rule for mild overshoot (M7-D4).** This is the one behaviour change beyond the issues' own reproductions. It follows the roadmap default and three sibling presets, and Pablo approved it on 2026-12-14.
- **`toRgba` edge cases.** It reads named colours other than `transparent` as opaque black. No stock stroke colour is a named colour, and opaque keeps today's inset, so the failure mode is the old behaviour.
- **Message tests.** A test that compares a whole motion-curve report message would need the new text. None was found by searching for `unsupported-geometry (` in tests.
- **"After" cells come from reading.** Every "Before" cell was run; every "After" cell is derived from the code paths cited above, with the two library behaviours it rests on (`toRgba` alpha and Zod's `when`) checked directly. The red/green integration tests are their proof.
- **Witnesses are tuned to today's metrics.** Each site's witness (for example `hubStrokeWidth: 26`, where 25 admits) sits at the edge of a fit. A later change to a curated font's metrics could move that edge, and the test would then fail on its opaque control rather than on the rule. The test names say which setting is the witness, so that failure points at the witness, not the rule.

## Size estimate

The code figures are from reading. The test figures follow the planning dry run, which wrote every planned test against a scratch copy of the start revision.

| Area | Estimate |
| --- | --- |
| `getStrokeInsetFromPaint.ts` (new) | +15 |
| Seven inset sites, `getPillTextSlot`, the `color` plumbing and `useRouteCardFit` | +50 |
| `buildMotionCurveMessageFromSlot.ts` (new), `getTextSlotIssue.ts`, types docstring | +30 |
| `TriageRowToken.tsx` | +20 |
| `FictionalConflictGlobe.schema.ts` | +10 |
| **Code net** | **about +125** |
| Unit tests (two new modules) | +120 |
| Three integration tests and their fixtures (new) | +700 |
| `singleLineGeometrySource` and `sharedHeaderText` tests and fixture | +130 |
| **Tests net** | **about +950** |
| Docs (three inventories) | about +20 |

## Checks run while writing this spec

Read-only on the tree; nothing in the repository was edited except this file.

- Ran a reproduction script (kept outside the repository with the run's M7 evidence, `m7-probe.mts`, output `m7-probe-before-ffac7e9ca.json`) at `ffac7e9ca` on Node 24.18. Every "Before" cell in "Reproductions" is its output. The first attempt did not reproduce AVA-786 because it patched the wrong colour role and omitted the pill family; the exact patches came from the bulk conversion's `source-probe.jsonl`, whose recorded reports match the before run.
- Confirmed that the sibling presets' messages do not name the curve today, and that Disclosure Aperture's issue field is `motion.entranceStyle`.
- Confirmed `toRgba` results for `#ff550000`, `#ff550080`, `#ff5500`, `#f50`, `transparent` and `rgba(1,2,3,0)`.
- Confirmed Zod 4.4.3 skips a `superRefine` whose `when` returns false after a continuable `too_big` issue, and still reports the field issue.
- Read the declared-slot `getSourceMergeSourceLayout.ts` at `6c181d8ca^` and confirmed `origin/develop` has neither it nor a measuring `Pill`.
- Confirmed no shipped theme colour has alpha 0 and no shipped theme's travel easing leaves `[0, 1]`.
- Ran the conversion gate for `source-merge`, `coordinate-quality-triage` and `fictional-conflict-globe` at `ffac7e9ca` against a scratch copy of the recorded baselines: all three at `"failures":0` (285, 354 and 243 rows). `coordinate-quality-triage` already lists two informational `stressChanged` rows, `figtree-studio+wide-tracking|__default` and `inter-studio+wide-tracking|__default`, whose baseline refused `ticks.north` and `ticks.south` with `word-overflow` and which now pass. They predate M7 and are not failures.
