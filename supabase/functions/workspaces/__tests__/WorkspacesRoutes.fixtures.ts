import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "$/types/database.types.ts";
import type { WorkspacesRoutes } from "@sbfn/workspaces/WorkspacesRoutes.ts";

/** A request the client under test put on the wire. */
export type SentRequest = { method: string; target: string; body: unknown };

/** What the stand-in server answers to one `METHOD target` request. */
export type CannedResponse = {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
};

/**
 * Builds a real Supabase client whose network is replaced by canned answers, so
 * the query builder decides when a request is sent, as it does in production.
 * A target is a table name for the data API and a path for anything else.
 */
export function createRecordingSupabaseClient(
  responses: Readonly<Record<string, CannedResponse>>,
): { client: SupabaseClient<Database>; sent: SentRequest[] } {
  const sent: SentRequest[] = [];
  const client = createClient<Database>("http://supabase.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const method = init?.method ?? "GET";
        const target = new URL(String(input)).pathname.replace("/rest/v1/", "");
        sent.push({
          method,
          target,
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
        });
        const canned = responses[`${method} ${target}`] ?? {
          status: 400,
          body: { message: `Unexpected request: ${method} ${target}` },
        };
        return new Response(
          method === "HEAD" ? null : JSON.stringify(canned.body ?? null),
          {
            status: canned.status ?? 200,
            headers: {
              "Content-Type": "application/json",
              ...canned.headers,
            },
          },
        );
      },
    },
  });
  return { client, sent };
}

/** The requests that save or change something. */
export function getSentWrites(sent: readonly SentRequest[]): SentRequest[] {
  return sent.filter((request) => {
    return request.method !== "GET" && request.method !== "HEAD";
  });
}

type MiniRouteHandler = {
  action: (action: unknown) => { state: { action: unknown } };
  bodySchema: () => MiniRouteHandler;
  querySchema: () => MiniRouteHandler;
};

type MiniServerStandIn = {
  defineRoutes: (
    functionName: string,
    routes: Record<string, unknown>,
  ) => Record<string, Record<string, unknown>>;
  GET: () => MiniRouteHandler;
  POST: () => MiniRouteHandler;
};

/** Stands in for the server framework, keeping each route's action callable. */
export function makeMiniServerStandIn(): MiniServerStandIn {
  const route = (): MiniRouteHandler => {
    const handler: MiniRouteHandler = {
      action: (action: unknown) => {
        return { state: { action } };
      },
      bodySchema: () => {
        return handler;
      },
      querySchema: () => {
        return handler;
      },
    };
    return handler;
  };
  return {
    defineRoutes: (
      functionName: string,
      routes: Record<string, unknown>,
    ): Record<string, Record<string, unknown>> => {
      return { [functionName]: routes };
    },
    GET: route,
    POST: route,
  };
}

/** The signed-in person accepting the invite. */
export const USER_ID = "00000000-0000-4000-8000-000000000001";

function _buildAcceptInviteResponses(
  options: Readonly<{
    roleOverrides: unknown;
    roleGroupId?: string;
    responses?: Record<string, CannedResponse>;
  }>,
): Record<string, CannedResponse> {
  const { roleOverrides, roleGroupId, responses } = options;
  return {
    "GET workspaces": { body: { id: "workspace-1" } },
    [`GET /auth/v1/admin/users/${USER_ID}`]: {
      body: { id: USER_ID, email: "invitee@example.com" },
    },
    "GET workspace_invites": {
      body: [
        {
          id: "invite-1",
          invite_status: "pending",
          role_group_id: roleGroupId ?? null,
          role_overrides: roleOverrides,
          invite_user_group_ids: ["tag-1"],
        },
      ],
    },
    "GET role_group_app_roles": {
      body: [{ app: "data_pages", role: "admin" }],
    },
    "HEAD role_groups": { headers: { "Content-Range": "*/0" } },
    "GET role_groups": { body: [] },
    "POST role_groups": { status: 201, body: { id: "custom-group" } },
    "POST role_group_app_roles": { status: 201 },
    "PATCH workspace_invites": { body: { id: "invite-1" } },
    "POST workspace_memberships": { status: 201, body: { id: "member-1" } },
    "POST user_profiles": { status: 201, body: { id: "profile-1" } },
    "POST user_group_memberships": { status: 201 },
    ...responses,
  };
}

type AcceptInviteOptions = {
  routes: typeof WorkspacesRoutes;
  roleOverrides: unknown;
  roleGroupId?: string;
  omitRoleGroupId?: boolean;
  responses?: Record<string, CannedResponse>;
};

/**
 * Runs the accept action against a pending invite whose base group grants
 * admin on data pages. The caller passes the routes so that its module mocks
 * apply to them.
 */
export async function acceptInvite(
  options: Readonly<AcceptInviteOptions>,
): Promise<{ result: Promise<unknown>; sent: SentRequest[] }> {
  const {
    omitRoleGroupId = false,
    responses,
    roleGroupId = "base-group",
    roleOverrides,
    routes,
  } = options;
  const { client, sent } = createRecordingSupabaseClient(
    _buildAcceptInviteResponses({
      roleOverrides,
      roleGroupId: omitRoleGroupId ? undefined : roleGroupId,
      responses,
    }),
  );
  const result = routes.workspaces[
    "/invites/:inviteId/accept"
  ].POST.state.action({
    pathParams: { inviteId: "invite-1" },
    body: { userId: USER_ID, workspaceSlug: "acme" },
    supabaseAdminClient: client,
  } as never) as Promise<unknown>;
  // A request that was started but not awaited still reaches the server, so
  // let it arrive before anything reads what was sent.
  await result.catch(() => {});
  await new Promise((resolve) => {
    setTimeout(resolve, 10);
  });
  return { result, sent };
}
