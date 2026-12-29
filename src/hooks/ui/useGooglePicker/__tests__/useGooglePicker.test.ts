// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  caughtRenderErrors,
  makeRecordingPickerAPI,
  makeTestGoogleToken,
  pickerBoundaryWrapper,
  pickerTestWrapper,
} from "@/hooks/ui/useGooglePicker/__tests__/useGooglePicker.fixtures";
import { renderHook, waitFor } from "@/test-utils";
import type {
  GooglePickerAPI,
  GPickerDocumentObject,
  GPickerResponseObject,
} from "@/lib/types/google-picker";

/**
 * The Cloud project number, read off the numeric prefix of `GOOGLE_CLIENT_ID`
 * in `.env.development.edge`. `.env.development` carries it as
 * `VITE_GOOGLE_PICKER_APP_ID`, and `tests/vitest.setup.ts` loads that file, so
 * the hook under test reads the real configured value rather than a stub.
 */
const EXPECTED_APP_ID = "323714789211";

const { useGooglePickerAPIMock, useCurrentUserProfileMock } = vi.hoisted(() => {
  return {
    useGooglePickerAPIMock: vi.fn(),
    useCurrentUserProfileMock: vi.fn(),
  };
});

vi.mock("@/lib/hooks/useGooglePickerAPI", () => {
  return { useGooglePickerAPI: useGooglePickerAPIMock };
});

vi.mock("@/hooks/users/useCurrentUserProfile", () => {
  return { useCurrentUserProfile: useCurrentUserProfileMock };
});

vi.mock("@/clients/APIClient", () => {
  return {
    APIClient: {
      get: vi.fn(async () => {
        return { tokens: [makeTestGoogleToken()] };
      }),
    },
  };
});

const PICKED_DOCUMENT: GPickerDocumentObject = {
  id: "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789",
  name: "quarterly-numbers",
};

