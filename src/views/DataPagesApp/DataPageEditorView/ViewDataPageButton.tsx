import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Tooltip } from "@mantine/core";
import { IconEye } from "@tabler/icons-react";
import { useNavigate } from "@tanstack/react-router";
import { DATA_PAGE_TOOLBAR_BUTTON_SIZE } from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorView.constants";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactElement } from "react";

type Props = {
  workspaceSlug: string;
  dataPageId: DataPage.Id | undefined;
  /**
   * When true, the View button warns the user that previewing now will
   * lose unsaved Puck edits (preview reads the persisted config).
   */
  hasUnsavedChanges?: boolean;
};

/**
 * Opens the data page in a read-only preview using the same renderer the
 * public route uses. The preview route is auth-gated, so the data page
 * does not need to be published first: fixing the long-standing bug
 * where "View" only worked after "Publish".
 */
export function ViewDataPageButton({
  workspaceSlug,
  dataPageId,
  hasUnsavedChanges,
}: Props): ReactElement {
  const { t } = useLingui();
  const navigate = useNavigate();

  return (
    <Tooltip
      label={t`Unsaved changes will not appear in preview. Save first.`}
      disabled={!hasUnsavedChanges}
    >
      <Button
        size={DATA_PAGE_TOOLBAR_BUTTON_SIZE}
        variant="default"
        leftSection={<IconEye size={16} />}
        disabled={!dataPageId}
        onClick={() => {
          if (!dataPageId) {
            return;
          }
          navigate({
            to: "/$workspaceSlug/dashboards/preview/$dataPageId",
            params: { workspaceSlug, dataPageId },
          });
        }}
      >
        <Trans>View</Trans>
      </Button>
    </Tooltip>
  );
}
