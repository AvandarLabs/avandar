import { test } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import {
  assignE2ESecondaryMemberCustomMatrix,
  createRolesMatrixWithoutApp,
  restoreE2ESecondaryMemberRoleGroup,
} from "./helpers/assignE2ESecondaryMemberRole";
import { signInWithEmailPassword, switchToWorkspaceUser } from "./helpers/auth";
import {
  deleteDatasetAndShares,
  deleteWorkspaceTagByName,
} from "./helpers/datasetSharingCleanup";
import {
  E2E_SECONDARY_MEMBER_DISPLAY_NAME,
  expectDatasetMetaPageAccessible,
  expectDatasetMetaPageDenied,
  uploadCaliforniaCsvDataset,
} from "./helpers/datasetSharingFlow";
import {
  addShare,
  closeShareModal,
  openShareModal,
  setGeneralAccess,
  toggleRequiresAppAccess,
} from "./helpers/shareModalFlow";
import {
  assignWorkspaceTagToMember,
  createWorkspaceTagViaSettings,
} from "./helpers/workspaceTagsFlow";

test.describe("Share modal group access", () => {
  test("group share with app-access intersection requires Data Sources access", async ({
    page,
    e2eWorkerDb,
    e2eViewerMembership,
  }) => {
    const { workspaceSlug, primaryUser, secondaryUser } = e2eWorkerDb;
    const { admin, workspaceId, viewerUserId } = e2eViewerMembership;
    const datasetName = "E2E intersection on";
    const groupName = "E2E Analytics intersection on";

    let datasetId = "";
    let assignResult: {
      previousRoleGroupId: string | null;
      insertedCustomRoleGroupId: string | null;
    } | null = null;

    try {
      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });

      await createWorkspaceTagViaSettings({
        page,
        workspaceSlug,
        tagName: groupName,
      });
      await assignWorkspaceTagToMember({
        page,
        workspaceSlug,
        memberDisplayName: E2E_SECONDARY_MEMBER_DISPLAY_NAME,
        tagName: groupName,
      });

      ({ datasetId } = await uploadCaliforniaCsvDataset({
        page,
        workspaceSlug,
        datasetName,
      }));

      await openShareModal(page);
      await setGeneralAccess(page, "Restricted");
      await addShare({
        page,
        principalLabel: groupName,
        role: "editor",
      });
      await toggleRequiresAppAccess({
        page,
        groupLabel: groupName,
        on: true,
      });
      await closeShareModal(page);

      await switchToWorkspaceUser(page, {
        email: secondaryUser.email,
        password: secondaryUser.password,
        workspaceSlug,
      });

      await expectDatasetMetaPageAccessible(page, {
        workspaceSlug,
        datasetId,
        datasetName,
      });

      assignResult = await assignE2ESecondaryMemberCustomMatrix({
        supabaseAdminClient: admin,
        workspaceId,
        viewerUserId,
        rolesMatrix: createRolesMatrixWithoutApp("data_sources"),
      });

      await switchToWorkspaceUser(page, {
        email: secondaryUser.email,
        password: secondaryUser.password,
        workspaceSlug,
      });

      await expectDatasetMetaPageDenied(page, {
        workspaceSlug,
        datasetId,
      });
    } finally {
      if (assignResult) {
        await restoreE2ESecondaryMemberRoleGroup({
          supabaseAdminClient: admin,
          workspaceId,
          viewerUserId,
          ...assignResult,
        });
      }
      if (datasetId) {
        await deleteDatasetAndShares({
          supabaseAdminClient: admin,
          datasetId,
        });
      }
      await deleteWorkspaceTagByName({
        supabaseAdminClient: admin,
        workspaceId,
        tagName: groupName,
      });
    }
  });

  test("group share without app-access intersection grants deep-route access", async ({
    page,
    e2eWorkerDb,
    e2eViewerMembership,
  }) => {
    const { workspaceSlug, primaryUser, secondaryUser } = e2eWorkerDb;
    const { admin, workspaceId, viewerUserId } = e2eViewerMembership;
    const datasetName = "E2E intersection off";
    const groupName = "E2E Analytics intersection off";

    let datasetId = "";
    const assignResult = await assignE2ESecondaryMemberCustomMatrix({
      supabaseAdminClient: admin,
      workspaceId,
      viewerUserId,
      rolesMatrix: createRolesMatrixWithoutApp("data_sources"),
    });

    try {
      await signInWithEmailPassword(page, {
        email: primaryUser.email,
        password: primaryUser.password,
        workspaceSlug,
      });

      await createWorkspaceTagViaSettings({
        page,
        workspaceSlug,
        tagName: groupName,
      });
      await assignWorkspaceTagToMember({
        page,
        workspaceSlug,
        memberDisplayName: E2E_SECONDARY_MEMBER_DISPLAY_NAME,
        tagName: groupName,
      });

      ({ datasetId } = await uploadCaliforniaCsvDataset({
        page,
        workspaceSlug,
        datasetName,
      }));

      await openShareModal(page);
      await setGeneralAccess(page, "Restricted");
      await addShare({
        page,
        principalLabel: groupName,
        role: "editor",
      });
      await toggleRequiresAppAccess({
        page,
        groupLabel: groupName,
        on: false,
      });
      await closeShareModal(page);

      await switchToWorkspaceUser(page, {
        email: secondaryUser.email,
        password: secondaryUser.password,
        workspaceSlug,
      });

      await expectDatasetMetaPageAccessible(page, {
        workspaceSlug,
        datasetId,
        datasetName,
      });
    } finally {
      await restoreE2ESecondaryMemberRoleGroup({
        supabaseAdminClient: admin,
        workspaceId,
        viewerUserId,
        ...assignResult,
      });
      if (datasetId) {
        await deleteDatasetAndShares({
          supabaseAdminClient: admin,
          datasetId,
        });
      }
      await deleteWorkspaceTagByName({
        supabaseAdminClient: admin,
        workspaceId,
        tagName: groupName,
      });
    }
  });
});
