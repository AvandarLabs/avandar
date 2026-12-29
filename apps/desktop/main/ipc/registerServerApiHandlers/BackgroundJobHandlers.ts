import { BackgroundJobContracts } from "../../../../../shared/platform/ipc/contracts/BackgroundJobContracts";
import { BackgroundJobWire } from "../../../../../shared/platform/ipc/contracts/BackgroundJobWire";
import { JobHttp } from "../../../../../shared/ServerApiClient/jobs/JobHttp/JobHttp";
import { BackgroundJobAuthHelpers } from "./BackgroundJobAuthHelpers";
import { BackgroundJobBypassGuards } from "./BackgroundJobBypassGuards";
import type {
  DesktopSession,
  JobOp,
  JobReply,
  Owner,
} from "../../../../../shared/platform/ipc/contracts/BackgroundJobContracts";
import type { IpcServer } from "../createIpcServer/createIpcServer";
import type { JobAuth } from "../registerAuthHandlers/registerAuthHandlers";
import type { BackgroundJobAuthContext } from "./BackgroundJobAuthHelpers";

/**
 * Registration options for {@link BackgroundJobHandlers.register}, combining
 * the target `IpcServer` with shared auth and transport state.
 */
export type RegisterBackgroundJobHandlersOptions = BackgroundJobAuthContext & {
  server: IpcServer;
};

function _sendWithOwnerFence(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
    op: JobOp;
    accessToken: string;
  }>,
): Promise<JobReply> {
  const { context, owner, op, accessToken } = options;
  return JobHttp.send({
    op,
    userId: owner.userId,
    accessToken,
    supabaseUrl: context.supabaseUrl,
    supabaseAnonKey: context.supabaseAnonKey,
    fetchImpl: context.fetchImpl,
    isCurrent: () => {
      return (
        BackgroundJobAuthHelpers.inspectOwnerSession({ context, owner })
          .kind === "online"
      );
    },
  });
}

async function _retryUnauthorizedExecute(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
    op: JobOp;
    rejectedToken: string;
  }>,
): Promise<JobReply> {
  const { context, owner, op, rejectedToken } = options;
  const retry = await BackgroundJobAuthHelpers.getRetryTokenAfter401({
    context,
    owner,
    rejectedToken,
  });
  if (retry.kind === "failure") {
    return retry.reply;
  }
  const retryReply = await _sendWithOwnerFence({
    context,
    owner,
    op,
    accessToken: retry.accessToken,
  });
  if (
    retryReply.kind === "failure" &&
    retryReply.reason === "http" &&
    retryReply.status === 401
  ) {
    context.jobAuth.suspend(owner, retry.accessToken);
    return BackgroundJobAuthHelpers.sessionOrStaleReply({
      context,
      owner,
      status: 401,
    });
  }
  return BackgroundJobAuthHelpers.finalizeExecuteReply({
    context,
    owner,
    reply: retryReply,
  });
}

async function _runSessionRequest(
  options: Readonly<{ jobAuth: Readonly<JobAuth>; rawRequest: unknown }>,
): Promise<DesktopSession> {
  try {
    const request = BackgroundJobWire.parseSessionRequest(options.rawRequest);
    if (request === undefined) {
      return { kind: "unavailable" };
    }
    if (request.kind === "inspect") {
      return BackgroundJobWire.parseDesktopSession(options.jobAuth.snapshot());
    }
    const current = options.jobAuth.snapshot();
    if (
      current.kind === "session" &&
      current.owner.userId === request.owner.userId &&
      current.owner.generation === request.owner.generation
    ) {
      await options.jobAuth.refresh(request.owner);
    }
    return BackgroundJobWire.parseDesktopSession(options.jobAuth.snapshot());
  } catch {
    return { kind: "unavailable" };
  }
}

async function _executeValidatedRequest(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    owner: Readonly<Owner>;
    op: JobOp;
  }>,
): Promise<JobReply> {
  const { context, owner, op } = options;
  const initial = await BackgroundJobAuthHelpers.getInitialToken({
    context,
    owner,
  });
  if (initial.kind === "failure") {
    return initial.reply;
  }
  const firstReply = await _sendWithOwnerFence({
    context,
    owner,
    op,
    accessToken: initial.accessToken,
  });
  if (
    firstReply.kind === "failure" &&
    firstReply.reason === "http" &&
    firstReply.status === 401
  ) {
    return await _retryUnauthorizedExecute({
      context,
      owner,
      op,
      rejectedToken: initial.accessToken,
    });
  }
  return BackgroundJobAuthHelpers.finalizeExecuteReply({
    context,
    owner,
    reply: firstReply,
  });
}

async function _runExecuteRequest(
  options: Readonly<{
    context: Readonly<BackgroundJobAuthContext>;
    rawRequest: unknown;
  }>,
): Promise<JobReply> {
  const { context, rawRequest } = options;
  try {
    const request = BackgroundJobWire.parseExecuteRequest(rawRequest);
    if (request === undefined) {
      return { kind: "failure", reason: "invalid", status: 0, data: null };
    }
    return await _executeValidatedRequest({
      context,
      owner: request.owner,
      op: request.op,
    });
  } catch {
    return { kind: "failure", reason: "invalid", status: 0, data: null };
  }
}

function _register(
  options: Readonly<RegisterBackgroundJobHandlersOptions>,
): void {
  const { server, ...context } = options;
  server.handle(BackgroundJobContracts.session, (rawRequest) => {
    return _runSessionRequest({ jobAuth: context.jobAuth, rawRequest });
  });
  server.handle(BackgroundJobContracts.execute, (rawRequest) => {
    return _runExecuteRequest({ context, rawRequest });
  });
}

/**
 * Main-process IPC handlers and generic-channel bypass guards for desktop
 * background job operations. Registered by `registerServerApiHandlers`.
 */
export const BackgroundJobHandlers = {
  /** Registers `backgroundJobs.session` and `backgroundJobs.execute`. */
  register: _register,

  /**
   * Returns whether `name` targets a background job RPC blocked on generic IPC.
   */
  isBlockedGenericRpc: BackgroundJobBypassGuards.isBlockedGenericRpc,

  /** Returns whether a generic edge route targets `/functions/v1/jobs/*`. */
  isBlockedGenericEdgeRoute:
    BackgroundJobBypassGuards.isBlockedGenericEdgeRoute,
};
