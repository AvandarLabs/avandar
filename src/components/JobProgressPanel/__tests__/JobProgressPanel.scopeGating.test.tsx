/**
 * Render-time scope gating, stale-action suppression before effects run,
 * pause-state rendering, and account/session cleanup tests for
 * `JobProgressPanel`.
 */
import { i18n, setupI18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent } from "@testing-library/react";
import { act, useLayoutEffect } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import {
  BACKGROUND_JOB_FEEDBACK_MESSAGES,
  JOB_TYPE_TITLES,
} from "@/hooks/jobs/useBackgroundJobProgressText/useBackgroundJobProgressText";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { render, screen } from "@/test-utils";
import { JobProgressPanel } from "../JobProgressPanel";
import {
  activateDesktopJobSession,
  activateWebJobSession,
  OTHER_REMOTE_JOB_ID,
  putDoneBackgroundEntry,
  putRunningBackgroundEntry,
  REMOTE_JOB_ID,
  renderJobProgressPanel,
  TEST_SCOPE,
  TEST_USER_A,
  TEST_USER_B,
} from "./JobProgressPanel.fixtures";

type Props = {
  onLayout: () => void;
};

function RestoreLiveSnapshot({ onLayout }: Readonly<Props>): null {
  useLayoutEffect(() => {
    onLayout();
  }, [onLayout]);
  return null;
}

function _liveJobIds(): string[] {
  return JobProgressStore.getAllJobs().map(({ id }) => {
    return id;
  });
}

function _renderMarkupWithoutEffects(): string {
  return renderToStaticMarkup(
    <MantineProvider>
      <I18nProvider i18n={i18n}>
        <JobProgressPanel />
      </I18nProvider>
    </MantineProvider>,
  );
}

