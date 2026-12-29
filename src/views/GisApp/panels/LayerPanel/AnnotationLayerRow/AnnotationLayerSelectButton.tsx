import { TruncatedText } from "@avandar/ui";
import { IconPencil } from "@tabler/icons-react";
import css from "@/views/GisApp/panels/LayerPanel/AnnotationLayerRow/AnnotationLayerRow.module.css";
import type { KeyboardEvent, ReactNode } from "react";

type Props = {
  name: string;
  isSelected: boolean;
  keyboardMoveId: string;
  onSelect: () => void;
  onMoveByOffset: (offset: -1 | 1) => void;
};

function _onMoveKeyDown({
  event,
  onMoveByOffset,
}: Readonly<{
  event: KeyboardEvent<HTMLButtonElement>;
  onMoveByOffset: Props["onMoveByOffset"];
}>): void {
  if (!event.altKey) {
    return;
  }
  if (event.key === "ArrowUp") {
    event.preventDefault();
    onMoveByOffset(-1);
  }
  if (event.key === "ArrowDown") {
    event.preventDefault();
    onMoveByOffset(1);
  }
}

/** Selection and keyboard-reorder button for the pinned annotations row. */
export function AnnotationLayerSelectButton({
  name,
  isSelected,
  keyboardMoveId,
  onSelect,
  onMoveByOffset,
}: Readonly<Props>): ReactNode {
  return (
    <button
      type="button"
      className={css.annotationLayerRowSelection}
      aria-current={isSelected}
      aria-describedby={keyboardMoveId}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
      onClick={onSelect}
      onKeyDown={(event) => {
        _onMoveKeyDown({ event, onMoveByOffset });
      }}
    >
      <IconPencil size={14} stroke={1.5} />
      <TruncatedText
        className={css.annotationLayerRowSelectionName}
        fz={13}
        fw={500}
        tooltipProps={{ position: "right" }}
      >
        {name}
      </TruncatedText>
    </button>
  );
}
