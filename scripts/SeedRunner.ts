import { promiseMap, promiseMapSequential } from "@avandar/utils";
import { ScriptsUtil } from "scripts/ScriptsUtil";
import { createSupabaseAdminClient } from "$/db/supabase/createSupabaseAdminClient";
import type { User } from "$/models/User/User";
import type { Database } from "$/types/database.types";
import type { SupabaseClient } from "@supabase/supabase-js";

export type SeedHelpers = {
  getUserByEmail: (email: string) => User.T;
};

export type GenericSeedData = {
  [key: string]: unknown;
  users: ReadonlyArray<{ email: string; password: string }>;
};

type SeedJobFn<Data extends GenericSeedData> = (context: {
  data: Data;
  dbClient: SupabaseClient<Database>;
  helpers: SeedHelpers;
}) => Promise<void> | void;

export type GenericSeedJob<Data extends GenericSeedData> = {
  name: string;
  jobFn: SeedJobFn<Data>;
};

export type SeedRunnerConfig<Data extends GenericSeedData> = {
  data: Data;
  jobs: ReadonlyArray<GenericSeedJob<Data>>;
};

export type SeedRunnerInstance = Readonly<{
  createUsers: () => Promise<void>;
  getUserByEmail: (email: string) => User.T;
  run: () => Promise<void>;
}>;

/**
 * Creates a runner for seed jobs. Tightly coupled to Supabase, creating a fresh
 * SupabaseAdminClient for each database operation to avoid auth state leakage.
 *
 * First creates the initial users (defined in `SEED_DATA.users`), then runs all
 * jobs defined in `SEED_JOBS`. Requires `SUPABASE_SERVICE_ROLE_KEY`.
 */
export function createSeedRunner<Data extends GenericSeedData>(
  config: SeedRunnerConfig<Data>,
): SeedRunnerInstance {
  const userLookup = new Map<string, User.T>();
  const jobs: Array<GenericSeedJob<Data>> = [...config.jobs];

  const getAdminClient = (): SupabaseClient<Database> => {
    return createSupabaseAdminClient();
  };

  const createUsers = async (): Promise<void> => {
    const users: User.T[] = await promiseMap(config.data.users, (user) => {
      return ScriptsUtil.createUser(user, getAdminClient());
    });
    users.forEach((user) => {
      if (user.email) {
        userLookup.set(user.email, user);
      } else {
        throw new Error("User was created without an email.");
      }
    });
  };

  const getUserByEmail = (email: string): User.T => {
    const user = userLookup.get(email);
    if (!user) {
      throw new Error(`Could not find user with email ${email}`);
    }
    return user;
  };

  const run = async (): Promise<void> => {
    console.log("Creating all seed users...");
    await createUsers();
    await promiseMapSequential(jobs, async (job) => {
      console.log("Running seed job: ", job.name);
      await job.jobFn({
        data: config.data,
        dbClient: getAdminClient(),
        helpers: { getUserByEmail },
      });
    });
  };

  return { createUsers, getUserByEmail, run };
}
