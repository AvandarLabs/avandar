import { prop } from "@avandar/utils";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { SaveStateIndicator } from "@/views/GisApp/shell/MapTopBar/SaveStateIndicator/SaveStateIndicator";
import type {
  MapSaveFailureReason,
  MapSaveStatus,
} from "@/views/GisApp/useAvaMapEditor/useAvaMapEditor";
import type { ComponentProps } from "react";

const SAVE_STATE_CASES: Array<{ saveStatus: MapSaveStatus; label: string }> = [
  {
    saveStatus: { saveState: "saved", failureReason: undefined },
    label: "All changes saved",
  },
  {
    saveStatus: { saveState: "saving", failureReason: undefined },
    label: "Saving",
  },
  {
    saveStatus: { saveState: "saving", failureReason: "network" },
    label: "Saving",
  },
  {
    saveStatus: { saveState: "unsaved", failureReason: undefined },
    label: "Unsaved changes",
  },
];

const FAILURE_CASES: Array<{
  failureReason: MapSaveFailureReason;
  label: string;
  actionName: string | undefined;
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
    actionName: undefined,
  },
  {
    failureReason: "conflict",
    label:
      "Could not save: this map was changed somewhere else. Reload to see the latest version.",
    actionName: "Reload",
  },
  {
    failureReason: "permission",
    label: "Could not save: you do not have access to edit this map.",
    actionName: undefined,
  },
];

function _renderIndicator(
  props: Partial<ComponentProps<typeof SaveStateIndicator>>,
): void {
  render(
    <SaveStateIndicator
      saveStatus={{ saveState: "saved", failureReason: undefined }}
      onRetrySave={vi.fn()}
      onReloadMap={vi.fn()}
      {...props}
    />,
  );
}

function _renderFailure({
  failureReason,
  ...props
}: { failureReason: MapSaveFailureReason } & Partial<
  ComponentProps<typeof SaveStateIndicator>
>): void {
  _renderIndicator({
    saveStatus: { saveState: "failed", failureReason },
    ...props,
  });
}

describe("SaveStateIndicator", () => {
  it.each(SAVE_STATE_CASES)(
    "shows $label for a $saveStatus.saveState map without an alert interruption",
    ({ saveStatus, label }) => {
      _renderIndicator({ saveStatus });

      expect(screen.getByRole("status", { name: label })).toHaveTextContent(
        label,
      );
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    },
  );

  it.each(SAVE_STATE_CASES)(
    "offers no recovery action while showing $label",
    ({ saveStatus }) => {
      _renderIndicator({ saveStatus });

      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    },
  );

  it.each(FAILURE_CASES)(
    "explains a $failureReason failure without an alert interruption",
    ({ failureReason, label }) => {
      _renderFailure({ failureReason });

      expect(screen.getByRole("status", { name: label })).toHaveTextContent(
        label,
      );
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    },
  );

  it.each(FAILURE_CASES)(
    "offers $actionName as the only action after a $failureReason failure",
    ({ failureReason, actionName }) => {
      _renderFailure({ failureReason });

      const buttonNames = screen
        .queryAllByRole("button")
        .map(prop("textContent"));
      expect(buttonNames).toEqual(actionName ? [actionName] : []);
    },
  );

  it("retries the save when Try again is clicked after a network failure", () => {
    const onRetrySave = vi.fn();
    const onReloadMap = vi.fn();
    _renderFailure({ failureReason: "network", onRetrySave, onReloadMap });

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(onRetrySave).toHaveBeenCalledTimes(1);
    expect(onReloadMap).not.toHaveBeenCalled();
  });

  it("reloads the map when Reload is clicked after a conflict", () => {
    const onRetrySave = vi.fn();
    const onReloadMap = vi.fn();
    _renderFailure({ failureReason: "conflict", onRetrySave, onReloadMap });

    fireEvent.click(screen.getByRole("button", { name: "Reload" }));

    expect(onReloadMap).toHaveBeenCalledTimes(1);
    expect(onRetrySave).not.toHaveBeenCalled();
  });
});
