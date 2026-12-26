import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Tooltip } from "@mantine/core";
import { IconGripVertical, IconPlus } from "@tabler/icons-react";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine";
import css from "@/views/DataPageView/page/BlockHandles/BlockHandles.module.css";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { HandledBlock } from "@/views/DataPageView/page/BlockHandles/useBlockHandles";
import type { ReactNode } from "react";

type Props = { block: HandledBlock; onFocusChange: (hasFocus: boolean) => void };

/**
 * The plus and the grip in the margin beside a block. Neither is a tab stop,
 * because typing `/` and Escape do the same from the keyboard.
 */
export function BlockHandles({ block, onFocusChange }: Props): ReactNode {
  const { t } = useLingui();
  const { editor } = useDataPageEditorSession();
  const { position, top, lineHeight } = block;
  return (
    <div
      data-block-handles=""
      onMouseDown={(event) => { event.preventDefault(); }}
      onFocus={() => { onFocusChange(true); }}
      onBlur={({ currentTarget, relatedTarget }) => { onFocusChange(currentTarget.contains(relatedTarget)); }}
      className={css.handles}
      style={{ top, height: lineHeight }}
    >
      <Tooltip label={t`Add below`}>
        <ActionIcon
          variant="subtle"
          color="neutral"
          size={24}
          tabIndex={-1}
          className={css.add}
          aria-label={t`Add below`}
          onClick={() => {
            AddLine.open(editor.view, position);
          }}
        >
          <IconPlus size={16} aria-hidden />
        </ActionIcon>
      </Tooltip>
      <Tooltip label={t`Select`}>
        <ActionIcon
          variant="subtle"
          color="neutral"
          size={24}
          tabIndex={-1}
          aria-label={t`Select`}
          onClick={() => {
            selectDataPageBlock(editor.view, position);
          }}
        >
          <IconGripVertical size={16} aria-hidden />
        </ActionIcon>
      </Tooltip>
    </div>
  );
}
