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
    throw new Error(`[e2e] resource share insert failed: ${shareError.message}`);
  }
}

async function _assertDatasetShareAllowsUpdate(options: {
  role: "editor" | "admin";
  secondaryEmail: string;
  secondaryPassword: string;
  membership: E2EGlobalViewerMembership;
}): Promise<void> {
  const { role, secondaryEmail, secondaryPassword, membership } = options;
  const { admin, workspaceId, viewerUserId } = membership;
  const assignResult = await assignE2ESecondaryMemberCustomMatrix({
    supabaseAdminClient: admin,
    workspaceId,
    viewerUserId,
    rolesMatrix: createRolesMatrixWithoutApp("data_sources"),
  });
  const dataset = await insertE2ERestrictedDataset({
    supabaseAdminClient: admin,
    workspaceId,
    name: `E2E ${role} share dataset`,
  });
  await _insertDatasetUserShare({ membership, datasetId: dataset.id, role });

  const viewerClient = await createE2ESupabaseViewerClient({
    email: secondaryEmail,
    password: secondaryPassword,
  });
  const updatedName = `${dataset.name} updated`;

  try {
    const { data: updateRows, error: updateError } = await viewerClient
      .from("datasets")
      .update({ name: updatedName })
      .eq("id", dataset.id)
      .select("id, name");

    expect(updateError ?? null).toBeNull();
    expect(updateRows?.[0]?.name).toBe(updatedName);
  } finally {
    await admin.from("datasets").delete().eq("id", dataset.id);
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

    const dataset = await insertE2ERestrictedDataset({
      supabaseAdminClient: admin,
      workspaceId,
      name: "E2E resource share dataset",
    });

    const otherDataset = await insertE2ERestrictedDataset({
      supabaseAdminClient: admin,
      workspaceId,
      name: "E2E resource share other dataset",
    });

    const { error: shareError } = await admin.from("resource_shares").insert({
      resource_type: "dataset",
      resource_id: dataset.id,
      workspace_id: workspaceId,
      principal_type: "user",
      principal_id: viewerUserId,
      role: "viewer",
    });

    if (shareError) {
      throw new Error(
        `[e2e] resource share insert failed: ${shareError.message}`,
      );
    }

    const viewerClient = await createE2ESupabaseViewerClient({
      email: e2eWorkerDb.secondaryUser.email,
      password: e2eWorkerDb.secondaryUser.password,
    });

    await signInWithEmailPassword(page, {
      email: e2eWorkerDb.secondaryUser.email,
      password: e2eWorkerDb.secondaryUser.password,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
    });

    try {
      const { data: sharedRow, error: sharedReadError } = await viewerClient
        .from("datasets")
        .select("id")
        .eq("id", dataset.id)
        .maybeSingle();

      expect(sharedReadError ?? null).toBeNull();
      expect(sharedRow?.id).toBe(dataset.id);

      const { data: blockedRows, error: blockedReadError } = await viewerClient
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
      await admin
        .from("resource_shares")
        .delete()
        .eq("resource_id", dataset.id);
      await admin.from("datasets").delete().eq("id", dataset.id);
      await admin.from("datasets").delete().eq("id", otherDataset.id);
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
