import { expect, test } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import {
  assignE2ESecondaryMemberCustomMatrix,
  createRolesMatrixWithoutApp,
  restoreE2ESecondaryMemberRoleGroup,
} from "./helpers/assignE2ESecondaryMemberRole";
import { signInWithEmailPassword } from "./helpers/auth";
import { insertE2ERestrictedDataset } from "./helpers/insertE2ERestrictedDataset";
import { createE2ESupabaseViewerClient } from "./helpers/supabase";
import {
  expectWorkspaceAppAccessDenied,
  reloadWorkspaceAppSession,
  WORKSPACE_APP_ROUTES,
} from "./helpers/workspaceAppRouteExpectations";
import type { E2EGlobalViewerMembership } from "./fixtures/e2eWithGlobalViewerMembership.fixture";

async function _insertDatasetUserShare(options: {
  membership: E2EGlobalViewerMembership;
  datasetId: string;
  role: "viewer" | "editor" | "admin";
}): Promise<void> {
  const { admin, workspaceId, viewerUserId } = options.membership;
  const { error: shareError } = await admin.from("resource_shares").insert({
    resource_type: "dataset",
    resource_id: options.datasetId,
    workspace_id: workspaceId,
    principal_type: "user",
    principal_id: viewerUserId,
    role: options.role,
  });

  if (shareError) {
    throw new Error(
      `[e2e] resource share insert failed: ${shareError.message}`,
    );
  }
}

async function _cleanupResourceShareFixtures(options: {
  admin: E2EGlobalViewerMembership["admin"];
  sharedDatasetId?: string;
  datasetIds: readonly string[];
}): Promise<void> {
  if (options.sharedDatasetId !== undefined) {
    await options.admin
      .from("resource_shares")
      .delete()
      .eq("resource_id", options.sharedDatasetId);
  }
  if (options.datasetIds.length > 0) {
    await options.admin
      .from("datasets")
      .delete()
      .in("id", [...options.datasetIds]);
  }
}

type DatasetShareUpdateOptions = {
  role: "editor" | "admin";
  secondaryEmail: string;
  secondaryPassword: string;
  membership: E2EGlobalViewerMembership;
};

async function _runDatasetShareUpdateCheck(
  options: Readonly<DatasetShareUpdateOptions>,
): Promise<void> {
  const { role, secondaryEmail, secondaryPassword, membership } = options;
  const { admin, workspaceId } = membership;
  const createdDatasetIds: string[] = [];
  let sharedDatasetId: string | undefined;
  try {
    const dataset = await insertE2ERestrictedDataset({
      supabaseAdminClient: admin,
      workspaceId,
      name: `E2E ${role} share dataset`,
    });
    createdDatasetIds.push(dataset.id);
    sharedDatasetId = dataset.id;
    await _insertDatasetUserShare({ membership, datasetId: dataset.id, role });
    const viewerClient = await createE2ESupabaseViewerClient({
      email: secondaryEmail,
      password: secondaryPassword,
    });
    const updatedName = `${dataset.name} updated`;
    const { data: updateRows, error: updateError } = await viewerClient
      .from("datasets")
      .update({ name: updatedName })
      .eq("id", dataset.id)
      .select("id, name");

    expect(updateError ?? null).toBeNull();
    expect(updateRows?.[0]?.name).toBe(updatedName);
  } finally {
    await _cleanupResourceShareFixtures({
      admin,
      sharedDatasetId,
      datasetIds: createdDatasetIds,
    });
  }
}

async function _assertDatasetShareAllowsUpdate(
  options: Readonly<DatasetShareUpdateOptions>,
): Promise<void> {
  const { admin, workspaceId, viewerUserId } = options.membership;
  const assignResult = await assignE2ESecondaryMemberCustomMatrix({
    supabaseAdminClient: admin,
    workspaceId,
    viewerUserId,
    rolesMatrix: createRolesMatrixWithoutApp("data_sources"),
  });

  try {
    await _runDatasetShareUpdateCheck(options);
  } finally {
    await restoreE2ESecondaryMemberRoleGroup({
      supabaseAdminClient: admin,
      workspaceId,
      viewerUserId,
      ...assignResult,
    });
  }
}

test.describe("resource share bypasses missing app role (API)", () => {
  test("dataset viewer share grants SELECT without data_sources app role", async ({
    page,
    e2eWorkerDb,
    e2eViewerMembership,
  }) => {
    const { admin, workspaceId, viewerUserId } = e2eViewerMembership;
    const assignResult = await assignE2ESecondaryMemberCustomMatrix({
      supabaseAdminClient: admin,
      workspaceId,
      viewerUserId,
      rolesMatrix: createRolesMatrixWithoutApp("data_sources"),
    });

    try {
      const createdDatasetIds: string[] = [];
      let sharedDatasetId: string | undefined;
      try {
        const dataset = await insertE2ERestrictedDataset({
          supabaseAdminClient: admin,
          workspaceId,
          name: "E2E resource share dataset",
        });
        createdDatasetIds.push(dataset.id);
        sharedDatasetId = dataset.id;

        const otherDataset = await insertE2ERestrictedDataset({
          supabaseAdminClient: admin,
          workspaceId,
          name: "E2E resource share other dataset",
        });
        createdDatasetIds.push(otherDataset.id);

        await _insertDatasetUserShare({
          membership: e2eViewerMembership,
          datasetId: dataset.id,
          role: "viewer",
        });

        const viewerClient = await createE2ESupabaseViewerClient({
          email: e2eWorkerDb.secondaryUser.email,
          password: e2eWorkerDb.secondaryUser.password,
        });

        await signInWithEmailPassword(page, {
          email: e2eWorkerDb.secondaryUser.email,
          password: e2eWorkerDb.secondaryUser.password,
          workspaceSlug: e2eWorkerDb.workspaceSlug,
        });

        const { data: sharedRow, error: sharedReadError } = await viewerClient
          .from("datasets")
          .select("id")
          .eq("id", dataset.id)
          .maybeSingle();

        expect(sharedReadError ?? null).toBeNull();
        expect(sharedRow?.id).toBe(dataset.id);

        const { data: blockedRows, error: blockedReadError } =
          await viewerClient
            .from("datasets")
            .select("id")
            .eq("id", otherDataset.id);

        expect(blockedReadError ?? null).toBeNull();
        expect(blockedRows ?? []).toEqual([]);

        await reloadWorkspaceAppSession(page, e2eWorkerDb.workspaceSlug);
        await expectWorkspaceAppAccessDenied(page, {
          workspaceSlug: e2eWorkerDb.workspaceSlug,
          appPath: WORKSPACE_APP_ROUTES.dataSources.path,
        });
      } finally {
        await _cleanupResourceShareFixtures({
          admin,
          sharedDatasetId,
          datasetIds: createdDatasetIds,
        });
      }
    } finally {
      await restoreE2ESecondaryMemberRoleGroup({
        supabaseAdminClient: admin,
        workspaceId,
        viewerUserId,
        ...assignResult,
      });
    }
  });

  (["editor", "admin"] as const).forEach((role) => {
    test(`dataset ${role} share grants UPDATE on restricted dataset`, async ({
      e2eWorkerDb,
      e2eViewerMembership,
    }) => {
      await _assertDatasetShareAllowsUpdate({
        role,
        secondaryEmail: e2eWorkerDb.secondaryUser.email,
        secondaryPassword: e2eWorkerDb.secondaryUser.password,
        membership: e2eViewerMembership,
      });
    });
  });
});
