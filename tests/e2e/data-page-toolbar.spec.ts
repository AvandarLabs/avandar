import { test } from "./fixtures/e2e.fixture";
import {
  expectToolbarOnOneRowWhenStale,
  TOOLBAR_CELLS,
} from "./helpers/dataPageToolbarRow";

test.describe("keeps the save status, undo and redo, and chat controls on one toolbar row when the page changed elsewhere", () => {
  TOOLBAR_CELLS.forEach((cell) => {
    test(cell.name, async ({ page, e2eWorkerDb }) => {
      await expectToolbarOnOneRowWhenStale({ page, e2eWorkerDb, cell });
    });
  });
});
