import { act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { PublishSettingsConflictError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsConflictError";
import { PublishSettingsUnreadableError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsUnreadableError";
import { createTestDashboard } from "./useDashboardPublishingControl.testFixtures";
import {
  controlState,
  publish,
  STORED_SETTINGS,
  EDITED_SETTINGS,
  OPENED_AT,
  SAVED_AT,
  unpublish,
  renderControl,
} from "./useDashboardPublishingControlMocks";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

describe("useDashboardPublishingControl", () => {
  it("opens with the stored choices and uses them for republishing", () => {
    controlState.settingsRow = {
      settings: STORED_SETTINGS,
      updatedAt: OPENED_AT,
    };
    const datasetId = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
    controlState.previewPlan = {
      datasets: [
        {
          datasetId,
          columns: ["county", "cases"],
          rowFilters: [
            { kind: "enum", columnName: "county", values: ["Alpine"] },
          ],
          usedBy: ["cases"],
        },
      ],
      warnings: [
        { kind: "publishes_every_column", datasetId, datasetName: "Cases" },
      ],
      blockers: [],
    };
    const { result } = renderControl({ visibility: "public" });

    expect(result.current.publishSettings).toEqual(STORED_SETTINGS);
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish.mock.lastCall?.[0].publishSettings).toEqual({
      settings: STORED_SETTINGS,
      expectedUpdatedAt: OPENED_AT,
      onSaved: expect.any(Function),
    });
    expect(publish.mock.lastCall?.[0].reviewedPublish).toEqual({
      dashboardConfig: createTestDashboard("public").config,
      plan: controlState.previewPlan,
    });
    expect(publish.mock.lastCall?.[0].reviewedPublish?.plan).toBe(
      controlState.previewPlan,
    );
  });

  it("requires a derived dataset source choice before publishing", () => {
    controlState.previewPlan = {
      datasets: [],
      warnings: [],
      blockers: [
        {
          kind: "derived_dataset_needs_choice",
          datasetId: "00000000-0000-4000-8000-000000000001" as Dataset.Id,
          datasetName: "Totals",
          limitedSources: [
            {
              datasetId: "00000000-0000-4000-8000-000000000002" as Dataset.Id,
              datasetName: "Cases",
            },
          ],
        },
      ],
    };
    const { result } = renderControl({ visibility: "public" });

    act(() => {
      result.current.onPrimaryAction();
    });

    expect(publish).not.toHaveBeenCalled();
  });

  it("uses the saved choices and their version on the next publish and on reopening", async () => {
    controlState.settingsRow = {
      settings: STORED_SETTINGS,
      updatedAt: OPENED_AT,
    };
    const { result, unmount } = renderControl({ visibility: "public" });
    const savedRow = { settings: EDITED_SETTINGS, updatedAt: SAVED_AT };
    publish.mockImplementationOnce((params) => {
      params.publishSettings?.onSaved?.(savedRow);
      controlState.publishOnSuccess?.(createTestDashboard("public"), params);
    });

    act(() => {
      result.current.onPublishSettingsChange(EDITED_SETTINGS);
    });
    await act(async () => {
      result.current.onPrimaryAction();
    });
    expect(publish.mock.lastCall?.[0].publishSettings).toMatchObject({
      settings: EDITED_SETTINGS,
      expectedUpdatedAt: OPENED_AT,
    });
    expect(result.current.publishSettings).toEqual(EDITED_SETTINGS);

    await act(async () => {
      result.current.onPrimaryAction();
    });
    expect(publish.mock.lastCall?.[0].publishSettings).toMatchObject({
      settings: EDITED_SETTINGS,
      expectedUpdatedAt: SAVED_AT,
    });

    unmount();
    controlState.settingsRow = savedRow;
    const reopened = renderControl({ visibility: "public" });
    expect(reopened.result.current.publishSettings).toEqual(EDITED_SETTINGS);
    act(() => {
      reopened.result.current.onPrimaryAction();
    });
    expect(publish.mock.lastCall?.[0].publishSettings).toMatchObject({
      settings: EDITED_SETTINGS,
      expectedUpdatedAt: SAVED_AT,
    });
  });

  it("keeps a newer edit after a publication succeeds", async () => {
    controlState.settingsRow = {
      settings: STORED_SETTINGS,
      updatedAt: OPENED_AT,
    };
    const { result, rerender } = renderControl({ visibility: "public" });

    await act(async () => {
      result.current.onPrimaryAction();
    });
    const submitted = publish.mock.lastCall?.[0];
    if (!submitted) {
      throw new Error("Expected a publication request");
    }
    controlState.isPublishing = true;
    rerender();
    expect(result.current.isBusy).toBe(true);

    act(() => {
      submitted.publishSettings?.onSaved?.({
        settings: STORED_SETTINGS,
        updatedAt: SAVED_AT,
      });
      result.current.onPublishSettingsChange(EDITED_SETTINGS);
    });
    act(() => {
      controlState.publishOnSuccess?.(createTestDashboard("public"), submitted);
    });
    expect(result.current.publishSettings).toEqual(EDITED_SETTINGS);

    controlState.isPublishing = false;
    rerender();
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish.mock.lastCall?.[0].publishSettings).toMatchObject({
      settings: EDITED_SETTINGS,
      expectedUpdatedAt: SAVED_AT,
    });
  });

  it("requires a completed preview to publish and allows unpublishing", () => {
    controlState.previewPlan = undefined;
    const { result } = renderControl({ visibility: "public" });

    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish).not.toHaveBeenCalled();

    act(() => {
      result.current.onGeneralAccessChange("private");
    });
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(unpublish).toHaveBeenCalledTimes(1);
  });

  it("retries an upload with the version saved by the dialog", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    controlState.settingsRow = {
      settings: STORED_SETTINGS,
      updatedAt: OPENED_AT,
    };
    const { result } = renderControl({ visibility: "public" });
    publish.mockImplementationOnce((params) => {
      params.publishSettings?.onSaved?.({
        settings: EDITED_SETTINGS,
        updatedAt: SAVED_AT,
      });
      controlState.publishOnError?.(new Error("upload unavailable"));
    });

    act(() => {
      result.current.onPublishSettingsChange(EDITED_SETTINGS);
    });
    await act(async () => {
      result.current.onPrimaryAction();
    });

    expect(result.current.publishSettings).toEqual(EDITED_SETTINGS);
    await act(async () => {
      result.current.onPrimaryAction();
    });
    expect(publish.mock.lastCall?.[0].publishSettings).toMatchObject({
      settings: EDITED_SETTINGS,
      expectedUpdatedAt: SAVED_AT,
    });
    consoleError.mockRestore();
  });

  it("retries a conflict with the version the author opened", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    controlState.settingsRow = {
      settings: STORED_SETTINGS,
      updatedAt: OPENED_AT,
    };
    const { result, rerender } = renderControl({ visibility: "public" });
    publish.mockImplementationOnce((params) => {
      controlState.publishOnError?.(
        new PublishSettingsConflictError(params.dashboardId),
      );
    });

    act(() => {
      result.current.onPublishSettingsChange(EDITED_SETTINGS);
    });
    await act(async () => {
      result.current.onPrimaryAction();
    });
    controlState.settingsRow = {
      settings: PublishSettings.makeEmpty(),
      updatedAt: SAVED_AT,
    };
    rerender();
    await act(async () => {
      result.current.onPrimaryAction();
    });

    expect(publish.mock.lastCall?.[0].publishSettings).toMatchObject({
      settings: EDITED_SETTINGS,
      expectedUpdatedAt: OPENED_AT,
    });
    consoleError.mockRestore();
  });

  it.each([
    { settingsStatus: "loading", error: null },
    { settingsStatus: "failed", error: new Error("settings unavailable") },
    {
      settingsStatus: "newer_version",
      error: new PublishSettingsUnreadableError("newer_version"),
    },
  ])(
    "requires readable settings to publish ($settingsStatus)",
    ({ settingsStatus, error }) => {
      controlState.settingsRow = undefined;
      controlState.settingsError = error;
      const { result } = renderControl({ visibility: "public" });

      expect(result.current.settingsStatus).toBe(settingsStatus);
      expect(result.current.publishSettings).toBeUndefined();
      act(() => {
        result.current.onPrimaryAction();
      });
      expect(publish).not.toHaveBeenCalled();
    },
  );
});

await vi.hoisted(async () => {
  await import("./useDashboardPublishingControlMocks");
});
