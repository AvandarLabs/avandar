import type { Workspace } from "$/models/Workspace/Workspace";

/** Machine-readable reason a workspace authorization was refused. */
export type WorkspaceMembershipDeniedCode =
  | "not-authenticated"
  | "principal-mismatch"
  | "workspace-mismatch"
  | "not-a-member";

function _buildDenialMessage(
  options: Readonly<{
    code: WorkspaceMembershipDeniedCode;
    workspaceId: Workspace.Id;
  }>,
): string {
  switch (options.code) {
    case "not-authenticated":
      return "Cannot authorize workspace access because no user is authenticated.";
    case "principal-mismatch":
      return "Cannot authorize workspace access because the requested user is not the authenticated user.";
    case "workspace-mismatch":
      return "Cannot authorize workspace access because the grant belongs to another workspace.";
    case "not-a-member":
      return `Cannot use workspace ${options.workspaceId} because the user is not a member of it.`;
  }
}

/**
 * Thrown when `assertWorkspaceMembership` refuses a caller or when
 * `WorkspaceQuerySession` rejects a grant scoped to another session.
 *
 * Callers can use `code` to distinguish a principal or workspace mismatch
 * from refused membership. A failed membership read propagates its original
 * fetch error.
 */
export class WorkspaceMembershipDeniedError extends Error {
  /** Which authorization condition failed. */
  readonly code: WorkspaceMembershipDeniedCode;

  /** The workspace the caller was refused access to. */
  readonly workspaceId: Workspace.Id;

  /** Creates a denial that names the workspace but never the principal. */
  constructor(
    options: Readonly<{
      code: WorkspaceMembershipDeniedCode;
      workspaceId: Workspace.Id;
    }>,
  ) {
    super(_buildDenialMessage(options));
    this.name = "WorkspaceMembershipDeniedError";
    this.code = options.code;
    this.workspaceId = options.workspaceId;
  }
}
