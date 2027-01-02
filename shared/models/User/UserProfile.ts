/* oxlint-disable typescript/no-namespace */
import type {
  UserProfileId,
  UserProfileRead,
  UserProfileWithRole,
  WorkspaceMemberProfile,
  MembershipId as WorkspaceMembershipId,
} from "$/models/User/UserProfile.types.ts";

/** User profile available to user callers. */
export namespace UserProfile {
  /** Public type for t. */
  export type T = UserProfileRead;
  /** Public type for ID. */
  export type Id = UserProfileId;
  /** Public type for membership ID. */
  export type MembershipId = WorkspaceMembershipId;
  /** Public type for with role. */
  export type WithRole = UserProfileWithRole;
  /** A member of a workspace, with their role and groups there. */
  export type WorkspaceMember = WorkspaceMemberProfile;
}
