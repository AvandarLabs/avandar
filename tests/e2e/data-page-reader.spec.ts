/** Runs the data page reader scenarios. */
import { test } from "./fixtures/e2e.fixture";
import { test as viewerTest } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import { setUpPageFilterSuite } from "./helpers/pageFilters/setUpPageFilterSuite";
import {
  verifyStackedCanvasDrop,
  verifyArabicCanvasDrop,
} from "./readerCanvasScenarios";
import { verifyDesktopReaderParity } from "./readerDesktopParity";
import {
  verifyDraftAuthorAccess,
  verifyCrossWorkspaceDraftAccess,
} from "./readerDraftAccessScenarios";
import {
  verifyReaderFilterDefaults,
  verifyReaderChartLink,
} from "./readerFilterScenarios";
import {
  verifyReaderTouchRoute,
  verifyPhoneChartControls,
  verifyPhoneNumberColumnDrop,
} from "./readerPhoneInteractions";
import { verifyPhoneReaderLayout } from "./readerPhoneLayout";
import { verifyPrivateMapAccess } from "./readerPrivateMapScenario";
import { ROWS } from "./readerScenarioFixtures";

test.describe("reader filters", () => {
  const { withPage } = setUpPageFilterSuite({ caseRows: ROWS });

  test("reader choices reset and reload to the author's county", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await verifyReaderFilterDefaults({
      browser,
      baseURL,
      e2eWorkerDb,
      withPage,
    });
  });

  (["narrow", "standard", "full"] as const).forEach((width) => {
    ([undefined, "ar"] as const).forEach((language) => {
      test(`reader matches editor blocks at ${width} width in ${language ?? "en"}`, async ({
        browser,
        baseURL,
        e2eWorkerDb,
      }, testInfo) => {
        await verifyDesktopReaderParity({
          browser,
          baseURL,
          e2eWorkerDb,
          withPage,
          width,
          language,
          testInfo,
        });
      });
    });
  });

  ([undefined, "ar"] as const).forEach((language) => {
    test(`phone reader fits blocks and keeps number order in ${language ?? "en"}`, async ({
      browser,
      baseURL,
      e2eWorkerDb,
    }) => {
      await verifyPhoneReaderLayout({
        browser,
        baseURL,
        e2eWorkerDb,
        withPage,
        language,
      });
    });
  });

  test("a chart link places and focuses the chart below the filter bar", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await verifyReaderChartLink({ browser, baseURL, e2eWorkerDb, withPage });
  });

  test("a touch phone reads the edit address while a narrow mouse window edits", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await verifyReaderTouchRoute({ browser, baseURL, e2eWorkerDb, withPage });
  });

  (["pointer", "keyboard"] as const).forEach((input) => {
    test(`phone view keeps the chart in frame with ${input} controls`, async ({
      browser,
      baseURL,
      e2eWorkerDb,
      browserName,
    }) => {
      await verifyPhoneChartControls({
        browser,
        baseURL,
        e2eWorkerDb,
        browserName,
        withPage,
        input,
      });
    });
  });
  test("a paragraph dropped on the third number enters its column at 500 pixels", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await verifyPhoneNumberColumnDrop({
      browser,
      baseURL,
      e2eWorkerDb,
      withPage,
    });
  });
});

viewerTest(
  "only the author receives a shared page's draft",
  async ({ browser, baseURL, e2eWorkerDb, e2eViewerMembership }) => {
    await verifyDraftAuthorAccess({
      browser,
      baseURL,
      e2eWorkerDb,
      e2eViewerMembership,
    });
  },
);

viewerTest(
  "Editor preview. A reader's map is drawn only after every dataset in it has been checked.",
  async ({ browser, baseURL, e2eWorkerDb, e2eViewerMembership }) => {
    await verifyPrivateMapAccess({
      browser,
      baseURL,
      e2eWorkerDb,
      e2eViewerMembership,
    });
  },
);

test("a person from another workspace cannot find a draft", async ({
  browser,
  baseURL,
  e2eWorkerDb,
}) => {
  await verifyCrossWorkspaceDraftAccess({ browser, baseURL, e2eWorkerDb });
});

test("a canvas accepts drops when wide and keeps them beside it when stacked", async ({
  page,
  e2eWorkerDb,
}) => {
  await verifyStackedCanvasDrop({ page, e2eWorkerDb });
});

test("a wide Arabic canvas places a dropped block under the pointer", async ({
  page,
  e2eWorkerDb,
}) => {
  await verifyArabicCanvasDrop({ page, e2eWorkerDb });
});
