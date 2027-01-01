import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { RunFailureCallout } from "@/views/DataManagerApp/FindLocationsModal/RunStep/RunFailureCallout/RunFailureCallout";
import type { RunStartFailure } from "@/views/DataManagerApp/FindLocationsModal/RunStep/useStartLocationsRun";

function _renderCallout({
  failure,
  isCheckingRunningJobs = false,
}: {
  failure: RunStartFailure;
  isCheckingRunningJobs?: boolean;
}) {
  const onCheckRunningJobs = vi.fn();
  render(
    <RunFailureCallout
      failure={failure}
      startLabel="Find 12 locations"
      isCheckingRunningJobs={isCheckingRunningJobs}
      onCheckRunningJobs={onCheckRunningJobs}
    />,
  );
  return { onCheckRunningJobs, alert: screen.getByRole("alert") };
}

describe("RunFailureCallout", () => {
  it.each([
    {
      failure: { kind: "dataset_editor_required" },
      title: "You can no longer edit this dataset",
      advice: "Ask a workspace admin for edit access",
    },
    {
      failure: { kind: "no_binding" },
      title: "The address settings are missing",
      advice: "Go back, check your choices, and agree again.",
    },
    {
      failure: { kind: "chains_invalid" },
      title: "These addresses cannot be sent",
      advice: "Go back and choose fewer columns",
    },
    {
      failure: { kind: "too_many_addresses" },
      title: "These addresses cannot be sent",
      advice: "One run looks up at most 10,000 addresses.",
    },
    {
      failure: { kind: "already_running" },
      title: "Already finding locations",
      advice: "When it finishes, open this window again",
    },
    {
      failure: { kind: "geocoding_settings_changed" },
      title: "The address settings changed",
      advice: "Go back, check your choices, and agree again.",
    },
    {
      failure: { kind: "geocoding_reconciliation_required" },
      title: "An earlier run is still being checked",
      advice: "Try again later",
    },
    {
      failure: { kind: "session_refreshed" },
      title: "The run did not start",
      advice: "Select Find 12 locations again.",
    },
    {
      failure: { kind: "not_set_up" },
      title: "Finding locations is not set up on this server",
      advice: "Ask the person who runs this server to set it up",
    },
    {
      failure: { kind: "column_removed" },
      title: "The dataset changed",
      advice: "Go back and choose the columns again.",
    },
    {
      failure: { kind: "columns_unread" },
      title: "The run did not start",
      advice:
        "Check your internet connection, then select Find 12 locations again.",
    },
  ] as const)(
    "says what happened and what to do for $failure.kind",
    ({ failure, title, advice }) => {
      const { alert } = _renderCallout({ failure });

      expect(alert).toHaveTextContent(title);
      expect(alert).toHaveTextContent(advice);
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    },
  );

  it("does not ask for a sign-in when the session was renewed", () => {
    const { alert } = _renderCallout({
      failure: { kind: "session_refreshed" },
    });

    expect(alert).not.toHaveTextContent(/sign/i);
  });

  it.each([
    {
      remainingLookups: 12,
      expected:
        "Your workspace has 12 lookups left this month, not counting those set aside for other runs. Select Find 12 locations to find the addresses shared by the most rows.",
    },
    {
      remainingLookups: 0,
      expected:
        "Your workspace has no lookups left this month, not counting those set aside for other runs. Close this window, then try again when those runs finish or next month.",
    },
    {
      remainingLookups: undefined,
      expected:
        "Your workspace does not have enough lookups left this month for this run. Close this window, then try again when any other runs finish or next month.",
    },
  ])(
    "gives advice that fits $remainingLookups lookups left",
    ({ remainingLookups, expected }) => {
      const { alert } = _renderCallout({
        failure: {
          kind: "allowance_exceeded",
          remainingLookups,
        },
      });

      expect(alert).toHaveTextContent("Not enough lookups left");
      expect(alert).toHaveTextContent(expected);
    },
  );

  describe("when the run may have started", () => {
    it.each([true, false])(
      "never says it did not start, with the running jobs read: %s",
      (didRefreshRunningJobs) => {
        const { alert } = _renderCallout({
          failure: {
            kind: "unknown",
            didRefreshRunningJobs,
          },
        });

        expect(alert).toHaveTextContent(
          "We could not confirm that the run started",
        );
        expect(alert).toHaveTextContent("It may have started");
        expect(alert).not.toHaveTextContent(/did not start|could not start/i);
      },
    );

    it("says where to look once the running jobs were read", () => {
      const { alert } = _renderCallout({
        failure: {
          kind: "unknown",
          didRefreshRunningJobs: true,
        },
      });

      expect(alert).toHaveTextContent(
        "its progress shows at the bottom left of the page, behind this window",
      );
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("offers to check again until the running jobs were read", () => {
      const { onCheckRunningJobs } = _renderCallout({
        failure: {
          kind: "unknown",
          didRefreshRunningJobs: false,
        },
      });

      fireEvent.click(screen.getByRole("button", { name: "Check again" }));

      expect(onCheckRunningJobs).toHaveBeenCalledTimes(1);
    });
  });
});
