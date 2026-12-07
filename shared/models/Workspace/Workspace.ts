/* oxlint-disable typescript/no-namespace */
import type {
  WorkspaceId,
  WorkspaceRole,
  WorkspaceWithSubscription,
} from "$/models/Workspace/Workspace.types.ts";
import type { WorkspaceModel } from "$/models/Workspace/WorkspaceParsers.ts";

export { WorkspaceParsers } from "$/models/Workspace/WorkspaceParsers.ts";

/** Workspace available to workspace callers. */
export namespace Workspace {
  /** Public type for t. */
  export type T<K extends keyof WorkspaceModel = "Read"> = WorkspaceModel[K];
  /** Public type for ID. */
  export type Id = WorkspaceId;
  /** Public type for role. */
  export type Role = WorkspaceRole;
  /** Public type for with subscription. */
  export type WithSubscription = WorkspaceWithSubscription;
}
