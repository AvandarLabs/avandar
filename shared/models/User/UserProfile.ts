/* oxlint-disable typescript/no-namespace */
import type {
  UserProfileId,
  UserProfileRead,
  UserProfileWithRole,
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
}
