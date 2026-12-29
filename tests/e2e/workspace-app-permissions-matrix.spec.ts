import { Permissions } from "$/models/Permissions/Permissions";
import { expect, test } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import {
  assignE2ESecondaryMemberBuiltinRoleGroup,
  assignE2ESecondaryMemberCustomMatrix,
  createRolesMatrixWithoutApp,
  createSingleAppAdminRolesMatrix,
  createSingleAppEditorRolesMatrix,
  createSingleAppViewerRolesMatrix,
  restoreE2ESecondaryMemberRoleGroup,
} from "./helpers/assignE2ESecondaryMemberRole";
import { signInWithEmailPassword } from "./helpers/auth";
import {
  deleteE2ECaseTypes,
  insertE2ECaseType,
} from "./helpers/insertE2ECaseType";
import { LONG_WAIT } from "./helpers/timeouts";
import {
  expectWorkspaceAppAccessAllowed,
  expectWorkspaceAppAccessDenied,
  reloadWorkspaceAppSession,
  WORKSPACE_APP_ROUTES,
} from "./helpers/workspaceAppRouteExpectations";
import type {
  AppType,
  UserAppRolesMatrix,
} from "$/models/Permissions/Permissions.types";
import type { E2EGlobalViewerMembership } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import type { WorkspaceAppRouteCase } from "./helpers/workspaceAppRouteExpectations";
import type { Page } from "@playwright/test";

function _appRouteForType(app: AppType): WorkspaceAppRouteCase | undefined {
  const routes: Record<AppType, WorkspaceAppRouteCase | undefined> = {
    data_sources: WORKSPACE_APP_ROUTES.dataSources,
    data_explorer: WORKSPACE_APP_ROUTES.dataExplorer,
    dashboards: WORKSPACE_APP_ROUTES.dashboards,
    gis: undefined,
    case_types: WORKSPACE_APP_ROUTES.caseTypes,
    case_records: undefined,
    settings: undefined,
  };
  return routes[app];
}

type AssertReloadedAppRouteAccessOptions = {
  page: Page;
  workspaceSlug: string;
  membership: E2EGlobalViewerMembership;
  rolesMatrix: UserAppRolesMatrix;
  route: WorkspaceAppRouteCase;
  isAllowed: boolean;
};

async function _assertReloadedAppRouteAccess(
  options: AssertReloadedAppRouteAccessOptions,
): Promise<void> {
  const { page, workspaceSlug, membership, rolesMatrix, route, isAllowed } =
    options;
  const assignResult = await assignE2ESecondaryMemberCustomMatrix({
    supabaseAdminClient: membership.admin,
    workspaceId: membership.workspaceId,
    viewerUserId: membership.viewerUserId,
    rolesMatrix,
  });

  try {
    await reloadWorkspaceAppSession(page, workspaceSlug);
    if (isAllowed) {
      await expectWorkspaceAppAccessAllowed(page, {
        workspaceSlug,
        appPath: route.path,
        allowedUrlPattern: route.allowedUrlPattern,
      });
    } else {
      await expectWorkspaceAppAccessDenied(page, {
        workspaceSlug,
        appPath: route.path,
      });
    }
  } finally {
    await restoreE2ESecondaryMemberRoleGroup({
      supabaseAdminClient: membership.admin,
      workspaceId: membership.workspaceId,
      viewerUserId: membership.viewerUserId,
      ...assignResult,
    });
  }
}

type SignedInRouteAccessOptions = {
  page: Page;
  email: string;
  password: string;
  workspaceSlug: string;
  membership: E2EGlobalViewerMembership;
  rolesMatrix: UserAppRolesMatrix;
  appPath: string;
  allowedUrlPattern: RegExp;
  isAllowed: boolean;
};

async function _assertSignedInRouteAccess(
  options: SignedInRouteAccessOptions,
): Promise<void> {
  const { page, email, password, workspaceSlug, membership } = options;
  const assignResult = await assignE2ESecondaryMemberCustomMatrix({
    supabaseAdminClient: membership.admin,
    workspaceId: membership.workspaceId,
    viewerUserId: membership.viewerUserId,
    rolesMatrix: options.rolesMatrix,
  });

  try {
    await signInWithEmailPassword(page, { email, password, workspaceSlug });
    if (options.isAllowed) {
      await expectWorkspaceAppAccessAllowed(page, {
        workspaceSlug,
        appPath: options.appPath,
        allowedUrlPattern: options.allowedUrlPattern,
      });
    } else {
      await expectWorkspaceAppAccessDenied(page, {
        workspaceSlug,
        appPath: options.appPath,
      });
    }
  } finally {
    await restoreE2ESecondaryMemberRoleGroup({
      supabaseAdminClient: membership.admin,
      workspaceId: membership.workspaceId,
      viewerUserId: membership.viewerUserId,
      ...assignResult,
    });
  }
}

