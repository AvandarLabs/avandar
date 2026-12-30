import { useLingui } from "@lingui/react/macro";
import { IconGripVertical, IconPlus } from "@tabler/icons-react";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import css from "@/views/DataPageView/page/BlockHandles/BlockHandles.module.css";
import { HandleButton } from "@/views/DataPageView/page/BlockHandles/HandleButton";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { HandledBlock } from "@/views/DataPageView/page/BlockHandles/useBlockHandles/useBlockHandles";
import type { ReactNode } from "react";

type Props = {
  block: HandledBlock;
  onFocusChange: (hasFocus: boolean) => void;
};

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
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onFocus={() => {
        onFocusChange(true);
      }}
      onBlur={({ currentTarget, relatedTarget }) => {
        onFocusChange(currentTarget.contains(relatedTarget));
      }}
      className={css.blockHandles}
      style={{ top, height: lineHeight }}
    >
      <HandleButton
        label={t`Add below`}
        className={css.blockHandlesAdd}
        onClick={() => {
          AddLine.open(editor.view, position);
        }}
        icon={<IconPlus size={16} aria-hidden />}
      />
      <HandleButton
        label={t`Select`}
        onClick={() => {
          selectDataPageBlock(editor.view, position);
        }}
        icon={<IconGripVertical size={16} aria-hidden />}
      />
    </div>
  );
}
