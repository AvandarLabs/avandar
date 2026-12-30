import { createFileRoute, redirect } from "@tanstack/react-router";
import type { DataPage } from "$/models/DataPage/DataPage";

/**
 * Legacy canonical data page URL. Deprecated; do not add behavior here.
 *
 * This path supports QR codes printed on flyers and in reports, which cannot
 * be edited after distribution. It must not be renamed or made conditional.
 * Delete it once those codes are out of circulation.
 *
 * The redirect forwards to `/d/<dataPageId>` without a lookup. That route
 * resolves the data page, decides access, and forwards workspace-only rows to
 * `/<workspaceSlug>/d/<slug>`. This route discards `workspaceSlug`; `/d/<id>`
 * recovers the workspace from the row when needed.
 */
export const Route = createFileRoute(
  "/public/dashboards/$workspaceSlug/$dataPageId",
)({
  loader: ({ params }): never => {
    throw redirect({
      to: "/d/$slugOrId",
      params: { slugOrId: params.dataPageId as DataPage.Id },
      replace: true,
    });
  },
});
