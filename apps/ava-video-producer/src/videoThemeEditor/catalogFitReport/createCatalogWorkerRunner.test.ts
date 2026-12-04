import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../../stock/registry/stockContracts";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { EMPTY_THEME_DRAFT } from "../ThemeDrafts/ThemeDrafts";
import { createCatalogWorkerRunner } from "./createCatalogWorkerRunner";
import { makeCatalogFitFixturesFromContracts } from "./makeCatalogFitFixturesFromContracts";

test("superseding a catalog revision terminates its worker and ignores stale progress", () => {
  const workers: FakeWorker[] = [];
  class FakeWorker {
    onmessage: ((event: MessageEvent) => void) | null = null;
    terminated = false;
    messages: unknown[] = [];
    postMessage(message: unknown) {
      this.messages.push(message);
    }
    terminate() {
      this.terminated = true;
    }
  }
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
      const worker = new FakeWorker();
      workers.push(worker);
      return worker as unknown as Worker;
    },
    onUpdate: (snapshot) => {
      return updates.push(snapshot.revision);
    },
  });
  runner.start({ revision: "a", fixtures });
  runner.start({ revision: "b", fixtures });
  assert.equal(workers[0].terminated, true);
  assert.equal(workers[1].messages.length, 1);
  workers[0].onmessage?.({ data: { revision: "a" } } as MessageEvent);
  assert.deepEqual(updates, []);
  runner.cancel();
  assert.equal(workers[1].terminated, true);
});
