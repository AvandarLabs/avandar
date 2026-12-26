import { randomUUID } from "node:crypto";
import {
  addAccountLevelSignIn,
  addDashboardWithSnapshot,
  addDatasetWithUploadedFile,
  addMember,
  addSentInvite,
  addSubscription,
  addUserGroupMembership,
  cleanupFixtureUsers,
  connectLocalDatabase,
  countDailyActiveUsersOnFixtureDate,
  createFixtureUser,
  createLocalAdminClient,
  createOwnedWorkspace,
  getProfileId,
  USER_ID_COLUMNS,
} from "@ava-cli/UserCli/UserDeleteCli/__tests__/userDeleteFixtures";
import {
  findFilesLeft,
  findRowsLeftForUser,
  listUserForeignKeyColumns,
} from "@ava-cli/UserCli/UserDeleteCli/__tests__/userDeleteLeftoversHelpers";
import { createUserDeleteDependencies } from "@ava-cli/UserCli/UserDeleteCli/createUserDeleteDependencies/createUserDeleteDependencies";
import { runUserDelete } from "@ava-cli/UserCli/UserDeleteCli/runUserDelete/runUserDelete";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FixtureUser } from "@ava-cli/UserCli/UserDeleteCli/__tests__/userDeleteFixtures";
import type { Client } from "pg";

const admin = createLocalAdminClient();
const createdUsers: FixtureUser[] = [];
let db: Client;

beforeAll(async () => {
  db = await connectLocalDatabase();
});

afterAll(async () => {
  await db.end();
});

afterEach(async () => {
  await cleanupFixtureUsers({ admin, users: createdUsers.splice(0) });
});

async function _createUser(label: string): Promise<FixtureUser> {
  const user = await createFixtureUser({ admin, label });
  createdUsers.push(user);
  return user;
}

async function _deleteUser(
  options: Readonly<{ email: string; isDryRun?: boolean }>,
) {
  const revokedPolarSubscriptionIds: string[] = [];
  const printedLines: string[] = [];
  const exitCode = await runUserDelete({
    target: { kind: "email", email: options.email },
    isDryRun: options.isDryRun ?? false,
    isYes: true,
    dependencies: createUserDeleteDependencies({
      supabaseAdminClient: admin,
      revokePolarSubscription: async (polarSubscriptionId) => {
        revokedPolarSubscriptionIds.push(polarSubscriptionId);
      },
      hasPolarCredentials: () => {
        return true;
      },
      isInteractive: () => {
        return false;
      },
      confirm: () => {
        return Promise.reject(new Error("The suite never prompts."));
      },
      writeLines: (lines) => {
        printedLines.push(...lines);
      },
      envName: "development",
      apiUrl: process.env.SUPABASE_URL ?? "",
    }),
  });
  return {
    exitCode,
    revokedPolarSubscriptionIds,
    printedText: printedLines.join("\n"),
  };
}

function _rowsLeft(user: FixtureUser): Promise<string[]> {
  return findRowsLeftForUser({ db, userId: user.id, email: user.email });
}

