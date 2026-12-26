/* oxlint-disable typescript/no-namespace */
import type { UserId, UserRead } from "$/models/User/User.types.ts";

/** User available to user callers. */
export namespace User {
  /** Public type for t. */
  export type T = UserRead;
  /** Public type for ID. */
  export type Id = UserId;
}
