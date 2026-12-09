import type { User } from "$/models/User/User";
import type { Database } from "$/types/database.types";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Shared scripts util configuration. */
export const ScriptsUtil = {
  /**
   * Creates a new user in the Supabase database.
   *
   * @param user - The user to create.
   * @returns The created user.
   */
  async createUser(
    user: { email: string; password: string },
    dbClient: SupabaseClient<Database>,
  ): Promise<User.T> {
    const { data, error } = await dbClient.auth.signUp({
      email: user.email,
      password: user.password,
    });

    if (error) {
      console.error("Error creating user:", error.message);
      throw error;
    }

    if (!data.user) {
      throw new Error(
        "There was no supabase error, but the user still failed to create.",
      );
    }

    console.log("User created:", {
      id: data.user.id,
      email: data.user.email,
    });

    return data.user as User.T;
  },
};
