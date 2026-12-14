import type { GenericSeedData } from "scripts/SeedRunner";

/** Test user email available to seed callers. */
export const TEST_USER_EMAIL = "user@avandarlabs.com";
/** Test user password available to seed callers. */
export const TEST_USER_PASSWORD = "avandar";
/** Test workspace slug used by seed. */
export const TEST_WORKSPACE_SLUG = "avandar-labs";

const SEED_USERS = {
  primaryTestUser: TEST_USER_EMAIL,
  user1: "user@avandarlabs.com",
  user2: "user2@avandarlabs.com",
  williamFarr: "william.farr@avandarlabs.com",
} as const;

const WORKSPACE_SLUGS = {
  primaryTestWorkspace: TEST_WORKSPACE_SLUG,
  myNonprofit: "my-nonprofit",
} as const;

/** Seed data available to seed callers. */
export const SeedData = {
  users: [
    {
      email: SEED_USERS.primaryTestUser,
      password: TEST_USER_PASSWORD,
    },
    {
      email: SEED_USERS.user2,
      password: TEST_USER_PASSWORD,
    },
    {
      email: SEED_USERS.williamFarr,
      password: TEST_USER_PASSWORD,
    },
  ],
  workspaces: [
    {
      owner: {
        email: SEED_USERS.primaryTestUser,
        fullName: "John Snow",
        displayName: "John Snow",
        role: "admin",
      },
      name: "Avandar Labs",
      slug: WORKSPACE_SLUGS.primaryTestWorkspace,
      otherMembers: [
        {
          email: SEED_USERS.williamFarr,
          fullName: "William Farr",
          displayName: "William Farr",
          role: "member",
        },
      ],
    },
    {
      owner: {
        email: SEED_USERS.user2,
        fullName: "Mary Eliza Mahoney",
        displayName: "Mary Mahoney",
      },
      name: "My Nonprofit",
      slug: WORKSPACE_SLUGS.myNonprofit,
      otherMembers: [],
    },
  ],
} as const satisfies GenericSeedData;

/** Public type for t seed data. */
export type TSeedData = typeof SeedData;
