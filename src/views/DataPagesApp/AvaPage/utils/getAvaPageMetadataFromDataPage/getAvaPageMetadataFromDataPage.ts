import { assertIsDefined } from "@avandar/utils";
import { match, P } from "ts-pattern";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaPageMetadata } from "@/views/DataPagesApp/AvaPage/useAvaPageMetadata";

/** Where a data page is rendered. */
export type AvaPageSurface = "editor" | "preview" | "published";

type DataPageMetadataSource = Pick<
  DataPage.T,
  "id" | "snapshotRevision" | "updatedAt" | "visibility" | "workspaceId"
>;

function _getSnapshotRevision(
  dataPage: Readonly<DataPageMetadataSource>,
): string {
  assertIsDefined(dataPage.snapshotRevision, { name: "snapshotRevision" });
  return dataPage.snapshotRevision;
}

/**
 * Gets the data page data source for a rendering surface.
 *
 * The editor reads live workspace data. Previews and published routes read a
 * snapshot when one exists, while draft previews continue to read live data.
 */
export function getAvaPageMetadataFromDataPage(
  options: Readonly<{
    dataPage: DataPageMetadataSource;
    surface: AvaPageSurface;
  }>,
): AvaPageMetadata {
  const { dataPage, surface } = options;
  return match(surface)
    .with("editor", () => {
      return {
        auth: "workspace" as const,
        workspaceId: dataPage.workspaceId,
        dataPageId: dataPage.id,
      };
    })
    .with(P.union("preview", "published"), () => {
      return match(dataPage.visibility)
        .with("draft", () => {
          return {
            auth: "workspace" as const,
            workspaceId: dataPage.workspaceId,
            dataPageId: dataPage.id,
          };
        })
        .with("public", () => {
          return {
            auth: "public" as const,
            workspaceId: undefined,
            dataPageId: dataPage.id,
            snapshotRevision: _getSnapshotRevision(dataPage),
          };
        })
        .with("workspace", () => {
          return {
            auth: "workspace_published" as const,
            workspaceId: dataPage.workspaceId,
            dataPageId: dataPage.id,
            snapshotRevision: _getSnapshotRevision(dataPage),
          };
        })
        .exhaustive();
    })
    .exhaustive();
}
