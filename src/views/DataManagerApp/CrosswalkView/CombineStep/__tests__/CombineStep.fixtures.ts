import { createElement } from "react";
import { render } from "@/test-utils";
import { CombineStep } from "@/views/DataManagerApp/CrosswalkView/CombineStep/CombineStep";
import {
  KINGS_ID,
  makeCatalog,
  makeFlow,
  QUEENS_APRIL_ID,
  QUEENS_MARCH_ID,
} from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/__tests__/mapStep.fixtures";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { CompileCrosswalkResult } from "@/lib/crosswalks/compileCrosswalk/compileCrosswalk";
import type { CombineAccess } from "@/views/DataManagerApp/CrosswalkView/CombineStep/useCombineAccess/useCombineAccess";
import type { CrosswalkFlow } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkFlow/useCrosswalkFlow";
import type { Mock } from "vitest";

/** Shared dataset id for tests exercising an existing combined dataset. */
export const COMBINED_ID = "55555555-5555-4555-8555-555555555555" as Dataset.Id;

/** Default ready compile result used across CombineStep test suites. */
export const READY_COMPILE_RESULT: CompileCrosswalkResult = {
  status: "ready",
  sql: "SELECT 1",
  columns: [
    { name: "source_dataset", dataType: "varchar" },
    { name: "case_id", dataType: "varchar" },
  ],
  bindings: [],
  compiledCodeLists: [],
  includedDatasetIds: [KINGS_ID, QUEENS_MARCH_ID],
  problems: [
    {
      kind: "columns_changed",
      datasetId: QUEENS_APRIL_ID,
      datasetName: "Queens 2026-04",
    },
    { kind: "skipped", datasetCount: 1 },
  ],
};

/** Mutable hoisted mock state shared by CombineStep test files. */
export type CombineStepMocks = {
  result: unknown;
  access: unknown;
  existingName: string | undefined;
  isExistingLoading: boolean;
  hasUnreadable: boolean | undefined;
  saveCrosswalkMock: Mock;
  saveCombinedMock: Mock;
  order: string[];
};

/** Resets all CombineStep mocks to their default ready state. */
export function resetCombineStepMocks(mocks: CombineStepMocks): void {
  mocks.result = READY_COMPILE_RESULT;
  mocks.access = { status: "allowed" } satisfies CombineAccess;
  mocks.existingName = undefined;
  mocks.isExistingLoading = false;
  mocks.hasUnreadable = false;
  mocks.order = [];
  mocks.saveCrosswalkMock.mockImplementation(() => {
    mocks.order.push("crosswalk");
    return Promise.resolve(true);
  });
  mocks.saveCombinedMock.mockImplementation(() => {
    mocks.order.push("combined");
    return Promise.resolve(undefined);
  });
}

/** Renders CombineStep with test catalog fixtures and returns the flow. */
export function renderCombineStep(
  flow: CrosswalkFlow = makeFlow(),
  crosswalk: Crosswalk.T | undefined = undefined,
): CrosswalkFlow {
  render(
    createElement(CombineStep, { flow, catalog: makeCatalog(), crosswalk }),
  );
  return flow;
}
