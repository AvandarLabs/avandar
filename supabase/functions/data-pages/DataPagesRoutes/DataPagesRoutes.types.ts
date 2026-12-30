import type { APITypeDef } from "@sbfn/_shared/MiniServer/api.types.ts";

/** Reasons a requested data page slug cannot be used. */
export type DataPageSlugValidationReason =
  | "empty"
  | "spaces"
  | "invalid_characters"
  | "too_short"
  | "too_long"
  | "taken"
  /**
   * The slug is shaped like a UUID. `/d/<slugOrId>` resolves a UUID-shaped
   * segment as a data page id, so a slug of that shape would be unreachable
   * and would shadow a real data page.
   */
  | "reserved";

/** The audience a slug is being validated for. */
export type DataPageSlugVisibility = "workspace" | "public";

/** Response returned for an invalid public data page slug. */
export type DataPageSlugValidationFailure = {
  isValid: false;
  reason: DataPageSlugValidationReason;
  limit?: number;
};

/** HTTP contract for data-page-specific edge routes. */
export type DataPagesApi = APITypeDef<
  "data_pages",
  ["/validate-slug"],
  {
    /**
     * Check whether a data page slug is available for the given audience.
     *
     * Slugs live in two namespaces, because they are served from two URLs:
     * `public` slugs are globally unique (`/d/<slug>`), `workspace` slugs are
     * unique within their workspace (`/<workspaceSlug>/d/<slug>`).
     *
     * `dataPageId` excludes the data page being edited from the "already
     * taken" check, so re-publishing with the same slug still validates. It is
     * REQUIRED when `visibility` is `workspace`, because the workspace to
     * scope to is derived from it rather than trusted from the request.
     */
    "/validate-slug": {
      POST: {
        body: {
          slug: string;
          dataPageId?: string;
          visibility: DataPageSlugVisibility;
        };
        returnType:
          | {
              isValid: true;
            }
          | DataPageSlugValidationFailure;
      };
    };
  }
>;
