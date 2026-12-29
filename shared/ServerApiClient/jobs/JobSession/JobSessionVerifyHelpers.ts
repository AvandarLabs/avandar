import { JobSessionPlatformHelpers } from "$/ServerApiClient/jobs/JobSession/JobSessionPlatformHelpers.ts";
import type { DesktopSession } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type {
  DesktopJobScope,
  JobSessionVerifyContext,
  WebJobScope,
  WebSessionReadResult,
  WebSessionRefreshResult,
} from "$/ServerApiClient/jobs/JobSession/JobSession.types.ts";

function _makeWebScope(
  context: Readonly<JobSessionVerifyContext>,
): WebJobScope {
  const current = context.getCurrentSnapshot().scope;
  if (
    current?.platform === "web" &&
    current.userId === context.expectedUserId &&
    !context.needsFreshGeneration()
  ) {
    return current;
  }
  return Object.freeze({
    platform: "web",
    userId: context.expectedUserId,
    generation: context.nextLocalGeneration(),
  });
}

function _makeDesktopScope(options: {
  context: Readonly<JobSessionVerifyContext>;
  mainGeneration: number;
}): DesktopJobScope {
  const { context, mainGeneration } = options;
  const current = context.getCurrentSnapshot().scope;
  if (
    current?.platform === "desktop" &&
    current.userId === context.expectedUserId &&
    current.mainGeneration === mainGeneration &&
    !context.needsFreshGeneration()
  ) {
    return current;
  }
  return Object.freeze({
    platform: "desktop",
    userId: context.expectedUserId,
    generation: context.nextLocalGeneration(),
    mainGeneration,
  });
}

function _failMatchingOwnerOrKeepChecking(
  context: Readonly<JobSessionVerifyContext>,
): void {
  const currentScope = context.getCurrentSnapshot().scope;
  if (
    currentScope !== undefined &&
    currentScope.userId === context.expectedUserId
  ) {
    context.commitSuspended(currentScope);
    return;
  }
  context.keepChecking();
}

async function _recoverSuspendedWebTicket(options: {
  context: Readonly<JobSessionVerifyContext>;
  scope: WebJobScope;
  revision: number;
}): Promise<void> {
  const { context, scope, revision } = options;
  if (!context.canForceRefresh() || !context.deps.isOnline()) {
    return;
  }
  context.beginForcedRefresh();
  let refreshed: WebSessionRefreshResult;
  try {
    refreshed = await context.deps.refreshWebSession(
      Object.freeze({ scope, revision }),
    );
  } catch {
    refreshed = { kind: "failed" as const };
  }
  if (!context.isEpochCurrent()) {
    return;
  }
  if (refreshed.kind === "signedOut") {
    context.commitSignedOut();
    return;
  }
  if (
    refreshed.kind === "session" &&
    refreshed.userId === context.expectedUserId &&
    refreshed.expiresAt > context.deps.now() &&
    context.deps.isOnline()
  ) {
    context.commitReady(scope);
    return;
  }
  context.commitSuspended(scope);
}

async function _applyWebSessionRead(options: {
  context: Readonly<JobSessionVerifyContext>;
  read: WebSessionReadResult;
}): Promise<void> {
  const { context, read } = options;
  if (read.kind === "signedOut") {
    context.commitSignedOut();
    return;
  }
  if (read.kind === "failed" || read.userId !== context.expectedUserId) {
    _failMatchingOwnerOrKeepChecking(context);
    return;
  }
  const scope = _makeWebScope(context);
  if (read.expiresAt > context.deps.now() && context.deps.isOnline()) {
    context.commitReady(scope);
    return;
  }
  context.commitSuspended(scope);
  if (!context.isEpochCurrent()) {
    return;
  }
  const suspendedSnap = context.getCurrentSnapshot();
  if (
    suspendedSnap.scope?.platform === "web" &&
    context.canForceRefresh() &&
    context.deps.isOnline()
  ) {
    await _recoverSuspendedWebTicket({
      context,
      scope: suspendedSnap.scope,
      revision: suspendedSnap.revision,
    });
  }
}

async function _verifyWebSession(
  context: Readonly<JobSessionVerifyContext>,
): Promise<void> {
  const snap = context.getCurrentSnapshot();
  if (
    snap.state === "suspended" &&
    snap.scope?.platform === "web" &&
    snap.scope.userId === context.expectedUserId &&
    context.requiresForcedRefresh()
  ) {
    await _recoverSuspendedWebTicket({
      context,
      scope: snap.scope,
      revision: snap.revision,
    });
    return;
  }
  const read = await context.deps.readWebSession();
  if (!context.isEpochCurrent()) {
    return;
  }
  await _applyWebSessionRead({ context, read });
}

