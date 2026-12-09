/* oxlint-disable typescript/no-namespace */
import type {
  WorkspaceInviteId,
  WorkspaceInviteModel,
} from "$/models/WorkspaceInvite/WorkspaceInvite.types.ts";

export { WorkspaceInviteParsers } from "$/models/WorkspaceInvite/WorkspaceInviteParsers.ts";

/** Workspace invite available to workspace invite callers. */
export namespace WorkspaceInvite {
  /** Public type for t. */
  export type T<K extends keyof WorkspaceInviteModel = "Read"> =
    WorkspaceInviteModel[K];
  /** Public type for ID. */
  export type Id = WorkspaceInviteId;
}
