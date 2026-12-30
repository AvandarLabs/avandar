import { Trans } from "@lingui/react/macro";
import { IconLock } from "@tabler/icons-react";
import { NodeViewWrapper } from "@tiptap/react";
import css from "@/views/DataPageView/editor/nodeViews/LockedBlockView/LockedBlockView.module.css";
import type { ReactNodeViewProps } from "@tiptap/react";
import type { ReactNode } from "react";

/**
 * Stands in for a block this editor cannot change. The block can still be
 * deleted, and is otherwise saved as it was found.
 */
export function LockedBlockView({ node }: ReactNodeViewProps): ReactNode {
  return (
    <NodeViewWrapper
      className={css.lockedBlock}
      contentEditable={false}
      data-tile-id={node.attrs.block?.id}
    >
      <IconLock size={16} aria-hidden />
      <span>
        <Trans>This part can't be changed here. It's kept as it is.</Trans>
      </span>
    </NodeViewWrapper>
  );
}
