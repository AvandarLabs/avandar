import type { UUID } from "@avandar/utils";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import type { Merge } from "type-fest";

/** Public type for user ID. */
export type UserId = UUID<"User">;

/** Public type for user read. */
export type UserRead = Merge<
  SupabaseUser,
  {
    id: UserId;
    email: string;
  }
>;
