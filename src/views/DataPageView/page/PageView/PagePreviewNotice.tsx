import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Anchor } from "@mantine/core";
import { hashKey } from "@tanstack/react-query";
import { useMemo } from "react";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { usePageReload } from "@/views/DataPageView/notices/ReloadNotice/ReloadNotice";
import { getViewSpots } from "./getViewSpots/getViewSpots";
import { hasReadableContent } from "./hasReadableContent";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

type Props = {
  document: DataPageDocument.T;
  choices: FilterChoices;
  dataPageId: DataPage.Id | undefined;
  onShowSpot: (blockId: string) => void;
};

function useUnsupportedPreview(
  dataPageId: DataPage.Id | undefined,
): () => ReactNode {
  const { t } = useLingui();
  const { alreadyTried, isReloading, isOffline, onReload } =
    usePageReload(dataPageId);
  return () => {
    return (
      <>
        {t`One part can't be shown in this version of Avandar.`}{" "}
        {alreadyTried ? (
          t`This page can't be opened here yet. Ask your workspace admin.`
        ) : (
          <Anchor
            component="button"
            type="button"
            disabled={isReloading}
            onClick={() => {
              void onReload();
            }}
          >{t`Reload`}</Anchor>
        )}
        {isOffline ? (
          <>
            {" "}
            <span role="status">{t`No connection. Check your internet, then choose "Reload" again.`}</span>
          </>
        ) : null}
      </>
    );
  };
}

function usePreviewContent(document: DataPageDocument.T) {
  return useMemo(() => {
    const hasUnsupportedBlock = DataPageDocument.getBlocksInReadingOrder(
      document,
    ).some((block) => {
      return block.type === "unknown";
    });
    return {
      hasUnknownBlock: hasUnsupportedBlock,
      spots: getViewSpots(document),
      hasContent: hasReadableContent(document),
      defaults: FilterChoices.fromDocument(document),
    };
  }, [document]);
}

/**
 * Explains what PageReaderView leaves out and how the author can address it.
 */
export function PagePreviewNotice({
  document,
  choices,
  dataPageId,
  onShowSpot,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const renderUnsupported = useUnsupportedPreview(dataPageId);
  const { hasUnknownBlock, spots, hasContent, defaults } =
    usePreviewContent(document);

  if (hasUnknownBlock) {
    return renderUnsupported();
  }

  const first = spots[0];
  if (first) {
    return (
      <>
        {plural(spots.length, {
          one: "# empty spot is left out.",
          other: "# empty spots are left out.",
        })}{" "}
        <Anchor
          component="button"
          type="button"
          onClick={() => {
            onShowSpot(first.blockId);
          }}
        >
          {t`Show the first`}
        </Anchor>
      </>
    );
  }

  if (hashKey([choices]) !== hashKey([defaults])) {
    return t`Filters you try here don't change the page.`;
  }
  return hasContent ? null : t`There is nothing to read yet.`;
}
