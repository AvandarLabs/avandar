import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as PullEvents from "@sync/src/pullEvents/pullEvents.ts";

/** Loads the module with no event received yet, as a new page does. */
async function _loadPullEvents(): Promise<typeof PullEvents> {
  vi.resetModules();
  return import("@sync/src/pullEvents/pullEvents.ts");
}

describe("refreshTables", () => {
  let events: typeof PullEvents;
  const refreshNotes = vi.fn<() => void>();
  const refreshRecordsAndNotes = vi.fn<() => void>();
  const refreshEvents = vi.fn<() => void>();

  beforeEach(async () => {
    vi.clearAllMocks();
    events = await _loadPullEvents();
    events.watchTables({ tables: ["notes"], onRefresh: refreshNotes });
    events.watchTables({
      tables: ["records", "notes"],
      onRefresh: refreshRecordsAndNotes,
    });
    events.watchTables({ tables: ["events"], onRefresh: refreshEvents });
  });

  it("refreshes only the watchers of a changed table", () => {
    events.refreshTables(1, ["records"]);

    expect(refreshRecordsAndNotes).toHaveBeenCalledTimes(1);
    expect(refreshNotes).not.toHaveBeenCalled();
    expect(refreshEvents).not.toHaveBeenCalled();
  });

  it("refreshes a watcher once when several of its tables changed", () => {
    events.refreshTables(1, ["records", "notes"]);

    expect(refreshRecordsAndNotes).toHaveBeenCalledTimes(1);
  });

  it("refreshes every watcher when an event was missed", () => {
    events.refreshTables(1, ["notes"]);
    vi.clearAllMocks();

    events.refreshTables(3, ["notes"]);

    expect(refreshNotes).toHaveBeenCalledTimes(1);
    expect(refreshRecordsAndNotes).toHaveBeenCalledTimes(1);
    expect(refreshEvents).toHaveBeenCalledTimes(1);
  });

  it("refreshes every watcher when earlier events came before the first one", () => {
    events.refreshTables(7, ["notes"]);

    expect(refreshEvents).toHaveBeenCalledTimes(1);
  });

  it("returns to changed tables only after a missed event", () => {
    events.refreshTables(7, ["notes"]);
    vi.clearAllMocks();

    events.refreshTables(8, ["events"]);

    expect(refreshEvents).toHaveBeenCalledTimes(1);
    expect(refreshNotes).not.toHaveBeenCalled();
  });

  it("refreshes every watcher when the sequence starts again", () => {
    events.refreshTables(1, ["notes"]);
    events.refreshTables(2, ["notes"]);
    vi.clearAllMocks();

    events.refreshTables(1, ["notes"]);

    expect(refreshEvents).toHaveBeenCalledTimes(1);
  });

  it("refreshes only the changed tables when an event is delivered twice", () => {
    events.refreshTables(1, ["notes"]);
    vi.clearAllMocks();

    events.refreshTables(1, ["notes"]);

    expect(refreshNotes).toHaveBeenCalledTimes(1);
    expect(refreshEvents).not.toHaveBeenCalled();
  });

  it("refreshes the other watchers before it reports the ones that failed", () => {
    const failure = new Error("The query was closed");
    refreshNotes.mockImplementationOnce(() => {
      throw failure;
    });

    expect(() => {
      events.refreshTables(1, ["notes"]);
    }).toThrow(expect.objectContaining({ errors: [failure] }));

    expect(refreshRecordsAndNotes).toHaveBeenCalledTimes(1);
  });

  it("leaves a watcher alone after it stops watching", () => {
    const onRefresh = vi.fn<() => void>();
    const stopWatching = events.watchTables({ tables: ["notes"], onRefresh });

    stopWatching();
    events.refreshTables(1, ["notes"]);

    expect(onRefresh).not.toHaveBeenCalled();
    expect(refreshNotes).toHaveBeenCalledTimes(1);
  });
});
