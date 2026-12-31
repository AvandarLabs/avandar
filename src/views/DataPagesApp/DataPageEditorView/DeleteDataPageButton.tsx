import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconTrash } from "@tabler/icons-react";
import { useNavigate } from "@tanstack/react-router";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { getNuxWorkspaceArtifactsQueryKey } from "@/clients/NuxProgressClient/NuxProgressClient";
import { NuxEvents } from "@/components/Nux/NuxEvents/NuxEvents";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { DATA_PAGE_TOOLBAR_BUTTON_SIZE } from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorView.constants";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactElement } from "react";

type Props = {
  workspaceSlug: string;
  dataPageId: DataPage.Id | undefined;
};

type DeleteConfirmationCopy = {
  notLoaded: string;
  title: string;
  body: string;
  confirm: string;
  cancel: string;
};

function useDeleteDataPage(
  options: Readonly<Props & { successMessage: string }>,
): {
  deleteDataPage: (options: Readonly<{ id: DataPage.Id }>) => void;
  isDeleting: boolean;
} {
  const navigate = useNavigate();
  const [deleteDataPage, isDeleting] = DataPageClient.useFullDelete({
    queriesToInvalidate: options.dataPageId
      ? [
          DataPageClient.QueryKeys.getAll(),
          DataPageClient.QueryKeys.getById({ id: options.dataPageId }),
          getNuxWorkspaceArtifactsQueryKey(),
        ]
      : [getNuxWorkspaceArtifactsQueryKey()],
    onSuccess: async () => {
      if (options.dataPageId) {
        NuxEvents.emit("data_page.deleted", {
          dataPageId: options.dataPageId,
        });
      }
      notifySuccess(options.successMessage);
      await navigate({
        to: "/$workspaceSlug/dashboards",
        params: { workspaceSlug: options.workspaceSlug },
      });
    },
  });
  return { deleteDataPage, isDeleting };
}

function _openDeleteConfirmation(
  options: Readonly<{
    dataPageId: DataPage.Id | undefined;
    deleteDataPage: (options: Readonly<{ id: DataPage.Id }>) => void;
    copy: DeleteConfirmationCopy;
  }>,
): void {
  if (!options.dataPageId) {
    notifyError({ message: options.copy.notLoaded });
    return;
  }
  const dataPageId = options.dataPageId;
  modals.openConfirmModal({
    title: options.copy.title,
    children: options.copy.body,
    labels: {
      confirm: options.copy.confirm,
      cancel: options.copy.cancel,
    },
    confirmProps: { color: "danger" },
    onConfirm: () => {
      options.deleteDataPage({ id: dataPageId });
    },
  });
}

/** Deletes the active data page after an irreversible-action confirmation. */
export function DeleteDataPageButton({
  workspaceSlug,
  dataPageId,
}: Readonly<Props>): ReactElement {
  const { t } = useLingui();
  const { deleteDataPage, isDeleting } = useDeleteDataPage({
    dataPageId,
    workspaceSlug,
    successMessage: t`Dashboard deleted successfully!`,
  });

  return (
    <Button
      size={DATA_PAGE_TOOLBAR_BUTTON_SIZE}
      variant="light"
      color="danger"
      leftSection={<IconTrash size={16} />}
      loading={isDeleting}
      disabled={!dataPageId}
      onClick={() => {
        _openDeleteConfirmation({
          dataPageId,
          deleteDataPage,
          copy: {
            notLoaded: t`Dashboard is not loaded yet.`,
            title: t`Delete dashboard?`,
            body: t`This cannot be undone.`,
            confirm: t`Delete`,
            cancel: t`Cancel`,
          },
        });
      }}
    >
      <Trans>Delete</Trans>
    </Button>
  );
}
