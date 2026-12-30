import { propNotEq } from "@avandar/utils";
import { defineRoutes, POST } from "@sbfn/_shared/MiniServer/MiniServer.ts";
import { validateDataPageSlug } from "@sbfn/data-pages/DataPagesRoutes/validateDataPageSlug/validateDataPageSlug.ts";
import { z } from "zod";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";
import type {
  DataPagesApi,
  DataPageSlugValidationFailure,
} from "@sbfn/data-pages/DataPagesRoutes/DataPagesRoutes.types.ts";

const TAKEN_SLUG: DataPageSlugValidationFailure = {
  isValid: false,
  reason: "taken",
};

async function _getAuthorizedWorkspaceId(
  options: Readonly<{
    dataPageId: string;
    supabaseClient: AvaSupabaseClient;
    supabaseAdminClient: AvaSupabaseClient;
  }>,
): Promise<string | undefined> {
  const { dataPageId, supabaseAdminClient, supabaseClient } = options;
  const { data: canEditSubject, error: authorizationError } =
    await supabaseClient.rpc("util__auth_user_can_access_resource", {
      p_resource_type: "data_page",
      p_resource_id: dataPageId,
      p_min_role: "editor",
    });
  if (authorizationError) {
    throw authorizationError;
  }
  if (!canEditSubject) {
    return undefined;
  }
  const { data: subject, error: subjectError } = await supabaseAdminClient
    .from("data_pages")
    .select("workspace_id")
    .eq("id", dataPageId)
    .maybeSingle();
  if (subjectError) {
    throw subjectError;
  }
  return subject?.workspace_id;
}

function _hasSlugCollision(
  options: Readonly<{
    dataPageId: string | undefined;
    existing: Array<{ id: string }> | null;
  }>,
): boolean {
  const { dataPageId, existing } = options;
  return dataPageId
    ? (existing ?? []).find(propNotEq("id", dataPageId)) !== undefined
    : existing?.at(0) !== undefined;
}

/** Defines HTTP routes for data page publication helpers. */
export const DataPagesRoutes = defineRoutes<DataPagesApi>("data_pages", {
  /**
   * Check whether a data page slug is available for the requested audience.
   *
   * Slugs live in two namespaces (see
   * `data_pages__slug_unique_when_public` and
   * `data_pages__slug_unique_per_workspace_when_internal` in
   * `supabase/schemas/10.data_pages.sql`): public slugs are globally unique,
   * workspace slugs are unique within their workspace.
   *
   * The workspace to scope to is looked up from `dataPageId` with the admin
   * client. It is deliberately not accepted from the request body: a
   * client-supplied workspace id would let a caller probe another tenant's
   * slug namespace.
   */
  "/validate-slug": {
    POST: POST("/validate-slug")
      .bodySchema({
        slug: z.string(),
        dataPageId: z.string().optional(),
        visibility: z.enum(["workspace", "public"]),
      })
      .action(
        async ({
          body: { slug, dataPageId, visibility },
          supabaseClient,
          supabaseAdminClient,
        }) => {
          const validationFailure = validateDataPageSlug(slug);
          if (validationFailure) {
            return validationFailure;
          }

          let query = supabaseAdminClient
            .from("data_pages")
            .select("id")
            .eq("slug", slug)
            .eq("visibility", visibility);

          if (visibility === "workspace") {
            // Scope to the data page's own workspace. Without a data page we
            // have no workspace to scope to, and falling back to a global
            // check would report collisions that do not exist.
            if (!dataPageId) {
              return TAKEN_SLUG;
            }
            const workspaceId = await _getAuthorizedWorkspaceId({
              dataPageId,
              supabaseAdminClient,
              supabaseClient,
            });
            if (!workspaceId) {
              return TAKEN_SLUG;
            }
            query = query.eq("workspace_id", workspaceId);
          }

          const { data: existing, error } = await query;
          if (error) {
            throw error;
          }

          if (_hasSlugCollision({ dataPageId, existing })) {
            return TAKEN_SLUG;
          }

          return { isValid: true };
        },
      ),
  },
});
