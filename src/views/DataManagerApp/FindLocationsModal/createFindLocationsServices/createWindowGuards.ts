/** What stops a call of an open Find locations window. */
import { isDesktopHost } from "$/platform/waitForPlatform/waitForPlatform";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import { isJobTicketCurrent } from "@/lib/jobs/isJobTicketCurrent";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { QueryClient } from "@tanstack/react-query";

/** The dataset, person and lifetime of one open Find locations window. */
export type WindowContext = Readonly<{
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;

  /** The ready session the window was opened in. */
  ticket: Readonly<JobTicket>;

  /** Aborts when the window closes. */
  signal: AbortSignal;
  queryClient: QueryClient;
}>;

/** What a call is for, which must be what the window was opened for. */
type CallTarget = Readonly<{
  datasetId?: Dataset.Id;
  workspaceId?: Workspace.Id;
}>;

/** A request, and what stops it besides the end of access. */
type GuardedOperation<Result> = Readonly<{
  signals: readonly AbortSignal[];

  /** Receives a signal that aborts when access ends, too. */
  operation: (signal: AbortSignal) => Promise<Result>;
}>;

/** The checks each call of an open window goes through. */
export type WindowGuards = Readonly<{
  /** Throws unless the window is open and was opened for `target`. */
  assertOpenFor: (target: CallTarget) => void;

  /** Also throws on the desktop or once access ended. Use before a send. */
  assertCanSend: (target: CallTarget) => void;

  /**
   * Whether the window is still open and access still holds. Pass it to a
   * call that waits before it sends, so the answer is the one at that time.
   */
  canStillSend: () => boolean;

  /** `_runWithAccess` for the access the window was opened with. */
  runWithAccess: <Result>(options: GuardedOperation<Result>) => Promise<Result>;
}>;

/** The error of a call made once access ended. */
export function createAccessEndedError(): Error {
  return new Error("The session or access to the dataset ended");
}

function _assertAccess(hasAccess: () => boolean): void {
  if (!hasAccess()) {
    throw createAccessEndedError();
  }
}

/**
 * Returns a check of whether the person who opened the window is still signed
 * in and has had access to its dataset ever since.
 */
function _createAccessCheck(context: WindowContext): () => boolean {
  const { datasetId, ticket, workspaceId } = context;
  const getToken = () => {
    return LocationReadScopeGuard.getToken({ workspaceId, datasetId });
  };
  const openingToken = getToken();
  return () => {
    return (
      openingToken !== undefined &&
      getToken() === openingToken &&
      isJobTicketCurrent(ticket)
    );
  };
}

/**
 * Runs `operation`, and rejects as soon as access ends or one of `signals`
 * aborts, so a late answer is never shown to anyone.
 */
async function _runWithAccess<Result>(
  options: GuardedOperation<Result> & Readonly<{ hasAccess: () => boolean }>,
): Promise<Result> {
  const { hasAccess, operation, signals } = options;
  _assertAccess(hasAccess);
  const accessEnd = new AbortController();
  const stopOnceEnded = () => {
    if (!hasAccess()) {
      accessEnd.abort(createAccessEndedError());
    }
  };
  const unsubscribers = [
    JobSession.subscribe(stopOnceEnded, { passive: true }),
    LocationReadScope.subscribe(stopOnceEnded),
  ];
  const signal = AbortSignal.any([...signals, accessEnd.signal]);
  try {
    return await runUntilAborted({
      signal,
      operation: () => {
        return operation(signal);
      },
    });
  } finally {
    unsubscribers.forEach((unsubscribe) => {
      unsubscribe();
    });
  }
}

/** Builds the guards of one open window. */
export function createWindowGuards(context: WindowContext): WindowGuards {
  const hasAccess = _createAccessCheck(context);
  const assertOpenFor: WindowGuards["assertOpenFor"] = (target) => {
    context.signal.throwIfAborted();
    const { datasetId = context.datasetId, workspaceId = context.workspaceId } =
      target;
    if (
      datasetId !== context.datasetId ||
      workspaceId !== context.workspaceId
    ) {
      throw new Error("This window was opened for another dataset");
    }
  };
  return {
    assertOpenFor,
    assertCanSend: (target) => {
      assertOpenFor(target);
      // The desktop app cannot yet show the locations a run finds.
      if (isDesktopHost() || context.ticket.scope.platform === "desktop") {
        throw new Error("The desktop app cannot find locations");
      }
      _assertAccess(hasAccess);
    },
    canStillSend: () => {
      return !context.signal.aborted && hasAccess();
    },
    runWithAccess: (operationOptions) => {
      return _runWithAccess({ hasAccess, ...operationOptions });
    },
  };
}
