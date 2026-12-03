# Render-driven text-fit sweep results

The earlier sweep compared render-driven reports against declared-slot reports across stock presets and themes. Those measurements predate the current obstacle scope, so they do not establish current difference counts.

The reported `orbital-system` difference was a false positive caused by obstacles ignoring SVG transforms. Shape obstacles are opt-in through `TextFitObstacles` and are used only by `community-coordination-table` and `aid-cargo-mode-handoff`.

Slot lookup hooks (`useStockWrappedTextSlot`, `useStockRawTextSlot`) report slots to the collector and skip obstacle clearance where the producer already cleared them. Per-slot helper presets use `getFitFromSlot`. Declared-slot producers remain as the oracle. The parse gate always runs.
