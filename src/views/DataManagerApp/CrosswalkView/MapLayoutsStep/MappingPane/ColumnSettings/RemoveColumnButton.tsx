import { Tooltip } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { CrosswalkAction } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { Dispatch, ReactNode } from "react";

type Props = {
  draft: CrosswalkDraft.T;
  column: CrosswalkDraft.Column;
  dispatch: Dispatch<CrosswalkAction>;
};

/**
 * Remove column. Unavailable for the only column, and while a layout the
 * user can't open may fill this one, with a tooltip saying why.
 */
export function RemoveColumnButton({
  draft,
  column,
  dispatch,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const columnName = column.name;
  const isBlocked = draft.hiddenLayoutCount !== 0;
  const explanation =
    draft.hiddenLayoutCount === undefined
      ? t`Refresh this crosswalk to check which layouts you can edit.`
      : t`Some layouts hold only datasets you can't open and may fill this column, so it can't be removed.`;
  return (
    <Tooltip label={explanation} disabled={!isBlocked}>
      <Button
        variant="subtle"
        color="danger"
        size="compact-xs"
        justify="flex-start"
        leftSection={<IconTrash size={14} aria-hidden />}
        disabled={draft.columns.length <= 1}
        // `data-disabled` rather than `disabled`, so the tooltip still
        // explains why on hover and focus.
        data-disabled={isBlocked || undefined}
        aria-disabled={isBlocked || undefined}
        aria-label={t`Remove column ${columnName}`}
        onClick={(event) => {
          if (isBlocked) {
            event.preventDefault();
            return;
          }
          dispatch({ type: "column_removed", columnId: column.id });
        }}
      >
        <Trans>Remove column</Trans>
      </Button>
    </Tooltip>
  );
}
