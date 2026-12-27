import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Tooltip } from "@mantine/core";
import { IconGripVertical } from "@tabler/icons-react";
import { useSyncExternalStore } from "react";
import { isBox } from "@/views/DataPageView/layout/BlockMoves/fitBlock";
import css from "@/views/DataPageView/page/BlockHandles/BlockHandles.module.css";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { ReactNode } from "react";

type Props = {
  /** Where the block starts. */
  position: number;
};

/** Moves a block when it is dragged, and opens its menu when it is clicked. */
export function BlockGrip({ position }: Props): ReactNode {
  const { t } = useLingui();
  const { editor, interactions } = useDataPageEditorSession();
  const { isMenuOpen } = useSyncExternalStore(
    interactions.subscribe,
    interactions.getSnapshot,
  );
  const { view } = editor;
  const block = view.state.doc.nodeAt(position);
  const isCallout = block !== null && isBox(block);
  const isRow = block?.type.name === "row";
  return (
    <Tooltip
      label={
        isCallout
          ? t`Drag the callout to move it, or click to change its look`
          : isRow
            ? t`Drag the row to move it, or click for options`
            : t`Drag to move, or click for options`
      }
      disabled={isMenuOpen}
    >
      <ActionIcon
        variant="subtle"
        color="neutral"
        size="var(--block-grip-inline-size, var(--block-grip-size))"
        tabIndex={-1}
        className={css.blockHandlesGrip}
        aria-label={
          isCallout
            ? t`Move callout or change its look`
            : isRow
              ? t`Move row and options`
              : t`Move and options`
        }
        aria-haspopup="menu"
        onPointerDown={(event) => {
          if (event.button === 0) {
            event.preventDefault();
            interactions.pressGrip({
              view,
              position,
              event: event.nativeEvent,
            });
          }
        }}
      >
        <IconGripVertical size={16} aria-hidden />
      </ActionIcon>
    </Tooltip>
  );
}
