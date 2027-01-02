/** Verifies what an app imports from the package itself. */
import { refreshTables, watchTables } from "@avandar/sync";
import { expect, it, vi } from "vitest";

it("tells a watcher of a table when its rows may have changed", () => {
  const onRefresh = vi.fn();
  const stopWatching = watchTables({ tables: ["notes"], onRefresh });

  refreshTables(1, ["notes"]);
  expect(onRefresh).toHaveBeenCalledTimes(1);

  stopWatching();
  refreshTables(2, ["notes"]);
  expect(onRefresh).toHaveBeenCalledTimes(1);
});
