import { useLingui } from "@lingui/react/macro";
import { Box } from "@mantine/core";
import { useEffect, useMemo } from "react";
import { createDraftPictureSource } from "@/clients/dataPages/pictures/DataPagePictureSource";
import { pageReloads } from "@/views/DataPageView/notices/ReloadNotice/pageReloads";
import { DataPagePictureSourceContext } from "@/views/DataPageView/pictures/DataPagePictureSourceContext";
import { LiveDataPageReader } from "@/views/DataPageView/reader/LiveDataPageReader";
import { DraftNotice } from "./DraftNotice";
import css from "./DraftReaderPage.module.css";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { User } from "$/models/User/User";
import type { ReactNode } from "react";

type Props = {
  accountId: User.Id;
  canEdit: boolean;
  dataPageId: DataPage.Id;
  document: DataPageDocument.T;
  tileId?: string;
  workspaceSlug: string;
};

/** Supplies the opened draft's live data, pictures, and preview actions. */
export function DraftReaderPage({
  accountId,
  canEdit,
  dataPageId,
  document,
  tileId,
  workspaceSlug,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const pictureSource = useMemo(() => {
    return createDraftPictureSource({
      dataPageId,
      expectedAccountId: accountId,
    });
  }, [dataPageId, accountId]);
  useEffect(
    function clearReloadMark() {
      pageReloads.clear(dataPageId);
    },
    [dataPageId],
  );

  return (
    <Box
      className={css.draftReaderPage}
      bg="var(--ava-surface-raised)"
      mih="calc(100dvh - var(--ava-shell-main-offset-top, 0px))"
    >
      <DataPagePictureSourceContext.Provider value={pictureSource}>
        <LiveDataPageReader
          document={document}
          tileId={tileId}
          notice={
            <DraftNotice
              canEdit={canEdit}
              workspaceSlug={workspaceSlug}
              dataPageId={dataPageId}
              notice={t`Draft. Only people who can edit this page can see it.`}
              editLabel={t`Edit`}
            />
          }
        />
      </DataPagePictureSourceContext.Provider>
    </Box>
  );
}
