import { i18n, setupI18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { I18nProvider } from "@lingui/react";
import { cleanup, fireEvent } from "@testing-library/react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { JOB_TYPE_TITLES } from "@/hooks/jobs/useBackgroundJobProgressText/useBackgroundJobProgressText";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { render, screen } from "@/test-utils";
import { JobProgressPanel } from "./JobProgressPanel";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { I18n } from "@lingui/core";

const REMOTE_JOB_ID =
  "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id;
const TEST_SCOPE: JobScope = {
  platform: "web",
  userId: "11111111-1111-4111-8111-111111111111",
};

function _renderPanel(i18nInstance: I18n = i18n): void {
  render(
    <I18nProvider i18n={i18nInstance}>
      <JobProgressPanel />
    </I18nProvider>,
  );
}

describe("JobProgressPanel", () => {
  afterEach(() => {
    cleanup();
    JobProgressStore.getAllJobs().forEach(({ id }) => {
      JobProgressStore.finishJob(id);
    });
  });

  it("shows a job started after mount, its progress, and hides it once finished", () => {
    _renderPanel();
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
    _renderPanel();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("renders one indicator per live job, each labeled", () => {
    JobProgressStore.startJob("Refreshing Facility records");
    JobProgressStore.startJob("Uploading dataset");

    _renderPanel();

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

    _renderPanel();

    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "50",
    );
  });

  it("shows a dismissible error panel for a failed job", () => {
    const jobId = JobProgressStore.startJob("Uploading dataset");
    JobProgressStore.failJob(jobId, "Network error");

    _renderPanel();

    expect(screen.getByText("Network error")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /dismiss/i }));

    expect(JobProgressStore.getJob(jobId)).toBeUndefined();
  });

  it("renders Cancel for an eligible active background entry and invokes onCancel", () => {
    const cancel = vi.fn();
    JobProgressStore.putBackgroundJob(undefined, {
      status: "determinate",
      label: "stale-label",
      current: 2,
      total: 4,
      onCancel: cancel,
      background: {
        scope: TEST_SCOPE,
        jobId: REMOTE_JOB_ID,
        copy: {
          jobType: "geocode_dataset",
          phase: { kind: "running", current: 2, total: 4 },
        },
      },
    });

    _renderPanel();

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

  it("omits Cancel when cancellation is already pending", () => {
    JobProgressStore.putBackgroundJob(undefined, {
      status: "indeterminate",
      label: "Finding locations",
      onCancel: vi.fn(),
      background: {
        scope: TEST_SCOPE,
        jobId: REMOTE_JOB_ID,
        copy: { jobType: "geocode_dataset", phase: { kind: "cancelling" } },
      },
    });

    _renderPanel();

    expect(screen.getByText("Cancelling…")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /cancel finding/i }),
    ).toBeNull();
  });

  it("omits Cancel for an active background entry when no cancel handler is provided", () => {
    JobProgressStore.putBackgroundJob(undefined, {
      status: "determinate",
      label: "Finding locations",
      current: 1,
      total: 4,
      background: {
        scope: TEST_SCOPE,
        jobId: REMOTE_JOB_ID,
        copy: {
          jobType: "geocode_dataset",
          phase: { kind: "running", current: 1, total: 4 },
        },
      },
    });

    _renderPanel();

    expect(
      screen.getByText("This keeps going if you close the tab."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /cancel/i })).toBeNull();
  });

  it("renders a done background entry as polite status with Dismiss and re-translates on locale change", () => {
    const titleId = JOB_TYPE_TITLES.geocode_dataset.id;
    const finishedId = msg`Finished.`.id;
    const testI18n = setupI18n({
      locale: "en",
      messages: {
        en: {},
        es: {
          [titleId]: "Buscando ubicaciones",
          [finishedId]: "Terminado.",
        },
      },
    });

    const jobId = JobProgressStore.putBackgroundJob(undefined, {
      status: "done",
      label: "Stale English Title",
      message: "Stale English Body",
      background: {
        scope: TEST_SCOPE,
        jobId: REMOTE_JOB_ID,
        copy: { jobType: "geocode_dataset", phase: { kind: "finished" } },
      },
    });

    _renderPanel(testI18n);

    const status = screen.getByRole("status", { name: "Finding locations" });
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText("Finished.")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /cancel finding/i }),
    ).toBeNull();

    act(() => {
      testI18n.activate("es");
    });

    expect(screen.getByText("Buscando ubicaciones")).toBeInTheDocument();
    expect(screen.getByText("Terminado.")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /dismiss bus/i }),
    );
    expect(JobProgressStore.getJob(jobId)).toBeUndefined();
  });

  it("renders a failed background entry as an alert with Dismiss and no banned terms", () => {
    const jobId = JobProgressStore.putBackgroundJob(undefined, {
      status: "error",
      label: "private-sentinel",
      message: "private-sentinel",
      background: {
        scope: TEST_SCOPE,
        jobId: REMOTE_JOB_ID,
        copy: {
          jobType: "geocode_dataset",
          phase: { kind: "failed", errorCode: "provider_unavailable" },
        },
      },
    });

    _renderPanel();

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

  it("renders indeterminate bar for zero total and bounded percent for out-of-range totals", () => {
    const zeroTotalId = JobProgressStore.putBackgroundJob(undefined, {
      status: "determinate",
      label: "Finding locations",
      current: 0,
      total: 0,
      background: {
        scope: TEST_SCOPE,
        jobId: REMOTE_JOB_ID,
        copy: {
          jobType: "geocode_dataset",
          phase: { kind: "running", current: 0, total: 0 },
        },
      },
    });

    _renderPanel();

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
          scope: TEST_SCOPE,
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

  it("renders inline owner-bound feedback inside the active indicator", () => {
    JobProgressStore.putBackgroundJob(undefined, {
      status: "indeterminate",
      label: "Finding locations",
      background: {
        scope: TEST_SCOPE,
        jobId: REMOTE_JOB_ID,
        copy: { jobType: "geocode_dataset", phase: { kind: "waiting" } },
        feedback: "refused",
      },
    });

    _renderPanel();

    expect(screen.getByText("Waiting to start…")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Could not cancel. You do not have permission to cancel this run.",
      ),
    ).toBeInTheDocument();
  });
});
