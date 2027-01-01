import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { expect, test } from "../fixtures/e2e.fixture";
import { test as viewerTest } from "../fixtures/e2eWithGlobalViewerMembership.fixture";
import {
  provisionFreshE2EWorkspaceForOwner,
  purgeE2EWorkspacesForOwner,
} from "../setup/e2eTestWorkspaceLifecycle";
import { seedDataPageWithDraft } from "./dataPageHelpers";
import { deleteDataPagesByIds } from "./seedDataPage";
import {
  createE2ESupabaseViewerClient,
  getSupabaseAnonKeyFromEnv,
  getSupabaseUrlFromEnv,
} from "./supabase";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./supabaseAdminClient";

async function assertDraftDenied(
  options: Readonly<{
    id: string;
    document: DataPageDocument.T;
    token?: string;
  }>,
): Promise<void> {
  const base = `${getSupabaseUrlFromEnv()}/rest/v1`;
  const headers: Record<string, string> = {
    apikey: getSupabaseAnonKeyFromEnv(),
    "Content-Type": "application/json",
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const get = await fetch(
    `${base}/data_pages__drafts?data_page_id=eq.${options.id}`,
    { headers },
  );
  expect(get.status).toBe(options.token ? 200 : 401);
  if (options.token) {
    expect(await get.json()).toEqual([]);
  }
  await _expectDeniedDraftWrites({ ...options, headers, base });
}

type DeniedWriteOptions = {
  id: string;
  document: DataPageDocument.T;
  token?: string;
  headers: Record<string, string>;
  base: string;
};

async function _expectDeniedDraftWrites(
  options: Readonly<DeniedWriteOptions>,
): Promise<void> {
  const { base, headers } = options;
  for (const [rpc, body] of [
    [
      "rpc_data_pages__save_draft",
      {
        p_data_page_id: options.id,
        p_expected_revision: 1,
        p_document: DataPageDocument.toJson(options.document),
      },
    ],
    [
      "rpc_data_pages__create_copy",
      {
        p_source_data_page_id: options.id,
        p_name: "copy",
        p_document: DataPageDocument.toJson(options.document),
      },
    ],
  ] as const) {
    const response = await fetch(`${base}/rpc/${rpc}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    expect(response.status, rpc).toBe(options.token ? 403 : 401);
  }
}

test("a member of another workspace cannot read or change a private draft", async ({
  e2eWorkerDb,
}) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser, secondaryUser } = e2eWorkerDb;
  const otherSlug = `${workspaceSlug}-other`;
  const workspaceId = await getWorkspaceIdBySlug({
    supabaseAdminClient: admin,
    slug: workspaceSlug,
  });
  const document = DataPageDocument.makeEmpty();
  const id = await seedDataPageWithDraft({
    admin,
    workspaceId,
    ownerEmail: primaryUser.email,
    document,
  });
  try {
    await provisionFreshE2EWorkspaceForOwner({
      ownerEmail: secondaryUser.email,
      workspaceSlug: otherSlug,
    });
    const client = await createE2ESupabaseViewerClient(secondaryUser);
    const {
      data: { session },
    } = await client.auth.getSession();
    if (!session) {
      throw new Error("Missing outsider session");
    }
    await assertDraftDenied({ id, document, token: session.access_token });
    await assertDraftDenied({ id, document });
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: [id] });
    await purgeE2EWorkspacesForOwner({
      supabaseAdminClient: admin,
      ownerEmail: secondaryUser.email,
      workspaceSlug: otherSlug,
    });
  }
});

viewerTest(
  "a viewer with a share cannot read or change the draft",
  async ({ e2eWorkerDb, e2eViewerMembership }) => {
    const admin = createSupabaseAdminClient();
    const document = DataPageDocument.makeEmpty();
    const id = await seedDataPageWithDraft({
      admin,
      workspaceId: e2eViewerMembership.workspaceId,
      ownerEmail: e2eWorkerDb.primaryUser.email,
      document,
    });
    try {
      const { error } = await admin.from("resource_shares").insert({
        resource_type: "data_page",
        resource_id: id,
        workspace_id: e2eViewerMembership.workspaceId,
        principal_type: "user",
        principal_id: e2eViewerMembership.viewerUserId,
        role: "viewer",
      });
      if (error) {
        throw error;
      }
      const client = await createE2ESupabaseViewerClient(
        e2eWorkerDb.secondaryUser,
      );
      const {
        data: { session },
      } = await client.auth.getSession();
      if (!session) {
        throw new Error("Missing viewer session");
      }
      await assertDraftDenied({ id, document, token: session.access_token });
    } finally {
      await admin
        .from("resource_shares")
        .delete()
        .eq("resource_type", "data_page")
        .eq("resource_id", id)
        .eq("principal_id", e2eViewerMembership.viewerUserId);
      await deleteDataPagesByIds({ admin, dataPageIds: [id] });
    }
  },
);
