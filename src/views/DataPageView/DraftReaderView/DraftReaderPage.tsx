import { useLingui } from "@lingui/react/macro";
import { Box, Button } from "@mantine/core";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { createDraftPictureSource } from "@/clients/dataPages/pictures/DataPagePictureSource";
import { pageReloads } from "@/views/DataPageView/notices/ReloadNotice/pageReloads";
import { PageViewLine } from "@/views/DataPageView/page/PageView/PageViewLine";
import { DataPagePictureSourceContext } from "@/views/DataPageView/pictures/DataPagePictureSourceContext";
import { LiveDataPageReader } from "@/views/DataPageView/reader/LiveDataPageReader";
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

type DraftNoticeOptions = Pick<
  Props,
  "canEdit" | "workspaceSlug" | "dataPageId"
> & {
  notice: string;
  editLabel: string;
};

function _renderDraftNotice({
  canEdit,
  workspaceSlug,
  dataPageId,
  notice,
  editLabel,
}: Readonly<DraftNoticeOptions>): ReactNode {
  return (
    <PageViewLine variant="draft" text={notice}>
      {canEdit ? (
        <Button
          renderRoot={(props) => {
            return (
              <Link
                {...props}
                to="/$workspaceSlug/dashboards/edit/$dataPageId"
                params={{ workspaceSlug, dataPageId }}
              />
            );
          }}
          color="neutral"
          variant="outline"
          size="compact-sm"
        >
          {editLabel}
        </Button>
      ) : null}
    </PageViewLine>
  );
}

/** Supplies the opened draft's live data, pictures, and preview actions. */
export function DraftReaderPage(options: Readonly<Props>): ReactNode {
  const { accountId, dataPageId, document, tileId } = options;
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
      className={css.draft}
      bg="var(--ava-surface-raised)"
      mih="calc(100dvh - var(--ava-shell-main-offset-top, 0px))"
    >
      <DataPagePictureSourceContext.Provider value={pictureSource}>
        <LiveDataPageReader
          document={document}
          tileId={tileId}
          notice={_renderDraftNotice({
            ...options,
            notice: t`Draft. Only people who can edit this page can see it.`,
            editLabel: t`Edit`,
          })}
        />
      </DataPagePictureSourceContext.Provider>
    </Box>
  );
}
