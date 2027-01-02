// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { createElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SyncApplyError } from "$/RdbCrudClient/SyncApplyError";
import { DatasetDeleteError } from "@/clients/datasets/DatasetClient/DatasetDeleteError";
import { useNotifyDatasetDeleteError } from "@/hooks/datasets/useNotifyDatasetDeleteError/useNotifyDatasetDeleteError";
import { renderHook } from "@/test-utils";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => {
  return { notifyErrorMock: vi.fn(), loggerErrorMock: vi.fn() };
});

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: mocks.notifyErrorMock };
});

vi.mock("@/utils/Logger", () => {
  return { Logger: { error: mocks.loggerErrorMock } };
});

// The hook resolves its copy through `useLingui`, which throws without a
// provider above it.
const _wrapper = ({ children }: { children: ReactNode }): ReactNode => {
  return createElement(I18nProvider, { i18n }, children);
};

const _renderNotifier = (): ReturnType<typeof useNotifyDatasetDeleteError> => {
  const { result } = renderHook(useNotifyDatasetDeleteError, {
    wrapper: _wrapper,
  });
  return result.current;
};

const DATASET_ID = "11111111-1111-4111-8111-111111111111" as Dataset.Id;

describe("useNotifyDatasetDeleteError", () => {
  beforeEach(() => {
    mocks.notifyErrorMock.mockReset();
    mocks.loggerErrorMock.mockReset();
  });

  it("tells the user they lack permission when the delete was not allowed", () => {
    const notify = _renderNotifier();

    notify(
      new DatasetDeleteError({ datasetId: DATASET_ID, reason: "not_allowed" }),
    );

    expect(mocks.notifyErrorMock).toHaveBeenCalledWith({
      title: "Dataset not deleted",
      message:
        "You don't have permission to delete this dataset, or it has already been deleted.",
    });
  });

  it("tells the user the data may be gone when the dataset row is still there", () => {
    const notify = _renderNotifier();

    notify(
      new DatasetDeleteError({
        datasetId: DATASET_ID,
        reason: "still_present",
      }),
    );

    expect(mocks.notifyErrorMock).toHaveBeenCalledWith({
      title: "Dataset not deleted",
      message:
        "The dataset could not be fully deleted. Its data may already be gone. Check it in Data Sources and delete it again.",
    });
  });

  it("never shows the log-only error message to the user", () => {
    const notify = _renderNotifier();
    const error = new DatasetDeleteError({
      datasetId: DATASET_ID,
      reason: "not_allowed",
    });

    notify(error);

    expect(JSON.stringify(mocks.notifyErrorMock.mock.calls)).not.toContain(
      DATASET_ID,
    );
  });

  it.each([
    ["forbidden", /Ask a workspace admin for access\./],
    ["unavailable", /may already have been deleted.*Reload the page/],
    ["deleted", /may already have been deleted.*Reload the page/],
    ["changed", /Someone else changed.*Reload the page/],
    ["invalid_reference", /Reload the page, then try again\./],
  ])(
    "says why the server refused the delete as %s, and logs it",
    (reason, explanation) => {
      const notify = _renderNotifier();
      const error = new SyncApplyError({
        code: "operation_refused",
        reason,
        message: "new row violates a database rule",
        operationId: "22222222-2222-4222-8222-222222222222",
        table: "datasets",
      });

      notify(error);

      expect(mocks.notifyErrorMock).toHaveBeenCalledWith({
        title: "Dataset not deleted",
        message: expect.stringMatching(explanation),
      });
      expect(mocks.notifyErrorMock).toHaveBeenCalledWith({
        title: "Dataset not deleted",
        message: expect.stringContaining("Its data files may already be gone."),
      });
      expect(mocks.loggerErrorMock).toHaveBeenCalledWith(error, {
        devMsg: "Deleting a dataset failed",
      });
    },
  );

  it("says that the outcome of any other error is unknown, and logs the error", () => {
    const notify = _renderNotifier();
    const error = new Error("storage down");

    notify(error);

    expect(mocks.notifyErrorMock).toHaveBeenCalledWith({
      title: "We could not confirm that the dataset was deleted",
      message:
        "Its data may already be gone. Check it in Data Sources, and delete it again if it is still there.",
    });
    expect(mocks.loggerErrorMock).toHaveBeenCalledWith(error, {
      devMsg: "Deleting a dataset failed",
    });
  });
});
