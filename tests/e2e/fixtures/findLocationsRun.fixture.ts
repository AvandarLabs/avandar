import { createCleanupStack } from "../helpers/findLocations/createCleanupStack/createCleanupStack";
import { createStageLog } from "../helpers/findLocations/createStageLog/createStageLog";
import { startGeoapifyStub } from "../helpers/findLocations/startGeoapifyStub";
import { test as base, expect } from "./e2e.fixture";
import type { CleanupStack } from "../helpers/findLocations/createCleanupStack/createCleanupStack";
import type { StageLog } from "../helpers/findLocations/createStageLog/createStageLog";
import type { GeoapifyStub } from "../helpers/findLocations/startGeoapifyStub";
import type { Page } from "@playwright/test";

export { expect };

/** What a test that finds locations runs with, and what undoes it after. */
export type FindLocationsRun = Readonly<{
  /** Answers the job server in place of Geoapify. */
  stub: GeoapifyStub;

  /** Undoes one thing after the test, even when the test timed out. */
  addCleanup: CleanupStack["add"];

  /** Runs one named step of the flow, timed for the report of a failure. */
  stage: StageLog["time"];
}>;

/**
 * Stops the page before anything it talks to. The body of a timed out test
 * keeps running, and a page that lost its routes could still reach a real
 * Edge Function.
 */
async function _stopPage(page: Page): Promise<void> {
  if (page.isClosed()) {
    return;
  }
  await page.context().setOffline(true);
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.close();
}

/** Counts and times only, so the report never holds an address. */
function _describeRun(
  options: Readonly<{ stub: GeoapifyStub; stages: StageLog }>,
): string {
  const { stages, stub } = options;
  return [
    `batches: ${stub.submittedBatches.length}`,
    `rejected requests: ${stub.rejectedRequests.length}`,
    ...stages.toLines(),
  ].join("\n");
}

/**
 * Adds a stand-in for Geoapify, timed stages and cleanups to the E2E `test`.
 *
 * Playwright gives a fixture's teardown its own time after a timeout, which
 * a `finally` in the test body does not get. It also lists an error thrown
 * here after the test's own, so a failed cleanup hides nothing.
 */
export const test = base.extend<{ findLocationsRun: FindLocationsRun }>({
  findLocationsRun: async ({ page }, use, testInfo) => {
    const cleanups = createCleanupStack();
    const stages = createStageLog();
    const stub = await startGeoapifyStub();
    cleanups.add(stub.close);
    let hasEnded = false;

    await use({
      stub,
      addCleanup: cleanups.add,
      stage: async (name, runStage) => {
        if (hasEnded) {
          throw new Error("[e2e] The test ended before this stage");
        }
        return await base.step(name, () => {
          return stages.time(name, runStage);
        });
      },
    });

    hasEnded = true;
    // The newest cleanup runs first: the report, then the page.
    cleanups.add(() => {
      return _stopPage(page);
    });
    if (testInfo.status !== testInfo.expectedStatus) {
      cleanups.add(() => {
        return testInfo.attach("find locations stages", {
          body: _describeRun({ stub, stages }),
          contentType: "text/plain",
        });
      });
    }
    await cleanups.runAll();
  },
});
