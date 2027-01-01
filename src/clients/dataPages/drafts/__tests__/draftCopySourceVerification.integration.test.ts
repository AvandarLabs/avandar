/** Copying a saved page retries changes with live account checks. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { i18n } from "@/i18n/i18n";
import { copyStoredDataPage } from "../copyStoredDataPage/copyStoredDataPage";
import {
  createTestClient,
  DATA_PAGE_ID,
  makeSession,
  USER_ID,
} from "../DataPageDraftClient/__tests__/DataPageDraftClientTestFixtures";
import { DataPageDraftClient } from "../DataPageDraftClient/DataPageDraftClient";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";

const OPTIONS = {
  dataPage: createPartialDoubleForTest<DataPage.T>({
    id: DATA_PAGE_ID,
    name: "List name",
    pageType: "article",
  }),
  expectedAccountId: USER_ID as User.Id,
  translate: i18n._.bind(i18n),
};
const STORED_DRAFT = {
  data_page_id: DATA_PAGE_ID,
  document: DataPageDocument.toJson({
    ...DataPageDocument.makeEmpty(),
    header: { title: "Meals" },
  }),
  revision: 2,
  updated_at: "2026-05-01T12:00:00Z",
  updated_by: USER_ID,
};

beforeEach(() => {
  vi.spyOn(DataPageDraftClient, "createPageCopy").mockResolvedValue(
    "copy" as DataPage.Id,
  );
  vi.spyOn(DataPagePictureClient, "copyAll").mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

it("copies the verified draft when it appears between a draft miss and its live check", async () => {
  const { client, completeRequest, requestHeaders } = createTestClient();
  completeRequest
    .mockResolvedValueOnce({ data: null, error: null })
    .mockResolvedValueOnce({ data: null, error: null, count: 1 })
    .mockResolvedValueOnce({ data: STORED_DRAFT, error: null })
    .mockResolvedValueOnce({ data: null, error: null, count: 1 });
  vi.spyOn(DataPageDraftClient, "getDraft").mockImplementation(client.getDraft);

  await expect(copyStoredDataPage(OPTIONS)).resolves.toMatchObject({
    status: "copied",
    name: "Meals (copy)",
  });
  expect(DataPageDraftClient.getDraft).toHaveBeenCalledTimes(2);
  expect(DataPageDraftClient.getDraft).toHaveBeenLastCalledWith(
    expect.objectContaining({
      expectedAccountId: USER_ID,
      verifyCurrent: true,
    }),
  );
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      expectedAccountId: USER_ID,
      document: expect.objectContaining({ header: { title: "Meals (copy)" } }),
    }),
  );
  expect(requestHeaders).toEqual(
    Array.from({ length: 4 }, () => {
      return ["Authorization", "Bearer test-token"];
    }),
  );
});

it.each([
  { first: "verification", second: "rpc", rpcCalls: 1 },
  { first: "rpc", second: "verification", rpcCalls: 1 },
  { first: "verification", second: "verification", rpcCalls: 0 },
])(
  "shares one retry for $first followed by $second",
  async ({ first, second, rpcCalls }) => {
    const { client, completeRequest } = createTestClient();
    const refusal = { code: "23514", hint: "data_page_has_draft" };
    completeRequest
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({
        data: null,
        error: null,
        count: first === "verification" ? 1 : 0,
      })
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({
        data: null,
        error: null,
        count: second === "verification" ? 1 : 0,
      });
    vi.spyOn(DataPageDraftClient, "getDraft").mockImplementation(
      client.getDraft,
    );
    vi.mocked(DataPageDraftClient.createPageCopy).mockRejectedValue(refusal);

    await expect(copyStoredDataPage(OPTIONS)).rejects.toMatchObject(
      second === "rpc" ? refusal : { name: "DraftAppearedError" },
    );
    expect(DataPageDraftClient.getDraft).toHaveBeenCalledTimes(2);
    expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledTimes(rpcCalls);
  },
);

it.each([
  new TypeError("Network unavailable"),
  Object.assign(new Error("Authorization refused"), { code: "42501" }),
])(
  "stops without retrying when live verification fails with %s",
  async (failure) => {
    const { client, completeRequest } = createTestClient();
    completeRequest
      .mockResolvedValueOnce({ data: null, error: null })
      .mockRejectedValueOnce(failure);
    vi.spyOn(DataPageDraftClient, "getDraft").mockImplementation(
      client.getDraft,
    );

    await expect(copyStoredDataPage(OPTIONS)).rejects.toBe(failure);
    expect(DataPageDraftClient.getDraft).toHaveBeenCalledOnce();
    expect(DataPageDraftClient.createPageCopy).not.toHaveBeenCalled();
  },
);

it("refuses a cached draft whose revision cannot be verified after the retry", async () => {
  const { client, completeRequest } = createTestClient();
  completeRequest
    .mockResolvedValueOnce({ data: null, error: null })
    .mockResolvedValueOnce({ data: null, error: null, count: 1 })
    .mockResolvedValueOnce({ data: STORED_DRAFT, error: null })
    .mockResolvedValueOnce({ data: null, error: null, count: 0 });
  vi.spyOn(DataPageDraftClient, "getDraft").mockImplementation(client.getDraft);

  await expect(copyStoredDataPage(OPTIONS)).rejects.toThrow("Draft changed");
  expect(DataPageDraftClient.getDraft).toHaveBeenCalledTimes(2);
  expect(DataPageDraftClient.createPageCopy).not.toHaveBeenCalled();
});

it("stops when the account changes before live verification completes", async () => {
  const { client, completeRequest, authChanged } = createTestClient();
  completeRequest
    .mockResolvedValueOnce({ data: null, error: null })
    .mockImplementationOnce(async () => {
      authChanged("SIGNED_OUT", null);
      return { data: null, error: null, count: 1 };
    });
  vi.spyOn(DataPageDraftClient, "getDraft").mockImplementation(client.getDraft);

  await expect(copyStoredDataPage(OPTIONS)).rejects.toThrow("account");
  expect(DataPageDraftClient.getDraft).toHaveBeenCalledOnce();
  expect(DataPageDraftClient.createPageCopy).not.toHaveBeenCalled();
});

it("retains the requesting account when another account signs in before the retry", async () => {
  const { client, completeRequest, getSession } = createTestClient();
  completeRequest
    .mockResolvedValueOnce({ data: null, error: null })
    .mockImplementationOnce(async () => {
      getSession.mockResolvedValue({
        data: {
          session: {
            ...makeSession("other-token"),
            user: { ...makeSession().user, id: "other-account" },
          },
        },
        error: null,
      });
      return { data: null, error: null, count: 1 };
    });
  vi.spyOn(DataPageDraftClient, "getDraft").mockImplementation(client.getDraft);

  await expect(copyStoredDataPage(OPTIONS)).rejects.toThrow("account");
  expect(DataPageDraftClient.getDraft).toHaveBeenCalledTimes(2);
  expect(DataPageDraftClient.getDraft).toHaveBeenLastCalledWith(
    expect.objectContaining({
      expectedAccountId: USER_ID,
    }),
  );
  expect(DataPageDraftClient.createPageCopy).not.toHaveBeenCalled();
});