describe("JobProgressPanel scope gating", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    WatchedBackgroundJobsStore.__resetForTests();
    JobSession.__resetForTests();
    JobProgressStore.getAllJobs().forEach(({ id }) => {
      JobProgressStore.finishJob(id);
    });
  });

  it("suppresses mismatched-scope entries and stale actions synchronously before effects run", async () => {
    JobProgressStore.startJob("Uploading dataset");
    putRunningBackgroundEntry({ scope: TEST_SCOPE, onCancel: vi.fn() });

    await activateWebJobSession(TEST_USER_B);

    // renderToStaticMarkup runs only synchronous render with zero effects.
    const html = _renderMarkupWithoutEffects();
    expect(html).toContain("Uploading dataset");
    expect(html).not.toContain("Finding locations");
    expect(html).not.toContain("Cancel");
  });

  it("removes old scoped active and terminal entries on account change while keeping unrelated local jobs", async () => {
    const scopeA = await activateWebJobSession(TEST_USER_A);
    const uploadId = JobProgressStore.startJob("Uploading dataset");
    const unrelatedUpload = {
      id: uploadId,
      entry: JobProgressStore.getJob(uploadId)!,
    };

    putRunningBackgroundEntry({ scope: scopeA, onCancel: vi.fn() });
    putDoneBackgroundEntry({ scope: scopeA, jobId: OTHER_REMOTE_JOB_ID });

    renderJobProgressPanel();
    expect(screen.getAllByText("Finding locations")).toHaveLength(2);

    const clearScopeSpy = vi.spyOn(WatchedBackgroundJobsStore, "clearScope");
    await act(async () => {
      await activateWebJobSession(TEST_USER_B);
    });

    expect(clearScopeSpy).toHaveBeenCalledTimes(1);
    clearScopeSpy.mockRestore();
    expect(screen.queryByText("Finding locations")).toBeNull();
    expect(screen.getByText("Uploading dataset")).toBeInTheDocument();
    const entriesAfterAccountChange = JobProgressStore.getAllJobs();
    expect(entriesAfterAccountChange).toEqual([unrelatedUpload]);
  });

  it("removes old scoped entries on sign-out, same-user new generation, and desktop mainGeneration change", async () => {
    const webScope1 = await activateWebJobSession(TEST_USER_A);
    const uploadId = JobProgressStore.startJob("Uploading dataset");
    putRunningBackgroundEntry({ scope: webScope1, onCancel: vi.fn() });

    renderJobProgressPanel();
    expect(screen.getByText("Finding locations")).toBeInTheDocument();

    // Same user signing in again gets a fresh generation and clears old scope.
    await act(async () => {
      JobSession.beginTransition();
      await activateWebJobSession(TEST_USER_A);
    });
    expect(screen.queryByText("Finding locations")).toBeNull();
    expect(_liveJobIds()).toEqual([uploadId]);

    // Desktop mainGeneration rotation clears old desktop entries too.
    let desktopScope1 = webScope1;
    await act(async () => {
      desktopScope1 = await activateDesktopJobSession({
        userId: TEST_USER_A,
        mainGeneration: 1,
      });
    });
    act(() => {
      putDoneBackgroundEntry({ scope: desktopScope1, jobId: REMOTE_JOB_ID });
    });
    expect(screen.getByText("Finding locations")).toBeInTheDocument();

    await act(async () => {
      await activateDesktopJobSession({
        userId: TEST_USER_A,
        mainGeneration: 2,
      });
    });
    expect(screen.queryByText("Finding locations")).toBeNull();

    // Sign-out clears scoped entries while keeping unrelated local jobs.
    const desktopScope2 = JobSession.getSnapshot().scope!;
    act(() => {
      putRunningBackgroundEntry({
        scope: desktopScope2,
        jobId: OTHER_REMOTE_JOB_ID,
      });
    });
    expect(screen.getByText("Finding locations")).toBeInTheDocument();

    act(() => {
      JobSession.observe("SIGNED_OUT", undefined);
    });
    expect(screen.queryByText("Finding locations")).toBeNull();
    expect(_liveJobIds()).toEqual([uploadId]);
  });

  it("keeps same-owner confirmed data on pause with translated reason and no cancel action, then restores on resume", async () => {
    const scope = await activateWebJobSession(TEST_USER_A);
    const titleId = JOB_TYPE_TITLES.geocode_dataset.id;
    const refreshId = BACKGROUND_JOB_FEEDBACK_MESSAGES.refresh.id;
    const testI18n = setupI18n({
      locale: "en",
      messages: {
        en: {},
        es: {
          [titleId]: "Buscando ubicaciones",
          [refreshId]: "No se pudo actualizar el progreso.",
        },
      },
    });

    putRunningBackgroundEntry({
      scope,
      current: 3,
      total: 6,
      onCancel: vi.fn(),
    });

    renderJobProgressPanel(testI18n);
    expect(
      screen.getByRole("button", { name: "Cancel Finding locations" }),
    ).toBeInTheDocument();

    const readySnapshot = JobSession.getSnapshot();
    act(() => {
      JobSession.suspend({
        scope: readySnapshot.scope!,
        revision: readySnapshot.revision,
      });
    });

    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "50",
    );
    expect(
      screen.getByText(
        "Could not get the latest progress. Finding locations keeps going, and progress will try to update again in a few seconds.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /cancel/i }),
    ).not.toBeInTheDocument();

    act(() => {
      testI18n.activate("es");
    });
    expect(screen.getByText("Buscando ubicaciones")).toBeInTheDocument();
    expect(
      screen.getByText("No se pudo actualizar el progreso."),
    ).toBeInTheDocument();

    const pausedHtml = _renderMarkupWithoutEffects();
    expect(pausedHtml).toContain(
      "Could not get the latest progress. Finding locations keeps going, and progress will try to update again in a few seconds.",
    );
    expect(pausedHtml).not.toContain("Cancel");

    await act(async () => {
      await JobSession.recheck();
    });
    act(() => {
      testI18n.activate("en");
    });
    expect(
      screen.getByRole("button", { name: "Cancel Finding locations" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        "Could not get the latest progress. Finding locations keeps going, and progress will try to update again in a few seconds.",
      ),
    ).not.toBeInTheDocument();
  });

  it("keeps same-owner offline feedback on pause and lets dismissible terminal entries dismiss independently of polling", async () => {
    const scope = await activateWebJobSession(TEST_USER_A);

    putRunningBackgroundEntry({
      scope,
      onCancel: vi.fn(),
      feedback: "offline",
    });
    const doneLocalId = putDoneBackgroundEntry({
      scope,
      jobId: OTHER_REMOTE_JOB_ID,
    });

    renderJobProgressPanel();

    const readySnapshot = JobSession.getSnapshot();
    act(() => {
      JobSession.suspend({
        scope: readySnapshot.scope!,
        revision: readySnapshot.revision,
      });
    });

    expect(
      screen.getByText(
        "You are offline, so progress cannot update. Finding locations keeps going. Reconnect to the internet to see the latest progress.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /cancel/i })).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss Finding locations" }),
    );
    expect(JobProgressStore.getJob(doneLocalId)).toBeUndefined();
  });

  it("cleans up subsequent mismatched entries arriving during or after cleanup under the same session snapshot", async () => {
    await activateWebJobSession(TEST_USER_B);
    const uploadId = JobProgressStore.startJob("Uploading dataset");
    putRunningBackgroundEntry({ scope: TEST_SCOPE, jobId: REMOTE_JOB_ID });

    const originalClearScope = WatchedBackgroundJobsStore.clearScope;
    const clearScopeSpy = vi
      .spyOn(WatchedBackgroundJobsStore, "clearScope")
      .mockImplementationOnce((scope) => {
        originalClearScope(scope);
        // Simulate a second mismatched write landing before re-render settles.
        putDoneBackgroundEntry({
          scope: TEST_SCOPE,
          jobId: OTHER_REMOTE_JOB_ID,
        });
      });

    renderJobProgressPanel();

    expect(clearScopeSpy).toHaveBeenCalledTimes(2);
    expect(_liveJobIds()).toEqual([uploadId]);

    // A later mismatched entry under the same session snapshot is also cleared.
    act(() => {
      putDoneBackgroundEntry({ scope: TEST_SCOPE, jobId: REMOTE_JOB_ID });
    });
    expect(_liveJobIds()).toEqual([uploadId]);
  });

  it("preserves user B entries inserted before a prior render cleanup effect flushes", async () => {
    const scopeB = await activateWebJobSession(TEST_USER_B);
    const entryAId = putRunningBackgroundEntry({
      scope: TEST_SCOPE,
      jobId: REMOTE_JOB_ID,
    });
    WatchedBackgroundJobsStore.follow(scopeB, OTHER_REMOTE_JOB_ID);
    const entryBId = putRunningBackgroundEntry({
      scope: scopeB,
      jobId: OTHER_REMOTE_JOB_ID,
    });

    const staleSnapshot = Object.freeze({
      state: "checking" as const,
      revision: 0,
    });
    const snapshotSpy = vi
      .spyOn(JobSession, "getSnapshot")
      .mockReturnValue(staleSnapshot);

    render(
      <I18nProvider i18n={i18n}>
        <JobProgressPanel />
        <RestoreLiveSnapshot
          onLayout={() => {
            snapshotSpy.mockRestore();
          }}
        />
      </I18nProvider>,
    );

    expect(JobProgressStore.getJob(entryAId)).toBeUndefined();
    expect(JobProgressStore.getJob(entryBId)).toBeDefined();
    expect(WatchedBackgroundJobsStore.activeIds(scopeB)).toEqual([
      OTHER_REMOTE_JOB_ID,
    ]);
  });
});
