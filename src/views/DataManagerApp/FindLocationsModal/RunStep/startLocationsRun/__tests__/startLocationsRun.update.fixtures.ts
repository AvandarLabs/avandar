import { vi } from "vitest";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { ConsentAuditEntry } from "@/models/privacy/ConsentAuditEntry/ConsentAuditEntry";
import type { FindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { RunStartOutcome } from "@/views/DataManagerApp/FindLocationsModal/RunStep/startLocationsRun/startLocationsRun";

/** The fake server's answer to each request a run sends. */
type FakeJobServer = Record<
  "start" | "wake" | "cancel" | "read",
  ReturnType<typeof vi.fn<() => Promise<Response>>>
>;

type PageModules = Awaited<ReturnType<typeof _importPageModules>>;
type WebSessionReply = {
  data: { session: ReturnType<PageModules["makeWebAbortSession"]> };
  error: null;
};

/** One freshly opened page, as `loadRunTestPage` returns it. */
export type RunTestPage = PageModules & {
  server: FakeJobServer;
  services: FindLocationsServices;
  ticket: JobTicket;

  /** Stops the window's requests, as closing it does. */
  closeWindow: () => void;

  /** Makes the next session read hang until the returned function runs. */
  holdNextSessionRead: () => () => void;

  /** Makes every session read hang until the returned function runs. */
  holdSessionReads: () => () => void;

  /** Presses "Find locations" once. */
  start: () => Promise<RunStartOutcome>;

  /** Lists every consent entry saved in the browser. */
  readConsentEntries: () => Promise<ConsentAuditEntry.T[]>;

  /** Makes the server answer that the run has `status`. */
  setRunStatus: (status: BackgroundJob.T["status"]) => void;
};

/**
 * Loads anew every module a run touches, as opening the app does. They all
 * come from one load, because the reload holds are kept in module state.
 */
async function _importPageModules() {
  vi.resetModules();
  const [update, uploads, run, jobs, session, webJobs, flow, consent, dexie] =
    await Promise.all([
      import("@/lib/offline/AppUpdateWait/AppUpdateWait"),
      import("@/lib/offline/UploadsInProgress/UploadsInProgress"),
      import("@/views/DataManagerApp/FindLocationsModal/RunStep/startLocationsRun/startLocationsRun"),
      import("@/clients/jobs/BackgroundJobClient/BackgroundJobClient"),
      import("$/ServerApiClient/jobs/JobSession/JobSession"),
      import("@/hooks/jobs/useBackgroundJob/__tests__/useBackgroundJob.webAbort.fixtures"),
      import("@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.fixtures"),
      import("@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient"),
      import("@/db/dexie/AvaDexie"),
    ]);
  return {
    AppUpdateWait: update.AppUpdateWait,
    UploadsInProgress: uploads.UploadsInProgress,
    startLocationsRun: run.startLocationsRun,
    forJobSession: jobs.forJobSession,
    JobSession: session.JobSession,
    configureWebAbortTransport: webJobs.configureWebAbortTransport,
    makeWebAbortSession: webJobs.makeWebAbortSession,
    flow,
    ConsentAuditEntryClient: consent.ConsentAuditEntryClient,
    AvaDexie: dexie.AvaDexie,
  };
}

function _createFakeJobServer(jobId: BackgroundJob.Id): FakeJobServer {
  const accept = async () => {
    return new Response(null, { status: 204 });
  };
  return {
    start: vi.fn(async () => {
      return Response.json(jobId);
    }),
    wake: vi.fn(accept),
    cancel: vi.fn(accept),
    read: vi.fn(async () => {
      return Response.json([]);
    }),
  };
}

/** Signs the test person in and sends their job requests to `server`. */
async function _signIn(options: {
  modules: PageModules;
  server: FakeJobServer;
  getWebSession: () => Promise<WebSessionReply>;
}): Promise<JobTicket> {
  const { modules, server, getWebSession } = options;
  const { JobSession, flow } = modules;
  modules.configureWebAbortTransport({
    userId: flow.TEST_USER_ID,
    getWebSession,
    fetchImpl: async (input) => {
      const url = String(input);
      if (url.includes("/rpc/rpc_background_jobs__start_geocode_dataset")) {
        return server.start();
      }
      if (url.includes("/rpc/rpc_background_jobs__cancel")) {
        return server.cancel();
      }
      return url.includes("/jobs/wake") ? server.wake() : server.read();
    },
  });
  JobSession.observe("SIGNED_IN", flow.TEST_USER_ID);
  await JobSession.recheck();
  const { scope, revision } = JobSession.getSnapshot();
  if (scope === undefined) {
    throw new Error("Expected a signed-in job session");
  }
  return { scope, revision };
}

/** The app's real scoped requests and browser log behind the flow's calls. */
function _createSessionServices(options: {
  modules: PageModules;
  ticket: JobTicket;
  windowSignal: AbortSignal;
}): FindLocationsServices {
  const { modules, ticket, windowSignal } = options;
  const { ConsentAuditEntryClient, flow, forJobSession } = modules;
  const jobs = forJobSession(ticket, windowSignal);
  const getLimitedJobs = (signal: AbortSignal) => {
    return forJobSession(ticket, AbortSignal.any([windowSignal, signal]));
  };
  return flow.createFakeServices({
    startRun: jobs.startGeocodeDataset,
    wake: ({ signal }) => {
      return getLimitedJobs(signal).wake();
    },
    cancelRun: jobs.cancel,
    isRunCancelled: async ({ jobId, signal }) => {
      const job = await getLimitedJobs(signal).getById({ jobId });
      return job?.status === "cancelled";
    },
    refreshRunningJobs: async ({ signal }) => {
      await getLimitedJobs(signal).getUnfinishedForCurrentUser();
    },
    recordConsent: async ({ workspaceId, userId, addressCount }) => {
      await ConsentAuditEntryClient.recordConsentDecision({
        workspaceId,
        userId,
        context: "find_locations",
        decision: "approved",
        mode: "clean",
        detectedPii: [],
        detectedBias: [],
        valueCount: addressCount,
        isMedical: false,
      });
    },
  });
}

/** What a test does on the page: press, read the log, and set the server. */
function _createPageActions(options: {
  modules: PageModules;
  server: FakeJobServer;
  services: FindLocationsServices;
}): Pick<RunTestPage, "start" | "readConsentEntries" | "setRunStatus"> {
  const { modules, server, services } = options;
  const { ConsentAuditEntryClient, flow } = modules;
  const { expectedBinding } = flow.makeAgreedRunSummary();
  return {
    start: () => {
      return modules.startLocationsRun({
        services,
        datasetId: flow.TEST_DATASET_ID,
        workspaceId: flow.TEST_WORKSPACE_ID,
        userId: flow.TEST_USER_ID,
        chains: flow.TEST_CHAINS,
        expectedBinding,
      });
    },
    readConsentEntries: () => {
      return ConsentAuditEntryClient.listConsentLog({ sinceTimestamp: 0 });
    },
    setRunStatus: (status) => {
      server.read.mockImplementation(async () => {
        return Response.json([
          createBackgroundJobFixture({
            id: flow.TEST_JOB_ID,
            created_by: flow.TEST_USER_ID,
            dataset_id: flow.TEST_DATASET_ID,
            workspace_id: flow.TEST_WORKSPACE_ID,
            status,
          }),
        ]);
      });
    },
  };
}

/** Makes reads of the web session hang, one or all, until released. */
function _createSessionGates(options: {
  getWebSession: ReturnType<typeof vi.fn<() => Promise<WebSessionReply>>>;
  sessionReply: WebSessionReply;
}): Pick<RunTestPage, "holdNextSessionRead" | "holdSessionReads"> {
  const { getWebSession, sessionReply } = options;
  return {
    holdNextSessionRead: () => {
      const gate = Promise.withResolvers<WebSessionReply>();
      getWebSession.mockReturnValueOnce(gate.promise);
      return () => {
        gate.resolve(sessionReply);
      };
    },
    holdSessionReads: () => {
      const gate = Promise.withResolvers<WebSessionReply>();
      getWebSession.mockReturnValue(gate.promise);
      return () => {
        gate.resolve(sessionReply);
      };
    },
  };
}

/**
 * Opens a page with a signed-in person whose job requests go through the
 * app's real scoped client to a fake server, and whose consent entries go
 * through the real client to the browser's database. Used only by the
 * automatic reload tests of `startLocationsRun`.
 */
export async function loadRunTestPage(): Promise<RunTestPage> {
  const modules = await _importPageModules();
  const { flow } = modules;
  const server = _createFakeJobServer(flow.TEST_JOB_ID);
  const session = modules.makeWebAbortSession({
    userId: flow.TEST_USER_ID,
    token: "test-token",
  });
  const sessionReply: WebSessionReply = { data: { session }, error: null };
  const getWebSession = vi.fn(async () => {
    return sessionReply;
  });
  const ticket = await _signIn({ modules, server, getWebSession });
  const controller = new AbortController();
  const services = _createSessionServices({
    modules,
    ticket,
    windowSignal: controller.signal,
  });
  return {
    ...modules,
    ..._createPageActions({ modules, server, services }),
    server,
    services,
    ticket,
    ..._createSessionGates({ getWebSession, sessionReply }),
    closeWindow: () => {
      controller.abort();
    },
  };
}
