import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../../../stock/registry/stockContracts";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { EMPTY_THEME_DRAFT } from "../../ThemeDrafts/ThemeDrafts";
import { makeCatalogFitFixturesFromContracts } from "../makeCatalogFitFixturesFromContracts";
import {
  createCatalogWorkerRunner,
  type CatalogWorker,
} from "./createCatalogWorkerRunner";
import type { CatalogFitSnapshot } from "../catalogFitReport.types";

type FakeWorker = CatalogWorker & {
  terminated: boolean;
  messages: unknown[];
};

/**
 * A worker that records every message posted to it and whether it was
 * terminated.
 */
function _makeFakeWorker(): FakeWorker {
  const worker: FakeWorker = {
    onmessage: null,
    terminated: false,
    messages: [],
    postMessage: (message: unknown) => {
      worker.messages.push(message);
    },
    terminate: () => {
      worker.terminated = true;
    },
  };
  return worker;
}

test("superseding a catalog revision terminates its worker and ignores stale progress", () => {
  const workers: FakeWorker[] = [];
  const fixtures = makeCatalogFitFixturesFromContracts({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
    draft: EMPTY_THEME_DRAFT,
    revision: "a",
    contracts: { "decision-fork": stockContracts["decision-fork"] },
  });
  const updates: string[] = [];
  const runner = createCatalogWorkerRunner({
    createWorker: () => {
      const worker = _makeFakeWorker();
      workers.push(worker);
      return worker;
    },
    onUpdate: (snapshot) => {
      return updates.push(snapshot.revision);
    },
  });
  runner.start({ revision: "a", fixtures });
  runner.start({ revision: "b", fixtures });
  assert.equal(workers[0].terminated, true);
  assert.equal(workers[1].messages.length, 1);
  const staleProgress: CatalogFitSnapshot = {
    revision: "a",
    total: 1,
    checked: 1,
    pending: 0,
    failed: 0,
    failedIds: [],
    failedExamples: [],
    isComplete: true,
  };
  workers[0].onmessage?.(new MessageEvent("message", { data: staleProgress }));
  assert.deepEqual(updates, []);
  runner.cancel();
  assert.equal(workers[1].terminated, true);
});
