import { isNewFormatConfig } from "@/clients/dataPages/drafts/isNewFormatConfig/isNewFormatConfig";
import { ReloadNotice } from "@/views/DataPageView/notices/ReloadNotice/ReloadNotice";
import { DataPageOldFormatViewer } from "./DataPageOldFormatViewer";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof DataPageOldFormatViewer>;

/**
 * Opens legacy viewer content or a public-safe notice for a new page format.
 */
export function DataPageViewerView({
  dataPage,
  ...viewerProps
}: Readonly<Props>): ReactNode {
  if (isNewFormatConfig(dataPage.config)) {
    return (
      <ReloadNotice key={dataPage.id} dataPageId={dataPage.id} withPaper />
    );
  }
  return <DataPageOldFormatViewer {...viewerProps} dataPage={dataPage} />;
}
