/**
 * Rendering, accessibility, localization, progress bar, cancel/dismiss, and
 * inline feedback tests for `JobProgressPanel`.
 */
import { setupI18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { cleanup, fireEvent } from "@testing-library/react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { JOB_TYPE_TITLES } from "@/hooks/jobs/useBackgroundJobProgressText/useBackgroundJobProgressText";
import { messages as enMessages } from "@/i18n/locales/en/messages";
import { messages as esMessages } from "@/i18n/locales/es/messages";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { screen } from "@/test-utils";
import {
  activateWebJobSession,
  putDoneBackgroundEntry,
  putRunningBackgroundEntry,
  REMOTE_JOB_ID,
  renderJobProgressPanel,
} from "./JobProgressPanel.fixtures";

describe("JobProgressPanel rendering", () => {
  afterEach(() => {
    cleanup();
    WatchedBackgroundJobsStore.__resetForTests();
    JobSession.__resetForTests();
    JobProgressStore.getAllJobs().forEach(({ id }) => {
      JobProgressStore.finishJob(id);
    });
  });

  it("shows a job started after mount, its progress, and hides it once finished", () => {
    renderJobProgressPanel();
    let jobId: ReturnType<typeof JobProgressStore.startJob>;

    act(() => {
      jobId = JobProgressStore.startJob("Syncing dataset online");
    });
    expect(screen.getByText("Syncing dataset online")).toBeInTheDocument();

    act(() => {
      JobProgressStore.updateJob(jobId, {
        status: "determinate",
        label: "Syncing dataset online",
        current: 4,
        total: 4,
      });
    });
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "100",
    );

    act(() => {
      JobProgressStore.finishJob(jobId);
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("renders nothing when no job is live", () => {
    renderJobProgressPanel();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("renders one indicator per live job, each labeled", () => {
    JobProgressStore.startJob("Refreshing Facility records");
    JobProgressStore.startJob("Uploading dataset");

    renderJobProgressPanel();

    expect(screen.getByText("Refreshing Facility records")).toBeInTheDocument();
    expect(screen.getByText("Uploading dataset")).toBeInTheDocument();
    expect(screen.getAllByRole("status")).toHaveLength(2);
  });

  it("shows a determinate progress bar with the job's current/total", () => {
    const jobId = JobProgressStore.startJob("Refreshing Facility records");
    JobProgressStore.updateJob(jobId, {
      status: "determinate",
      label: "Refreshing Facility records",
      current: 2,
      total: 4,
    });

    renderJobProgressPanel();

    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "50",
    );
  });

  it("shows a dismissible error panel for a failed job", () => {
    const jobId = JobProgressStore.startJob("Uploading dataset");
    JobProgressStore.failJob(jobId, "Network error");

    renderJobProgressPanel();

    expect(screen.getByText("Network error")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /dismiss/i }));
    expect(JobProgressStore.getJob(jobId)).toBeUndefined();
  });

  it("renders Cancel for an eligible active background entry and invokes onCancel", async () => {
    const scope = await activateWebJobSession();
    const cancel = vi.fn();
    putRunningBackgroundEntry({
      scope,
      current: 2,
      total: 4,
      onCancel: cancel,
    });

    renderJobProgressPanel();

    const indicator = screen.getByRole("status", {
      name: "Finding locations",
    });
    expect(indicator).toHaveAttribute("aria-live", "polite");
    expect(
      screen.getByText("This keeps going if you close the tab."),
    ).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "50",
    );
    expect(
      screen.queryByRole("button", { name: /dismiss/i }),
    ).not.toBeInTheDocument();

    const cancelButton = screen.getByRole("button", {
      name: "Cancel Finding locations",
    });
    expect(cancelButton).toHaveTextContent("Cancel");
    fireEvent.click(cancelButton);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("omits Cancel when cancellation is already pending", async () => {
    const scope = await activateWebJobSession();
    JobProgressStore.putBackgroundJob(undefined, {
      status: "indeterminate",
      label: "Finding locations",
      onCancel: vi.fn(),
      background: {
        scope,
        jobId: REMOTE_JOB_ID,
        copy: { jobType: "geocode_dataset", phase: { kind: "cancelling" } },
      },
    });

    renderJobProgressPanel();

    expect(screen.getByText("Cancelling…")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /cancel finding/i }),
    ).toBeNull();
  });

  it("omits Cancel for an active background entry when no cancel handler is provided", async () => {
    const scope = await activateWebJobSession();
    putRunningBackgroundEntry({ scope, current: 1, total: 4 });

    renderJobProgressPanel();

    expect(
      screen.getByText("This keeps going if you close the tab."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /cancel/i })).toBeNull();
  });

  it("renders a done background entry as polite status with Dismiss and re-translates on locale change", async () => {
    const scope = await activateWebJobSession();
    const titleId = JOB_TYPE_TITLES.geocode_dataset.id;
    const finishedId = msg`Finished.`.id;
    const testI18n = setupI18n({
      locale: "en",
      messages: {
        en: enMessages,
        es: {
          ...esMessages,
          [titleId]: "Buscando ubicaciones",
          [finishedId]: "Terminado.",
        },
      },
    });

    const jobId = putDoneBackgroundEntry({ scope, jobId: REMOTE_JOB_ID });
    const localErrorId = JobProgressStore.startJob("Uploading dataset");
    JobProgressStore.failJob(localErrorId, "Network error");
    const failedBgId = JobProgressStore.putBackgroundJob(undefined, {
      status: "error",
      label: "Finding locations",
      message: "Failed",
      background: {
        scope,
        jobId: REMOTE_JOB_ID,
        copy: {
          jobType: "geocode_dataset",
          phase: { kind: "failed", errorCode: "provider_unavailable" },
        },
      },
    });
    renderJobProgressPanel(testI18n);

    const status = screen.getByRole("status", { name: "Finding locations" });
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText("Finished.")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /cancel finding/i }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Dismiss Uploading dataset" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Dismiss Finding locations" }),
    ).toHaveLength(2);

    act(() => {
      testI18n.activate("es");
    });

    expect(screen.getAllByText("Buscando ubicaciones")).toHaveLength(2);
    expect(screen.getByText("Terminado.")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Descartar Uploading dataset" }),
    ).toBeInTheDocument();

    const spanishBgDismissButtons = screen.getAllByRole("button", {
      name: "Descartar Buscando ubicaciones",
    });
    expect(spanishBgDismissButtons).toHaveLength(2);
    fireEvent.click(spanishBgDismissButtons[0]!);
    expect(JobProgressStore.getJob(jobId)).toBeUndefined();
    expect(JobProgressStore.getJob(failedBgId)).toBeDefined();
  });

  it("renders a failed background entry as an alert with Dismiss and no banned terms", async () => {
    const scope = await activateWebJobSession();
    const jobId = JobProgressStore.putBackgroundJob(undefined, {
      status: "error",
      label: "private-sentinel",
      message: "private-sentinel",
      background: {
        scope,
        jobId: REMOTE_JOB_ID,
        copy: {
          jobType: "geocode_dataset",
          phase: { kind: "failed", errorCode: "provider_unavailable" },
        },
      },
    });

    renderJobProgressPanel();

    const alert = screen.getByRole("alert", { name: "Finding locations" });
    expect(alert).not.toHaveAttribute("aria-live");
    expect(
      screen.getByText(
        "The outside service that finds locations did not answer. Locations found so far are kept. Try again later.",
      ),
    ).toBeInTheDocument();
    expect(alert.textContent ?? "").not.toMatch(
      /job|geocod|provider|binding|private-sentinel/i,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss Finding locations" }),
    );
    expect(JobProgressStore.getJob(jobId)).toBeUndefined();
  });

  it("renders indeterminate bar for zero total and bounded percent for out-of-range totals", async () => {
    const scope = await activateWebJobSession();
    const zeroTotalId = putRunningBackgroundEntry({
      scope,
      current: 0,
      total: 0,
    });

    renderJobProgressPanel();

    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "100",
    );

    act(() => {
      JobProgressStore.putBackgroundJob(zeroTotalId, {
        status: "determinate",
        label: "Finding locations",
        current: 15,
        total: 10,
        background: {
          scope,
          jobId: REMOTE_JOB_ID,
          copy: {
            jobType: "geocode_dataset",
            phase: { kind: "running", current: 15, total: 10 },
          },
        },
      });
    });

    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "100",
    );
  });

  it("renders inline owner-bound feedback inside the active indicator", async () => {
    const scope = await activateWebJobSession();
    JobProgressStore.putBackgroundJob(undefined, {
      status: "indeterminate",
      label: "Finding locations",
      background: {
        scope,
        jobId: REMOTE_JOB_ID,
        copy: { jobType: "geocode_dataset", phase: { kind: "waiting" } },
        feedback: "refused",
      },
    });

    renderJobProgressPanel();

    expect(screen.getByText("Waiting to start…")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Could not cancel. You do not have permission to cancel this run.",
      ),
    ).toBeInTheDocument();
  });

  it("subscribes passively to JobSession so mounting the panel alone does not arm recovery timers", async () => {
    vi.useFakeTimers();
    try {
      await activateWebJobSession();
      renderJobProgressPanel();

      const ready = JobSession.getSnapshot();
      act(() => {
        JobSession.suspend({
          scope: ready.scope!,
          revision: ready.revision,
        });
      });

      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