function _applyRecoveredDesktopSession(options: {
  context: Readonly<JobSessionVerifyContext>;
  scope: DesktopJobScope;
  recovered: DesktopSession;
}): void {
  const { context, scope, recovered } = options;
  if (recovered.kind === "signedOut") {
    context.commitSignedOut();
    return;
  }
  if (
    recovered.kind === "session" &&
    recovered.mode === "online" &&
    recovered.owner.userId === context.expectedUserId &&
    recovered.expiresAt > context.deps.now() &&
    context.deps.isOnline()
  ) {
    const nextScope =
      recovered.owner.generation === scope.mainGeneration
        ? scope
        : _makeDesktopScope({
            context,
            mainGeneration: recovered.owner.generation,
          });
    context.commitReady(nextScope);
    return;
  }
  context.commitSuspended(scope);
}

async function _recoverDesktopOwner(options: {
  context: Readonly<JobSessionVerifyContext>;
  scope: DesktopJobScope;
}): Promise<void> {
  const { context, scope } = options;
  const snap = context.getCurrentSnapshot();
  const alreadySuspended =
    snap.state === "suspended" &&
    snap.scope !== undefined &&
    JobSessionPlatformHelpers.isSameScope(snap.scope, scope);
  if (!alreadySuspended) {
    context.commitSuspended(scope);
    if (!context.isEpochCurrent() || !context.canForceRefresh()) {
      return;
    }
  }
  context.beginForcedRefresh();
  let recovered: DesktopSession;
  try {
    recovered = await context.deps.callDesktopSession(
      {
        kind: "recover",
        owner: { userId: scope.userId, generation: scope.mainGeneration },
      },
      context.signal,
    );
  } catch {
    if (context.isEpochCurrent()) {
      context.commitSuspended(scope);
    }
    return;
  }
  if (!context.isEpochCurrent()) {
    return;
  }
  _applyRecoveredDesktopSession({ context, scope, recovered });
}

function _needsDesktopRecovery(options: {
  context: Readonly<JobSessionVerifyContext>;
  inspected: Extract<DesktopSession, { kind: "session" }>;
}): boolean {
  const { context, inspected } = options;
  if (
    inspected.mode !== "online" ||
    inspected.expiresAt <= context.deps.now()
  ) {
    return true;
  }
  const snap = context.getCurrentSnapshot();
  const sameMainScope =
    snap.scope?.platform === "desktop" &&
    snap.scope.userId === context.expectedUserId &&
    snap.scope.mainGeneration === inspected.owner.generation &&
    !context.needsFreshGeneration();
  return (
    sameMainScope &&
    snap.state === "suspended" &&
    context.requiresForcedRefresh()
  );
}

async function _applyInspectedDesktopSession(options: {
  context: Readonly<JobSessionVerifyContext>;
  inspected: DesktopSession;
}): Promise<void> {
  const { context, inspected } = options;
  if (inspected.kind === "signedOut") {
    context.commitSignedOut();
    return;
  }
  if (
    inspected.kind === "transition" ||
    inspected.kind === "unavailable" ||
    inspected.owner.userId !== context.expectedUserId
  ) {
    _failMatchingOwnerOrKeepChecking(context);
    return;
  }
  const scope = _makeDesktopScope({
    context,
    mainGeneration: inspected.owner.generation,
  });
  if (
    !_needsDesktopRecovery({ context, inspected }) &&
    context.deps.isOnline()
  ) {
    context.commitReady(scope);
    return;
  }
  if (!context.canForceRefresh() || !context.deps.isOnline()) {
    context.commitSuspended(scope);
    return;
  }
  await _recoverDesktopOwner({ context, scope });
}

async function _verifyDesktopSession(
  context: Readonly<JobSessionVerifyContext>,
): Promise<void> {
  let inspected: DesktopSession;
  try {
    inspected = await context.deps.callDesktopSession(
      { kind: "inspect" },
      context.signal,
    );
  } catch {
    if (context.isEpochCurrent()) {
      _failMatchingOwnerOrKeepChecking(context);
    }
    return;
  }
  if (!context.isEpochCurrent()) {
    return;
  }
  await _applyInspectedDesktopSession({ context, inspected });
}

/**
 * Platform-specific session verification and guarded forced-refresh routines
 * called by `JobSession` after platform readiness is confirmed.
 */
export const JobSessionVerifyHelpers = {
  /** Verifies or recovers an authenticated web session for `JobSession`. */
  verifyWebSession: _verifyWebSession,
  /** Verifies or recovers a Bun-main desktop session for `JobSession`. */
  verifyDesktopSession: _verifyDesktopSession,
};
