import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { isNewFormatConfig } from "@/clients/dataPages/drafts/isNewFormatConfig/isNewFormatConfig";
import type { DataPage } from "$/models/DataPage/DataPage";

/**
 * Checks that a chat target still stores its blocks in the workspace page's
 * config. `addAgentDataPageBlock` and `confirmAgentDataPageCard` use this for
 * references that carry only a page ID and name.
 */
export async function isLegacyAgentDataPage(
  options: Readonly<{ workspaceId: string; dataPageId: string }>,
): Promise<boolean> {
  const page = await DataPageClient.getById({
    id: options.dataPageId as DataPage.Id,
  });
  return (
    page?.workspaceId === options.workspaceId && !isNewFormatConfig(page.config)
  );
}
