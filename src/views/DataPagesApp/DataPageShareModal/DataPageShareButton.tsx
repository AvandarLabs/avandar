import { Tooltip } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Box, Button } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconShare } from "@tabler/icons-react";
import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import { useShareButtonState } from "@/components/permissions/useShareButtonState";
import { DataPageShareModal } from "@/views/DataPagesApp/DataPageShareModal/DataPageShareModal";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ButtonProps } from "@mantine/core";
import type { MouseEvent, ReactNode } from "react";

type Props = {
  dataPage: DataPage.T | undefined;
  hasUnsavedChanges: boolean;
  size?: ButtonProps["size"];
};

/**
 * Opens the merged share and publish modal for one data page.
 *
 * The modal id is derived from the data page id so a second click on the same
 * button reuses the open modal instead of stacking another copy on top of it.
 *
 * @param options.title Localised, because a module-level helper cannot call
 *   `useLingui`.
 */
function _openDataPageShareModal(
  options: Readonly<{
    dataPage: DataPage.T;
    hasUnsavedChanges: boolean;
    title: string;
  }>,
): void {
  const { dataPage, hasUnsavedChanges, title } = options;
  const modalId = `share-data-page-${dataPage.id}`;
  modals.open({
    modalId,
    title,
    size: "lg",
    children: (
      <DataPageShareModal
        dataPage={dataPage}
        hasUnsavedChanges={hasUnsavedChanges}
        onClose={() => {
          modals.close(modalId);
        }}
      />
    ),
  });
}

function _getShareButtonColor(
  dataPage: DataPage.T | undefined,
): string | undefined {
  if (dataPage === undefined || dataPage.visibility === "draft") {
    return undefined;
  }
  return dataPage.visibility === "public" ? "orange" : "teal";
}

/**
 * Opens the merged share and publish modal.
 *
 * This is the toolbar's only sharing control: publishing lives inside the
 * modal, so a data page's audience is chosen in exactly one place.
 *
 * It opens at `editor`, not `admin`: publishing to your own workspace is
 * ordinary editing work. The modal itself renders the sharing half read-only
 * for anyone below admin.
 *
 * The filled variant signals that the data page is published, so a draft is
 * distinguishable from a live data page without opening the modal.
 */
export function DataPageShareButton(props: Readonly<Props>): ReactNode {
  const { dataPage, hasUnsavedChanges, size } = props;
  const { t } = useLingui();
  const { isDisabled, tooltip } = useShareButtonState({
    resourceType: "data_page",
    resourceId: dataPage?.id,
    minRole: "editor",
  });
  const isPublished =
    dataPage !== undefined && dataPage.visibility !== "draft";
  const onShareClick = (event: MouseEvent): void => {
    if (!dataPage || isDisabled) {
      event.preventDefault();
      return;
    }
    const resourceName = dataPage.name;
    _openDataPageShareModal({
      dataPage,
      hasUnsavedChanges,
      title: t`Share “${resourceName}”`,
    });
  };
  return (
    <Box
      component="span"
      display="inline-flex"
      {...NuxAnchors.props(NuxAnchors.ids.dataPageShareButton)}
    >
      <Tooltip label={tooltip}>
        <Button
          size={size}
          variant={isPublished ? "filled" : "default"}
          color={_getShareButtonColor(dataPage)}
          leftSection={<IconShare size={16} />}
          data-disabled={isDisabled || undefined}
          aria-disabled={isDisabled || undefined}
          onClick={onShareClick}
        >
          <Trans>Share</Trans>
        </Button>
      </Tooltip>
    </Box>
  );
}
