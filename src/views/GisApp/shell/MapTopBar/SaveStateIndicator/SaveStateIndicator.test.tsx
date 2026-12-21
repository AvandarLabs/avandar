import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { SaveStateIndicator } from "@/views/GisApp/shell/MapTopBar/SaveStateIndicator/SaveStateIndicator";
import type {
  MapSaveFailureReason,
  MapSaveState,
} from "@/views/GisApp/useAvaMapEditor/useAvaMapEditor";
import type { ComponentProps } from "react";

const SAVE_STATE_CASES: Array<{
  saveState: Exclude<MapSaveState, "failed">;
  label: string;
}> = [
  { saveState: "saved", label: "All changes saved" },
  { saveState: "saving", label: "Saving" },
  { saveState: "unsaved", label: "Unsaved changes" },
];

const FAILURE_CASES: Array<{
  failureReason: MapSaveFailureReason;
  label: string;
  actionName: string;
}> = [
  {
    failureReason: "network",
    label:
      "Could not save: connection or server problem. Your changes are still on screen.",
    actionName: "Try again",
  },
  {
    failureReason: "validation",
    label:
      "Could not save: some map settings are not valid. Your changes are still on screen.",
    actionName: "Try again",
  },
  {
    failureReason: "conflict",
    label:
      "Could not save: this map was changed somewhere else. Reload to see the latest version.",
    actionName: "Reload",
  },
];

function _renderIndicator(
  props: Partial<ComponentProps<typeof SaveStateIndicator>>,
): void {
  render(
    <SaveStateIndicator
      saveState="saved"
      failureReason={undefined}
      onRetrySave={vi.fn()}
      onReloadMap={vi.fn()}
      {...props}
    />,
  );
}

describe("SaveStateIndicator", () => {
  it.each(SAVE_STATE_CASES)(
    "shows the $saveState status without an alert interruption",
    ({ saveState, label }) => {
      _renderIndicator({ saveState });

      expect(screen.getByRole("status", { name: label })).toHaveTextContent(
        label,
      );
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    },
  );

  it.each(SAVE_STATE_CASES)(
    "offers no recovery action while the map is $saveState",
    ({ saveState }) => {
      _renderIndicator({ saveState });

      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    },
  );

  it.each(FAILURE_CASES)(
    "explains a $failureReason failure without an alert interruption",
    ({ failureReason, label }) => {
      _renderIndicator({ saveState: "failed", failureReason });

      expect(screen.getByRole("status", { name: label })).toHaveTextContent(
        label,
      );
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    },
  );

  it.each(FAILURE_CASES)(
    "offers $actionName after a $failureReason failure",
    ({ failureReason, actionName }) => {
      _renderIndicator({ saveState: "failed", failureReason });

      expect(screen.getByRole("button", { name: actionName })).toBeVisible();
    },
  );

  it.each<MapSaveFailureReason>(["network", "validation"])(
    "retries the save when Try again is clicked after a %s failure",
    (failureReason) => {
      const onRetrySave = vi.fn();
      const onReloadMap = vi.fn();
      _renderIndicator({
        saveState: "failed",
        failureReason,
        onRetrySave,
        onReloadMap,
      });

      fireEvent.click(screen.getByRole("button", { name: "Try again" }));

      expect(onRetrySave).toHaveBeenCalledTimes(1);
      expect(onReloadMap).not.toHaveBeenCalled();
    },
  );

  it("reloads the map when Reload is clicked after a conflict", () => {
    const onRetrySave = vi.fn();
    const onReloadMap = vi.fn();
    _renderIndicator({
      saveState: "failed",
      failureReason: "conflict",
      onRetrySave,
      onReloadMap,
    });

    fireEvent.click(screen.getByRole("button", { name: "Reload" }));

    expect(onReloadMap).toHaveBeenCalledTimes(1);
    expect(onRetrySave).not.toHaveBeenCalled();
  });
});
