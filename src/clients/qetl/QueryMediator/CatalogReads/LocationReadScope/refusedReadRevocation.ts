import { GoogleDriveError } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveError";
import { getRefusedReadStatusFromError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import { runWithAuthorizingLocationQuery } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryScopeRecords";
import {
  advanceSessionGeneration,
  getDatasetEpoch,
  revokeDatasetScope,
  scopeState,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import { isTicketCurrent } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeTicketHelpers";
import { isOutdatedRefusal } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/outdatedRefusals";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { LocationAuthDeniedStatus } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import type {
  LocationReadScopeTicket,
  RefusableReadOptions,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";
import type { RefusableAccess } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/outdatedRefusals";
import type { Query } from "@tanstack/react-query";

/** The session a read began in, and each dataset's epoch at that time. */
type StartingAccess = Readonly<{
  sessionGeneration: number;
  userId: User.Id | undefined;
  epochByDatasetId: ReadonlyMap<Dataset.Id, number>;
}>;

type RefusableAttemptOptions<Data> = Pick<
  RefusableReadOptions<Data>,
  "getQuery" | "getRequest" | "read"
> &
  Readonly<{
    isSecondAttempt: boolean;
    startingAccess: StartingAccess;
    ticket: LocationReadScopeTicket | undefined;
  }>;

/** Ends the access `error` proves lost and tells what it left undecided. */
type RefusalJudge = (
  options: Readonly<{ error: unknown; query?: Query }>,
) => Readonly<{ hasEndedAccess: boolean; isUndecided: boolean }>;

/**
 * The status of an error that refuses the caller's own access. Google refusing
 * the grant a sheet is read with says nothing about that access, whatever HTTP
 * status it came with. Decided here because a read may contain others, as
 * compiling a map contains its layers' queries.
 */
function _getRefusedStatus(
  error: unknown,
): LocationAuthDeniedStatus | undefined {
  return error instanceof GoogleDriveError
    ? undefined
    : getRefusedReadStatusFromError(error);
}

function _getCurrentAccess(datasetIds: readonly Dataset.Id[]): StartingAccess {
  return {
    sessionGeneration: scopeState.sessionGeneration,
    userId: scopeState.authenticatedUserId,
    epochByDatasetId: new Map(
      datasetIds.map((datasetId) => {
        return [datasetId, getDatasetEpoch(datasetId)] as const;
      }),
    ),
  };
}

function _getTicketAccess(ticket: LocationReadScopeTicket): StartingAccess {
  return {
    sessionGeneration: ticket.sessionGeneration,
    userId: ticket.userId,
    epochByDatasetId: new Map([[ticket.datasetId, ticket.datasetEpoch]]),
  };
}

function _isSessionHeld(startingAccess: StartingAccess): boolean {
  const { sessionGeneration, userId } = startingAccess;
  const { authenticatedUserId, isSignedOut } = scopeState;
  return (
    !isSignedOut &&
    scopeState.sessionGeneration === sessionGeneration &&
    (userId === undefined ||
      authenticatedUserId === undefined ||
      authenticatedUserId === userId)
  );
}

/** The datasets whose own access has not changed since the read began. */
function _getHeldDatasetIds(startingAccess: StartingAccess): Dataset.Id[] {
  if (!_isSessionHeld(startingAccess)) {
    return [];
  }
  const { epochByDatasetId } = startingAccess;
  return [...epochByDatasetId.keys()].filter((datasetId) => {
    return getDatasetEpoch(datasetId) === epochByDatasetId.get(datasetId);
  });
}

/**
 * Captures the session and dataset epochs a read starts under and returns a
 * check of whether they all still hold. Used to withhold what a read with no
 * ticket returns. Which access a refusal ends is judged one dataset at a time.
 */
export function captureCurrentScopeCheck(
  datasetIds: readonly Dataset.Id[],
): () => boolean {
  const startingAccess = _getCurrentAccess(datasetIds);
  return () => {
    return (
      _isSessionHeld(startingAccess) &&
      _getHeldDatasetIds(startingAccess).length ===
        startingAccess.epochByDatasetId.size
    );
  };
}

/**
 * The access a refusal is about that is still held since the read began: the
 * session for HTTP 401, and the datasets the read named for HTTP 403. Each is
 * judged by its own changes, so one that ended never shields another.
 */
function _getRefusedAccess(
  options: Readonly<{ error: unknown; startingAccess: StartingAccess }>,
): readonly RefusableAccess[] {
  const { error, startingAccess } = options;
  const status = _getRefusedStatus(error);
  if (status === undefined) {
    return [];
  }
  if (status === 403) {
    return _getHeldDatasetIds(startingAccess);
  }
  return _isSessionHeld(startingAccess) ? ["session"] : [];
}

function _revokeAccess(access: RefusableAccess): void {
  if (access === "session") {
    advanceSessionGeneration({
      reason: "revoke",
      invalidateAuthAndColumns: false,
      preserveAuthorizingDenial: true,
    });
    return;
  }
  revokeDatasetScope({
    datasetId: access,
    reason: "revoke",
    preserveAuthorizingDenial: true,
  });
}

function _endAccess(
  options: Readonly<{
    lostAccess: readonly RefusableAccess[];
    query: Query | undefined;
  }>,
): void {
  const { lostAccess, query } = options;
  if (lostAccess.length === 0) {
    return;
  }
  void runWithAuthorizingLocationQuery({
    query,
    run: () => {
      lostAccess.forEach(_revokeAccess);
      return Promise.resolve();
    },
  });
}

/**
 * Notes the token a request is sent with and returns the judge of its refusal.
 * Access granted again since the request was sent is undecided, unless this is
 * the second attempt, whose refusal is always final.
 */
function _createRefusalJudge(
  options: Readonly<{
    isSecondAttempt: boolean;
    startingAccess: StartingAccess;
  }>,
): RefusalJudge {
  const { isSecondAttempt, startingAccess } = options;
  const { tokenRefreshCount } = scopeState;
  return ({ error, query }) => {
    const hasTokenRefreshed =
      scopeState.tokenRefreshCount !== tokenRefreshCount;
    const refusedAccess = _getRefusedAccess({ error, startingAccess });
    const undecidedAccess = refusedAccess.filter((access) => {
      return (
        !isSecondAttempt &&
        isOutdatedRefusal({ access, error, hasTokenRefreshed })
      );
    });
    const lostAccess = refusedAccess.filter((access) => {
      return !undecidedAccess.includes(access);
    });
    _endAccess({ lostAccess, query });
    return {
      hasEndedAccess: lostAccess.length > 0,
      isUndecided: undecidedAccess.length > 0,
    };
  };
}

async function _attemptRead<Data>(
  options: RefusableAttemptOptions<Data>,
): Promise<Data> {
  const { getQuery, getRequest, read, ticket } = options;
  const judgeRefusal = _createRefusalJudge(options);
  const judgeUnansweredRequest = () => {
    void getRequest?.()?.catch((error: unknown) => {
      judgeRefusal({ error });
    });
  };
  try {
    const data = await read();
    judgeUnansweredRequest();
    return data;
  } catch (error) {
    if (_getRefusedStatus(error) === undefined) {
      judgeUnansweredRequest();
      throw error;
    }
    const { hasEndedAccess, isUndecided } = judgeRefusal({
      error,
      query: getQuery?.(),
    });
    // A read cannot be sent again under a ticket that is no longer current.
    const canAskAgain = ticket === undefined || isTicketCurrent(ticket);
    if (!isUndecided || !canAskAgain) {
      throw error;
    }
    const data = await _attemptRead({ ...options, isSecondAttempt: true });
    if (hasEndedAccess) {
      throw error;
    }
    return data;
  }
}

/**
 * Runs a read and ends the access it proves lost if the server refuses it: the
 * whole session on HTTP 401, or every dataset it named on HTTP 403, since the
 * refusal does not say which of them it was for. The failure is rethrown. A
 * `GoogleDriveError` ends nothing, since Google refused its own grant and not
 * the caller.
 *
 * Only access that is still the access the read began under ends. A 401 is
 * judged by the session alone, and a 403 by the session and each dataset on
 * its own, so a dataset whose access already changed keeps its newer access
 * while the others the read named lose theirs.
 *
 * The Supabase client refreshes an expired token before it sends a request, so
 * a refusal is normally final at once. When it answers a request sent before
 * that access was granted again or before the token was refreshed, the read
 * runs once more, and a second refusal is final whatever changed meanwhile.
 *
 * Every server read that authorizes, plans, or loads a workspace query, address
 * collection, or publish goes through it. A read that names no dataset, such as
 * the workspace list, passes the datasets it is made for.
 */
export function runRefusableRead<Data>(
  options: RefusableReadOptions<Data>,
): Promise<Data> {
  return _attemptRead({
    getQuery: options.getQuery,
    getRequest: options.getRequest,
    isSecondAttempt: false,
    read: options.read,
    startingAccess:
      options.ticket === undefined
        ? _getCurrentAccess(options.datasetIds)
        : _getTicketAccess(options.ticket),
    ticket: options.ticket,
  });
}
