import { useLingui } from "@lingui/react/macro";
import { IconPlus } from "@tabler/icons-react";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { BlockGrip } from "@/views/DataPageView/page/BlockHandles/BlockGrip/BlockGrip";
import { HandleButton } from "@/views/DataPageView/page/BlockHandles/HandleButton";
import css from "@/views/DataPageView/page/BlockHandles/LineHandles/LineHandles.module.css";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { HandledBlock } from "@/views/DataPageView/page/BlockHandles/measureHandledBlock";
import type { ReactNode } from "react";

type Props = { block: HandledBlock };

/**
 * The plus and the grip in the margin beside a block across the page. Those of
 * a row or box are further out, because the grip of the first block in it is
 * right beside that block.
 */
export function LineHandles({ block }: Props): ReactNode {
  const { t } = useLingui();
  const { editor } = useDataPageEditorSession();
  const { position, top, lineHeight, hasBlocksInside } = block;
  return (
    <div
      data-block-handles="line"
      data-outside={hasBlocksInside || undefined}
      className={css.lineHandles}
      style={{ top, height: lineHeight }}
    >
      <HandleButton
        label={t`Add below`}
        className={css.lineHandlesAdd}
        onClick={() => {
          AddLine.open(editor.view, position);
        }}
        icon={<IconPlus size={16} aria-hidden />}
      />
      <BlockGrip position={position} />
    </div>
  );
}
