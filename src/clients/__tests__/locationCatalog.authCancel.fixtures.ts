/**
 * Shared test helpers for auth and column query cancellation integration tests:
 * two-attempt deferred handlers, stall-guarded promise racers, and mounted
 * `DatasetClient` `QueryObserver` helpers.
 */

import { QueryObserver } from "@tanstack/react-query";
import {
  CATALOG_DATASET_1,
  CATALOG_USER_A,
  CATALOG_USER_B,
  CATALOG_WORKSPACE_1,
  createDeferred,
} from "@/clients/__tests__/locationCatalog.fixtures";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Deferred } from "@/clients/__tests__/locationCatalog.fixtures";
import type { QueryClient } from "@tanstack/react-query";

/** Outcome of racing a promise against a short stall guard timer. */
export type RaceSettlement =
  | Readonly<{ outcome: "resolved"; value: unknown }>
  | Readonly<{ outcome: "rejected"; error: unknown }>
  | Readonly<{ outcome: "stalled" }>;

/** Transitions that cancel and idle active auth observers without restart. */
export type NonRestartTrigger =
  | "SIGNED_OUT"
  | "missing-identity"
  | "account-switch"
  | "revokeWorkspace";

/** Races `promise` against a 60ms timer so hangs report `"stalled"`. */
export function raceWithStallGuard(
  promise: Promise<unknown>,
): Promise<RaceSettlement> {
  return Promise.race<RaceSettlement>([
    promise.then(
      (value) => {
        return { outcome: "resolved", value };
      },
      (error) => {
        return { outcome: "rejected", error };
      },
    ),
    new Promise<RaceSettlement>((resolve) => {
      setTimeout(() => {
        resolve({ outcome: "stalled" });
      }, 60);
    }),
  ]);
}

/** Two-call async test handler backed by independent deferred promises. */
export type TwoAttemptDeferred<Result> = Readonly<{
  startedFirst: Deferred<void>;
  first: Deferred<Result>;
  startedSecond: Deferred<void>;
  second: Deferred<Result>;
  handler: () => Promise<Result>;
  resolveBoth: (value: Result) => void;
}>;

/** Creates a two-call async handler backed by independent deferred promises. */
export function createTwoAttemptDeferred<Result>(): TwoAttemptDeferred<Result> {
  const startedFirst = createDeferred<void>();
  const first = createDeferred<Result>();
  const startedSecond = createDeferred<void>();
  const second = createDeferred<Result>();
  let calls = 0;
  const handler = () => {
    calls += 1;
    if (calls === 1) {
      startedFirst.resolve();
      return first.promise;
    }
    startedSecond.resolve();
    return second.promise;
  };
  return {
    startedFirst,
    first,
    startedSecond,
    second,
    handler,
    resolveBoth: (value: Result) => {
      first.resolve(value);
      second.resolve(value);
    },
  };
}

/** Yields one macrotask tick so cancelled microtasks finish draining. */
export function flushMacrotask(): Promise<void> {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

/** Swallows expected rejection on a background test promise during cleanup. */
export function ignoreRejection(promise: Promise<unknown>): Promise<void> {
  return promise.then(
    () => {},
    () => {},
  );
}

/** Mounts a subscribed `DatasetClient` `QueryObserver` with reconnect off. */
export function mountDatasetObserver<Row>(
  options: Readonly<{
    queryClient: QueryClient;
    workspaceId: Workspace.Id;
    queryFn: () => Promise<Row[]>;
  }>,
): Readonly<{
  queryKey: readonly ["DatasetClient", "getAll", Workspace.Id];
  observer: QueryObserver<Row[]>;
  unsub: () => void;
}> {
  const queryKey = ["DatasetClient", "getAll", options.workspaceId] as const;
  const observer = new QueryObserver<Row[]>(options.queryClient, {
    queryKey,
    queryFn: options.queryFn,
    refetchOnReconnect: false,
  });
  const unsub = observer.subscribe(() => {});
  return { queryKey, observer, unsub };
}

/** Fires an auth or workspace revocation that must not restart queries. */
export function fireNonRestartTrigger(
  options: Readonly<{ kind: NonRestartTrigger; workspaceId: Workspace.Id }>,
): void {
  if (options.kind === "SIGNED_OUT") {
    LocationReadScope.onAuthChange("SIGNED_OUT", null);
  } else if (options.kind === "missing-identity") {
    LocationReadScope.onAuthChange("USER_UPDATED", "   ");
  } else if (options.kind === "account-switch") {
    LocationReadScope.onAuthChange("TOKEN_REFRESHED", CATALOG_USER_B);
  } else {
    LocationReadScope.revokeWorkspace(options.workspaceId);
  }
}

/** Triggers that clear location observers without auto-restarting fetches. */
export const NON_RESTART_LOCATION_TRIGGERS = [
  "SIGNED_OUT",
  "missing-identity",
  "account-switch",
  "post-signout-same-user",
  "initial-session",
  "sync-authenticated-user",
  "revoke-session",
  "revoke-dataset",
  "revoke-workspace",
] as const;

/** Union of location scope triggers that must never auto-restart observers. */
export type NonRestartLocationTrigger =
  (typeof NON_RESTART_LOCATION_TRIGGERS)[number];

/** Runs one non-restarting location revocation trigger on `queryClient`. */
export function fireNonRestartLocationTrigger(
  options: Readonly<{
    trigger: NonRestartLocationTrigger;
    queryClient: QueryClient;
  }>,
): void {
  const { trigger, queryClient } = options;
  if (trigger === "SIGNED_OUT") {
    LocationReadScope.onAuthChange("SIGNED_OUT", null);
  } else if (trigger === "missing-identity") {
    LocationReadScope.onAuthChange("USER_UPDATED", "   ");
  } else if (trigger === "account-switch") {
    LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_B);
  } else if (trigger === "post-signout-same-user") {
    LocationReadScope.onAuthChange("SIGNED_OUT", null);
    LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_A);
  } else if (trigger === "initial-session") {
    LocationReadScope.resetForTest();
    LocationReadScope.setDependenciesForTest({ queryClient });
    LocationReadScope.onAuthChange("INITIAL_SESSION", CATALOG_USER_A);
  } else if (trigger === "sync-authenticated-user") {
    LocationReadScope.onAuthChange("SIGNED_OUT", null);
    LocationReadScope.syncAuthenticatedUser(CATALOG_USER_A);
  } else if (trigger === "revoke-session") {
    LocationReadScope.revoke();
  } else if (trigger === "revoke-dataset") {
    LocationReadScope.revoke(CATALOG_DATASET_1);
  } else {
    LocationReadScope.revokeWorkspace(CATALOG_WORKSPACE_1);
  }
}
