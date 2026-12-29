import { ActionIcon } from "@avandar/ui";
import { useSortable } from "@dnd-kit/react/sortable";
import { useLingui } from "@lingui/react/macro";
import { IconTrash } from "@tabler/icons-react";
import { StatusColorPicker } from "@/components/caseStatuses/StatusColorPicker/StatusColorPicker";
import { StatusDragHandle } from "@/components/caseStatuses/StatusSetEditor/StatusDragHandle";
import css from "@/components/caseStatuses/StatusSetEditor/StatusSetEditor.module.css";
import { StatusSetEditorFields } from "@/components/caseStatuses/StatusSetEditor/StatusSetEditorFields";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { StatusSetEditorActions } from "@/components/caseStatuses/StatusSetEditor/StatusSetEditor.types";
import type { ReactNode } from "react";

type Props = {
  status: ConceptStatus.Draft;
  index: number;
  isDefault: boolean;
  radioName: string;
  nameError: string | undefined;
  actions: StatusSetEditorActions;
};

function _buildRowCallbacks({
  status,
  actions,
}: Readonly<{
  status: ConceptStatus.Draft;
  actions: StatusSetEditorActions;
}>): {
  onMoveByOffset: (offset: -1 | 1) => void;
  onColorChange: (color: string) => void;
  onRemove: () => void;
} {
  return {
    onMoveByOffset: (offset) => {
      actions.moveStatus({ statusId: status.id, offset });
    },
    onColorChange: (color) => {
      actions.updateStatus({ ...status, color });
    },
    onRemove: () => {
      actions.removeStatus(status.id);
    },
  };
}

/**
 * One status in the editor: a reorder handle, its color, its name and
 * description, the default radio, and a remove button. Every control is
 * named after the status, so a screen reader user knows which row it is in.
 */
export function StatusSetEditorRow(props: Readonly<Props>): ReactNode {
  const { status, index, actions } = props;
  const { t } = useLingui();
  const sortable = useSortable({ id: status.id, index });
  const displayName = status.name.trim() || t`Untitled status`;
  const removeLabel = t`Remove ${displayName}`;
  const { onMoveByOffset, onColorChange, onRemove } = _buildRowCallbacks({
    status,
    actions,
  });

  return (
    <li
      ref={sortable.ref}
      className={css.statusSetEditorRow}
      data-dragging={sortable.isDragging}
      aria-label={displayName}
    >
      <StatusDragHandle
        statusName={displayName}
        dragHandleRef={sortable.handleRef}
        isDragging={sortable.isDragging}
        onMoveByOffset={onMoveByOffset}
      />
      <div className={css.statusSetEditorColor}>
        <StatusColorPicker
          color={status.color}
          statusName={displayName}
          onChange={onColorChange}
        />
      </div>
      <StatusSetEditorFields {...props} displayName={displayName} />
      <div className={css.statusSetEditorRemove}>
        <ActionIcon
          variant="subtle"
          color="neutral"
          tooltip={removeLabel}
          aria-label={removeLabel}
          onClick={onRemove}
        >
          <IconTrash size={14} aria-hidden />
        </ActionIcon>
      </div>
    </li>
  );
}