describe("useGooglePicker", () => {
  beforeEach(() => {
    caughtRenderErrors.length = 0;
    useCurrentUserProfileMock.mockReturnValue([
      { id: "00000000-0000-4000-8000-000000000001" },
      false,
    ]);
  });

  async function _renderPicker(
    options: Parameters<
      typeof import("@/hooks/ui/useGooglePicker/useGooglePicker").useGooglePicker
    >[0] = {},
  ): Promise<ReturnType<typeof makeRecordingPickerAPI>> {
    const harness = makeRecordingPickerAPI();
    useGooglePickerAPIMock.mockReturnValue([harness.pickerAPI, false]);

    const { useGooglePicker } =
      await import("@/hooks/ui/useGooglePicker/useGooglePicker");
    renderHook(
      () => {
        return useGooglePicker(options);
      },
      { wrapper: pickerTestWrapper },
    );

    await waitFor(() => {
      expect(harness.getCallArgs("build")).toBeDefined();
    });

    return harness;
  }

  it("passes the Cloud project number to setAppId", async () => {
    const harness = await _renderPicker();

    expect(harness.getCallArgs("setAppId")).toEqual([EXPECTED_APP_ID]);
  });

  it("still sets the developer key and the OAuth token", async () => {
    const harness = await _renderPicker();

    expect(harness.getCallArgs("setDeveloperKey")).toHaveLength(1);
    expect(harness.getCallArgs("setOAuthToken")).toEqual(["test-access-token"]);
  });

  it("parents the Picker on this page origin", async () => {
    const harness = await _renderPicker();

    expect(harness.getCallArgs("setOrigin")).toEqual([window.location.origin]);
  });

  it("reports a pick to onGoogleSheetPicked", async () => {
    const onGoogleSheetPicked = vi.fn();
    const onCancel = vi.fn();
    const harness = await _renderPicker({ onGoogleSheetPicked, onCancel });

    harness.fireCallback({
      action: "picked",
      docs: [PICKED_DOCUMENT],
      viewToken: ["spreadsheets", null, undefined],
    } as GPickerResponseObject);

    expect(onGoogleSheetPicked).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("reports a dismissal to onCancel and not to onGoogleSheetPicked", async () => {
    const onGoogleSheetPicked = vi.fn();
    const onCancel = vi.fn();
    const harness = await _renderPicker({ onGoogleSheetPicked, onCancel });

    harness.fireCallback({
      action: "cancel",
    } as GPickerResponseObject);

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onGoogleSheetPicked).not.toHaveBeenCalled();
  });

  it("refuses to build a Picker when the app id is not configured", async () => {
    vi.stubEnv("VITE_GOOGLE_PICKER_APP_ID", "");
    const harness = makeRecordingPickerAPI();
    useGooglePickerAPIMock.mockReturnValue([harness.pickerAPI, false]);
    const { useGooglePicker } =
      await import("@/hooks/ui/useGooglePicker/useGooglePicker");

    try {
      renderHook(
        () => {
          return useGooglePicker({});
        },
        { wrapper: pickerBoundaryWrapper },
      );

      await waitFor(() => {
        expect(caughtRenderErrors.length).toBeGreaterThan(0);
      });
      expect(caughtRenderErrors[0]?.message).toMatch(/app id/i);
      expect(harness.getCallArgs("build")).toBeUndefined();
      expect(harness.getCallArgs("setAppId")).toBeUndefined();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("adds a My Drive, a Shared with me and a Shared drives tab", async () => {
    const harness = makeRecordingPickerAPI();
    useGooglePickerAPIMock.mockReturnValue([harness.pickerAPI, false]);
    const { useGooglePicker } =
      await import("@/hooks/ui/useGooglePicker/useGooglePicker");

    renderHook(
      () => {
        return useGooglePicker({});
      },
      { wrapper: pickerTestWrapper },
    );

    await waitFor(() => {
      expect(harness.getCallArgs("build")).toEqual([]);
    });

    const sheetsOnly = {
      mode: "list",
      mimeTypes: "application/vnd.google-apps.spreadsheet",
      includeFolders: true,
    };
    expect(harness.getAddedViews()).toEqual([
      { ...sheetsOnly, label: "My Drive" },
      { ...sheetsOnly, ownedByMe: false, label: "Shared with me" },
      { ...sheetsOnly, enableDrives: true, label: "Shared drives" },
    ]);
  });

  it("falls back to ViewId.SPREADSHEETS when DocsView is not a constructor", async () => {
    const harness = makeRecordingPickerAPI();
    harness.pickerAPI.DocsView =
      /* oxlint-disable-next-line avandar/no-double-assertion --
         The Picker script can leave DocsView out at runtime. The
         GooglePickerAPI type declares it a constructor, so undefined does
         not overlap with it and no single assertion compiles. */
      undefined as unknown as GooglePickerAPI["DocsView"];
    useGooglePickerAPIMock.mockReturnValue([harness.pickerAPI, false]);
    const { useGooglePicker } =
      await import("@/hooks/ui/useGooglePicker/useGooglePicker");

    renderHook(
      () => {
        return useGooglePicker({});
      },
      { wrapper: pickerBoundaryWrapper },
    );

    await waitFor(() => {
      expect(harness.getCallArgs("build")).toBeDefined();
    });
    expect(caughtRenderErrors).toEqual([]);
    expect(harness.getCallArgs("addView")).toEqual([
      harness.pickerAPI.ViewId.SPREADSHEETS,
    ]);
  });

  it("reports a Picker failure to onError and not to onGoogleSheetPicked", async () => {
    const onGoogleSheetPicked = vi.fn();
    const onError = vi.fn();
    const harness = await _renderPicker({ onGoogleSheetPicked, onError });

    const errorResponse = {
      action: "error",
    } as GPickerResponseObject;
    harness.fireCallback(errorResponse);

    expect(onError).toHaveBeenCalledWith(errorResponse);
    expect(onGoogleSheetPicked).not.toHaveBeenCalled();
  });
});
