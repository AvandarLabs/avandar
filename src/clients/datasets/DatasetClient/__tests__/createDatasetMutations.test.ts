import { beforeEach, describe, expect, it } from "vitest";
import {
  BASE_PARAMS,
  CONFIG,
  datasetMocks,
} from "@/clients/datasets/DatasetClient/__tests__/createDatasetMutations.fixtures";
import { createDatasetMutations } from "@/clients/datasets/DatasetClient/createDatasetMutations";

const { rpcMock } = datasetMocks;

async function _insert(
  overrides: Readonly<{ sheetName?: string }> = {},
): Promise<Record<string, unknown>> {
  await createDatasetMutations(CONFIG).insertGoogleSheetsDataset({
    ...BASE_PARAMS,
    ...overrides,
  });
  return rpcMock.mock.calls[0]![1] as Record<string, unknown>;
}

describe("insertGoogleSheetsDataset", () => {
  beforeEach(() => {
    rpcMock.mockReset();
    rpcMock.mockResolvedValue({ id: BASE_PARAMS.datasetId });
  });

  it("sends the chosen tab wrapped in the nullable-text composite", async () => {
    // `util__nullable_text` exists because Supabase will not generate a
    // nullable scalar parameter, so the RPC takes `{ value }` and not a bare
    // string. Sending the bare string would be a Postgres type error at call
    // time.
    const args = await _insert({ sheetName: "Q3 data" });

    expect(args.p_sheet_name).toEqual({ value: "Q3 data" });
  });

  it("sends an explicit null wrapper when no tab is given", async () => {
    const args = await _insert();

    expect(args.p_sheet_name).toEqual({ value: null });
  });

  it("still sends the document and account ids", async () => {
    // Positive control: without it, a mutation that dropped every argument but
    // `p_sheet_name` would satisfy both tests above.
    const args = await _insert({ sheetName: "Q3 data" });

    expect(args.p_google_document_id).toBe(BASE_PARAMS.googleDocumentId);
    expect(args.p_google_account_id).toBe(BASE_PARAMS.googleAccountId);
  });
});