function _registerAppRouteMatrixTests(
  options: Readonly<{ app: AppType; route: WorkspaceAppRouteCase }>,
): void {
  const { app, route } = options;
  const roleCases = [
    {
      title: `denies ${route.label} when member lacks ${app} viewer`,
      rolesMatrix: createRolesMatrixWithoutApp(app),
      isAllowed: false,
    },
    {
      title: `allows ${route.label} for ${app} viewer only`,
      rolesMatrix: createSingleAppViewerRolesMatrix(app),
      isAllowed: true,
    },
    {
      title: `allows ${route.label} for ${app} editor`,
      rolesMatrix: createSingleAppEditorRolesMatrix(app),
      isAllowed: true,
    },
    {
      title: `allows ${route.label} for ${app} admin`,
      rolesMatrix: createSingleAppAdminRolesMatrix(app),
      isAllowed: true,
    },
  ];

  roleCases.forEach(({ title, rolesMatrix, isAllowed }) => {
    test(title, async ({ page, e2eWorkerDb, e2eViewerMembership }) => {
      await _assertReloadedAppRouteAccess({
        page,
        workspaceSlug: e2eWorkerDb.workspaceSlug,
        membership: e2eViewerMembership,
        rolesMatrix,
        route,
        isAllowed,
      });
    });
  });
}

test.describe("workspace app route permission matrix", () => {
  test.beforeEach(async ({ page, e2eWorkerDb, e2eViewerMembership }) => {
    await signInWithEmailPassword(page, {
      email: e2eWorkerDb.secondaryUser.email,
      password: e2eWorkerDb.secondaryUser.password,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
    });
    void e2eViewerMembership;
  });

  Permissions.RestrictableApps.forEach((app) => {
    const route = _appRouteForType(app);
    if (route) {
      _registerAppRouteMatrixTests({ app, route });
    }
  });

  test("denies workspace settings for Global Viewer", async ({
    page,
    e2eWorkerDb,
  }) => {
    await expectWorkspaceAppAccessDenied(page, {
      workspaceSlug: e2eWorkerDb.workspaceSlug,
      appPath: WORKSPACE_APP_ROUTES.settings.path,
    });
  });

  test("denies workspace settings for Global Editor", async ({
    page,
    e2eWorkerDb,
    e2eViewerMembership,
  }) => {
    const assignResult = await assignE2ESecondaryMemberBuiltinRoleGroup({
      supabaseAdminClient: e2eViewerMembership.admin,
      workspaceId: e2eViewerMembership.workspaceId,
      viewerUserId: e2eViewerMembership.viewerUserId,
      builtinName: "Global Editor",
    });

    try {
      await reloadWorkspaceAppSession(page, e2eWorkerDb.workspaceSlug);
      await expectWorkspaceAppAccessDenied(page, {
        workspaceSlug: e2eWorkerDb.workspaceSlug,
        appPath: WORKSPACE_APP_ROUTES.settings.path,
      });
    } finally {
      await restoreE2ESecondaryMemberRoleGroup({
        supabaseAdminClient: e2eViewerMembership.admin,
        workspaceId: e2eViewerMembership.workspaceId,
        viewerUserId: e2eViewerMembership.viewerUserId,
        ...assignResult,
      });
    }
  });

  test("allows workspace settings for Global Admin", async ({
    page,
    e2eWorkerDb,
    e2eViewerMembership,
  }) => {
    const assignResult = await assignE2ESecondaryMemberBuiltinRoleGroup({
      supabaseAdminClient: e2eViewerMembership.admin,
      workspaceId: e2eViewerMembership.workspaceId,
      viewerUserId: e2eViewerMembership.viewerUserId,
      builtinName: "Global Admin",
    });

    try {
      await reloadWorkspaceAppSession(page, e2eWorkerDb.workspaceSlug);
      await expectWorkspaceAppAccessAllowed(page, {
        workspaceSlug: e2eWorkerDb.workspaceSlug,
        appPath: WORKSPACE_APP_ROUTES.settings.path,
        allowedUrlPattern: WORKSPACE_APP_ROUTES.settings.allowedUrlPattern,
      });

      await page.getByRole("tab", { name: "Members" }).click();
      await expect(
        page.getByRole("button", { name: "Invite member" }),
      ).toBeVisible({ timeout: LONG_WAIT });
    } finally {
      await restoreE2ESecondaryMemberRoleGroup({
        supabaseAdminClient: e2eViewerMembership.admin,
        workspaceId: e2eViewerMembership.workspaceId,
        viewerUserId: e2eViewerMembership.viewerUserId,
        ...assignResult,
      });
    }
  });
});

