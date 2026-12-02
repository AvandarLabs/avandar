# Render-driven text-fit migration runbook

Worker instructions for converting one batch of stock presets from a declared-slot text-fit model to the render-driven one. Read this whole file, then the batch list in `render-driven-migration-batches.md`.

## Goal

A preset draws its text with `fit` hints on the text primitives, and no preset-wide slot producer feeds drawing. Preflight is `getRenderedTextFitReport` (`src/stock/textFit/`). The converted preset must give the same verdicts, the same failing slot sets and byte-identical markup as before.

## What exists

- `src/stock/textFit/`: collector, `TextFitHint`, `getFitFromSlot`, `TextFitObstacle`, `TextFitTranslate`, `TextFitSlot`, `measureSlotForPaint`, `getRenderedTextFitReport`.
- Primitives that take `fit`: `Text`, `FitText`, `LabelSlots` (`fits`), `Pill`, `Eyebrow`, `Caption`, `CircleNode`, `StockLabel`. `StockRect` and `SketchedShape` report their stroked boxes as obstacles automatically.
- Worked examples, all on this branch: `MetricCounter`, `NetworkGraph`, `DecisionFork`, `CommunityCoordinationTable`, `AidCargoModeHandoff` (geometry inlined, producer unused by drawing) and `EventBus`, `DataPipeline`, `PacketStream`, `SchemaMapping`, `SourceMerge`, `NodeTraversal`, `RadialNetwork`, `OrbitalSystem`, `BarRace`, `LineTrace` (adapter swap). Read the git log for `feat(ava-video-producer)` commits.

## Tool

`scripts/textFit/compareRenderDriven.mts`, run from `apps/ava-video-producer`:

```
PRESETS=<ids> MODE=golden node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/compareRenderDriven.mts
PRESETS=<ids> node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/compareRenderDriven.mts
```

Run the golden mode once, on the base commit, before you change any preset. Never re-run golden after editing. The second command compares against it. A clean preset prints `verdictDiffs`, `slotSetDiffs`, `markupDiffs` and `threw` all 0. Set `FRAMES` to a comma list for denser sampling.

## Status

The full 170-preset sweep on the spike branch gives the same verdicts as the declared slots on all but two presets, with byte-identical markup and no new drawing throws (see `render-driven-migration-results.md`). Presets that use a `StockTextSlotsContext` Provider with the lookup hooks need no per-preset edit. Producers stay as the oracle. Do not set `isRenderDriven` while a producer still runs. The steps below describe the full conversion, which is now optional per preset.

## Steps for each preset

1. Golden (once per batch, before edits).
2. Find how the renderer gets its slots. Three patterns:
   - Per-slot layout helper: the renderer calls a helper and passes `slotContext={slot}`. Replace with `fit={getFitFromSlot(slot)}` and add `isRenderDriven: true` to the preset's `createStockTextLayoutContract({...})` call.
   - Slots fetched by id from a producer list (`useChartTextSlots`, `getChartSlot`, `useTextSlots`): same swap at each consumer. Primitives that still take only `slotContext` need a `fit` prop added, as `Caption` has.
   - Provider plus context lookups (`StockTextSlotsContext.Provider`, `StockCheckedLabel`, `useStockWrappedTextSlot`, `useStockRawTextSlot`, per-preset `*CheckedLabel` copies): replace the lookup by a `fit` on `StockLabel`, `Text` or `FitText`, or on a raw painter with `measureSlotForPaint`. Remove the Provider.
3. Compare. Fix until clean.
4. Deletion pass (only after step 3 is clean): inline the geometry the producer computed as local `fit` bounds or containers (see `getCoordinationTextFit.ts`, `getDecisionTextFit.ts`, `getCargoTextFit.ts`). Delete the preset's slot producer files. Remove `getSlots` from its contract only if nothing else imports it. Compare again.
5. Commit per preset or per few presets, Conventional Commits, `feat(ava-video-producer): ...`.

## Rules

- `apps/ava-video-producer/CLAUDE.md` and the repo `CLAUDE.md` apply. No em dashes. Use oxfmt for formatting (`npx oxfmt <paths>`), not Prettier.
- Edit only the batch's presets, the graphics directory they render from (`src/stock/graphics-*`), and shared primitives only when a pattern needs a new optional prop. Do not change fonts, the measurement engine, loaders, stage scenes or the editor.
- Ordering rule: a primitive must report text after the shape that encloses it, or that shape counts as an obstacle for its own text. Use `TextFitSlot` to report after the enclosing shape.
- Without a collector, a hinted `Text` still checks and throws when drawing, as a slot did.
- Type check with `npx tsc --noEmit -p tsconfig.json` from `apps/ava-video-producer`. It must be clean.
- Run existing tests that name your presets with `node --import tsx --import ./scripts/yaml/registerYaml.ts --test <files>`. Find them with `grep -rl <preset-id> src --include='*.test.ts*'`. Run tests serially, one command at a time. Do not run the full suite.
- Do not push, open pull requests or merge. Commit on your worktree's branch only.
- A new verdict that fails where the declared slots passed is a result, not a bug to hide. If shape obstacles find a real overlap (like `orbital-system`), keep the failure and report it. Do not weaken the check.

## Report

Finish with one report: per preset, pattern found, whether the producer was deleted, and the compare line. List every failure with preset, fixture key, and one sentence on the cause. List existing tests that now fail and why. Do not fix failures that need a design call. Report them.