describe("ava user delete against the local stack", () => {
  it("covers every foreign key column that references auth.users", async () => {
    const checkedColumns = USER_ID_COLUMNS.map(([table, column]) => {
      return `${table}.${column}`;
    });
    expect(checkedColumns).toEqual(
      expect.arrayContaining(await listUserForeignKeyColumns(db)),
    );
  });

  it("deletes a user with no workspace and leaves no row behind", async () => {
    const user = await _createUser("no-workspace");

    const { exitCode } = await _deleteUser({ email: user.email });

    expect(exitCode).toBe(0);
    expect(await _rowsLeft(user)).toEqual([]);
  });

  it("deletes a workspace owner's data, leaving no row, stored file, or analytics count", async () => {
    const user = await _createUser("owner");
    const workspaceId = await createOwnedWorkspace(user);
    await addSubscription({
      admin,
      workspaceId,
      ownerId: user.id,
      polarSubscriptionId: null,
    });
    await addDatasetWithUploadedFile({ user, workspaceId });
    const dashboardId = await addDashboardWithSnapshot({
      admin,
      workspaceId,
      ownerId: user.id,
      ownerProfileId: await getProfileId({
        admin,
        workspaceId,
        userId: user.id,
      }),
    });
    await addAccountLevelSignIn({ db, userId: user.id });
    expect(await countDailyActiveUsersOnFixtureDate(db)).toBe(1);

    const { exitCode } = await _deleteUser({ email: user.email });

    expect(exitCode).toBe(0);
    expect(await _rowsLeft(user)).toEqual([]);
    expect(
      await findFilesLeft({
        db,
        workspaceIds: [workspaceId],
        dashboardIds: [dashboardId],
      }),
    ).toEqual([]);
    expect(await countDailyActiveUsersOnFixtureDate(db)).toBe(0);
  });

  it("revokes a Polar-billed subscription once and leaves no row behind", async () => {
    const user = await _createUser("polar");
    const workspaceId = await createOwnedWorkspace(user);
    const polarSubscriptionId = randomUUID();
    await addSubscription({
      admin,
      workspaceId,
      ownerId: user.id,
      polarSubscriptionId,
    });

    const { exitCode, revokedPolarSubscriptionIds } = await _deleteUser({
      email: user.email,
    });

    expect(exitCode).toBe(0);
    expect(revokedPolarSubscriptionIds).toEqual([polarSubscriptionId]);
    expect(await _rowsLeft(user)).toEqual([]);
  });

  it("changes nothing on a dry run", async () => {
    const user = await _createUser("dry-run");
    const workspaceId = await createOwnedWorkspace(user);
    await addSubscription({
      admin,
      workspaceId,
      ownerId: user.id,
      polarSubscriptionId: null,
    });
    await addDatasetWithUploadedFile({ user, workspaceId });
    const rowsBefore = await _rowsLeft(user);
    const filesBefore = await findFilesLeft({
      db,
      workspaceIds: [workspaceId],
      dashboardIds: [],
    });
    expect(rowsBefore).toContain("auth.users: 1");

    const { exitCode } = await _deleteUser({
      email: user.email,
      isDryRun: true,
    });

    expect(exitCode).toBe(0);
    expect(await _rowsLeft(user)).toEqual(rowsBefore);
    expect(
      await findFilesLeft({
        db,
        workspaceIds: [workspaceId],
        dashboardIds: [],
      }),
    ).toEqual(filesBefore);
  });

  it("lists sent invites and user group memberships only in other people's workspaces", async () => {
    const host = await _createUser("cascade-host");
    const guest = await _createUser("cascade-guest");
    const hostWorkspaceId = await createOwnedWorkspace(host);
    await addMember({ admin, workspaceId: hostWorkspaceId, user: guest });
    const guestWorkspaceId = await createOwnedWorkspace(guest);
    await Promise.all(
      [hostWorkspaceId, guestWorkspaceId].map(async (workspaceId) => {
        await addUserGroupMembership({ admin, workspaceId, userId: guest.id });
        await addSentInvite({ admin, workspaceId, invitedBy: guest.id });
      }),
    );

    const { exitCode, printedText } = await _deleteUser({
      email: guest.email,
      isDryRun: true,
    });

    expect(exitCode).toBe(0);
    expect(printedText).toContain(
      "  Invites the user sent: 1\n  User group memberships: 1\n",
    );
  });

  it("refuses and changes nothing when an owned workspace has another member", async () => {
    const owner = await _createUser("shared-owner");
    const member = await _createUser("shared-member");
    const workspaceId = await createOwnedWorkspace(owner);
    await addMember({ admin, workspaceId, user: member });
    const rowsBefore = await _rowsLeft(owner);

    const { exitCode, printedText } = await _deleteUser({ email: owner.email });

    expect(exitCode).toBe(1);
    expect(printedText).toContain("has 1 other member.");
    expect(await _rowsLeft(owner)).toEqual(rowsBefore);
  });

  it("refuses and changes nothing when the user owns a dashboard in someone else's workspace", async () => {
    const owner = await _createUser("host");
    const guest = await _createUser("guest");
    const workspaceId = await createOwnedWorkspace(owner);
    const guestProfileId = await addMember({ admin, workspaceId, user: guest });
    await addDashboardWithSnapshot({
      admin,
      workspaceId,
      ownerId: guest.id,
      ownerProfileId: guestProfileId,
    });
    const rowsBefore = await _rowsLeft(guest);

    const { exitCode, printedText } = await _deleteUser({ email: guest.email });

    expect(exitCode).toBe(1);
    expect(printedText).toContain("The user owns 1 dashboard in");
    expect(await _rowsLeft(guest)).toEqual(rowsBefore);
  });

  it("exits 1 for an email that has no user", async () => {
    const { exitCode, printedText } = await _deleteUser({
      email: `nobody-${randomUUID()}@example.com`,
    });

    expect(exitCode).toBe(1);
    expect(printedText).toContain("No user with email");
  });
});