type AppRouteAccessCase = {
  title: string;
  rolesMatrix: UserAppRolesMatrix;
  isAllowed: boolean;
};

const GIS_ROUTE_CASES: AppRouteAccessCase[] = [
  {
    title: "denies GIS when member lacks gis viewer",
    rolesMatrix: createRolesMatrixWithoutApp("gis"),
    isAllowed: false,
  },
  {
    title: "allows GIS for gis viewer only",
    rolesMatrix: createSingleAppViewerRolesMatrix("gis"),
    isAllowed: true,
  },
  {
    title: "allows GIS for gis editor",
    rolesMatrix: createSingleAppEditorRolesMatrix("gis"),
    isAllowed: true,
  },
  {
    title: "allows GIS for gis admin",
    rolesMatrix: createSingleAppAdminRolesMatrix("gis"),
    isAllowed: true,
  },
];

test.describe("GIS route permission matrix", () => {
  GIS_ROUTE_CASES.forEach(({ title, rolesMatrix, isAllowed }) => {
    test(title, async ({ page, e2eWorkerDb, e2eViewerMembership }) => {
      await _assertSignedInRouteAccess({
        page,
        email: e2eWorkerDb.secondaryUser.email,
        password: e2eWorkerDb.secondaryUser.password,
        workspaceSlug: e2eWorkerDb.workspaceSlug,
        membership: e2eViewerMembership,
        rolesMatrix,
        appPath: WORKSPACE_APP_ROUTES.gis.path,
        allowedUrlPattern: WORKSPACE_APP_ROUTES.gis.allowedUrlPattern,
        isAllowed,
      });
    });
  });
});

const CASE_RECORDS_ROUTE_CASES: AppRouteAccessCase[] = [
  {
    title: "denies Case Records when member lacks case_records viewer",
    rolesMatrix: createRolesMatrixWithoutApp("case_records"),
    isAllowed: false,
  },
  {
    title: "allows Case Records for case_records viewer only",
    rolesMatrix: createSingleAppViewerRolesMatrix("case_records"),
    isAllowed: true,
  },
  {
    title: "allows Case Records for case_records editor",
    rolesMatrix: createSingleAppEditorRolesMatrix("case_records"),
    isAllowed: true,
  },
  {
    title: "allows Case Records for case_records admin",
    rolesMatrix: createSingleAppAdminRolesMatrix("case_records"),
    isAllowed: true,
  },
];

test.describe("Case Records route permission matrix", () => {
  CASE_RECORDS_ROUTE_CASES.forEach(({ title, rolesMatrix, isAllowed }) => {
    test(title, async ({ page, e2eWorkerDb, e2eViewerMembership }) => {
      const { admin, workspaceId } = e2eViewerMembership;
      const caseType = await insertE2ECaseType({
        supabaseAdminClient: admin,
        workspaceId,
        name: "E2E case records route",
      });

      try {
        await _assertSignedInRouteAccess({
          page,
          email: e2eWorkerDb.secondaryUser.email,
          password: e2eWorkerDb.secondaryUser.password,
          workspaceSlug: e2eWorkerDb.workspaceSlug,
          membership: e2eViewerMembership,
          rolesMatrix,
          appPath: `${WORKSPACE_APP_ROUTES.caseRecords.path}/${caseType.id}`,
          allowedUrlPattern: WORKSPACE_APP_ROUTES.caseRecords.allowedUrlPattern,
          isAllowed,
        });
      } finally {
        await deleteE2ECaseTypes({
          supabaseAdminClient: admin,
          ids: [caseType.id],
        });
      }
    });
  });
});
