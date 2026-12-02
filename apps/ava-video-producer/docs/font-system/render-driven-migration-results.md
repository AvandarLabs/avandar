# Render-driven text-fit sweep results

Measured on the spike branch with `scripts/textFit/compareRenderDriven.mts`: for every stock preset, its default input and every fixture, under `classic`, `figtree-studio` and `inter-studio`, the render-driven report is compared with the declared-slot report recorded before comparison. Markup is hashed at 19 frames.

| Measure | Result |
| --- | --- |
| Presets | 170 |
| Fixture and theme cases | 2,784 |
| Verdict differences | 8, in 2 presets |
| Markup differences | 0 |
| Cases where drawing now throws | 0 |
| Cases with a different failing slot set (same verdict) | 405, across 80 presets |

## The two presets with verdict differences

- `orbital-system` (6 cases, figtree-studio and inter-studio): the preflight fails, the declared slots pass. Bodies pass over each other's labels at some frames. This is a new finding, not yet confirmed visually.
- `community-coordination-table` `changed` fixture (2 cases): the declared slots fail, default frame sampling passes. A two-marker overlap at frame 68 is missed unless sampling is every 2nd frame or denser.

## Slot-set differences

Mostly a failure at parse time or in a leaf that throws at drawing: the preflight then records one `render` issue for the frame instead of every failing slot. The verdict is unchanged.

## How it works for most presets

Slot lookup hooks (`useStockWrappedTextSlot`, `useStockRawTextSlot`) report each slot to the collector, and those slots skip obstacle clearance because the producer already cleared them. Per-slot helper presets use `getFitFromSlot`. Geometry-inlined presets (the first five worked examples) carry their own hints and obstacles. Declared-slot producers remain as the oracle; none was deleted.
