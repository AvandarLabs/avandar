import type { DataPage } from "$/models/DataPage/DataPage";
import type { PublishedVisibility } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";

/**
 * The dataPageId-based URL is always valid for any published data page.
 * The vanity URL is only valid when the data page has been published with
 * a slug. We return both so the publish modal can let the user pick which
 * to copy / QR-encode.
 */
export type ShareUrls = {
  canonical: string;
  vanity: string | undefined;
  /** Origin and path up to the slug or id, including the trailing slash. */
  pathPrefix: string;
};

function _origin(): string {
  if (typeof window !== "undefined" && window.location) {
    return window.location.origin;
  }
  return "";
}

/**
 * Builds the canonical and optional vanity URLs for a published data page.
 *
 * The two audiences have separate URL namespaces: a public data page resolves
 * at `/d/<slugOrId>` for a visitor with no workspace context, and a
 * workspace-only one at `/<workspaceSlug>/d/<slugOrId>`.
 *
 * `canonical` is what the QR affordance encodes. It points at those routes
 * rather than the legacy `/public/dashboards/...` path, which survives only as
 * a redirect for QR codes already in circulation.
 *
 * `options` names the data page and its slug, and the workspace slug. Its
 * `visibility` is the audience the URLs are for, which is the publish TARGET
 * while editing.
 */
export function makeShareUrlsFromPublishTarget(
  options: Readonly<{
    workspaceSlug: string;
    dataPageId: DataPage.Id;
    slug: string | undefined;
    visibility: PublishedVisibility;
  }>,
): ShareUrls {
  const base = _origin().replace(/\/$/, "");
  const prefix =
    options.visibility === "public"
      ? `${base}/d`
      : `${base}/${options.workspaceSlug}/d`;
  const pathPrefix = `${prefix}/`;
  return {
    canonical: `${pathPrefix}${options.dataPageId}`,
    vanity: options.slug ? `${pathPrefix}${options.slug}` : undefined,
    pathPrefix,
  };
}
