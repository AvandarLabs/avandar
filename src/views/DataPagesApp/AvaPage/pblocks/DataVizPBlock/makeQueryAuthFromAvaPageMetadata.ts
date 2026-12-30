import { match } from "ts-pattern";
import type { StructuredQueryAuth } from "@/clients/queries/runStructuredQuery/runStructuredQuery.types";
import type { AvaPageMetadata } from "@/views/DataPagesApp/AvaPage/useAvaPageMetadata";
/**
 * Builds the `StructuredQueryAuth` for a query a data page block runs, from
 * the page's metadata: the workspace ID on a workspace page, or the data page
 * ID and snapshot revision on a public or published page. Use it wherever a
 * block runs SQL, for example to fetch a chart's rows.
 */
export function makeQueryAuthFromAvaPageMetadata(
  metadata: Readonly<AvaPageMetadata>,
): StructuredQueryAuth {
  return match(metadata)
    .with({ auth: "workspace" }, ({ workspaceId }) => {
      return { auth: "workspace" as const, workspaceId };
    })
    .with({ auth: "public" }, ({ dataPageId, snapshotRevision }) => {
      return {
        auth: "public" as const,
        publicAvaPageId: dataPageId,
        snapshotRevision,
      };
    })
    .with(
      { auth: "workspace_published" },
      ({ dataPageId, snapshotRevision }) => {
        return {
          auth: "workspace_published" as const,
          publicAvaPageId: dataPageId,
          snapshotRevision,
        };
      },
    )
    .exhaustive();
}
