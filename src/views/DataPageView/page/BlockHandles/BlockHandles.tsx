import { BlockGrip } from "@/views/DataPageView/page/BlockHandles/BlockGrip/BlockGrip";
import css from "@/views/DataPageView/page/BlockHandles/BlockHandles.module.css";
import { LineHandles } from "@/views/DataPageView/page/BlockHandles/LineHandles/LineHandles";
import { SpaceHandle } from "@/views/DataPageView/page/BlockHandles/SpaceHandle/SpaceHandle";
import type { HandledBlock } from "@/views/DataPageView/page/BlockHandles/measureHandledBlock";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  /** The block across the page, which has its handles in the margin. */
  line: HandledBlock | undefined;

  /** The block inside a column or box, which has a grip on its corner. */
  inner: HandledBlock | undefined;
  onFocusChange: (hasFocus: boolean) => void;
};

/**
 * The handles of the blocks the pointer is at. None is a tab stop, because
 * typing `/` and the block menu do the same from the keyboard.
 */
export function BlockHandles({ line, inner, onFocusChange }: Props): ReactNode {
  return (
    <div
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onFocus={() => {
        onFocusChange(true);
      }}
      onBlur={({ currentTarget, relatedTarget }) => {
        onFocusChange(currentTarget.contains(relatedTarget));
      }}
    >
      {line ? (
        <>
          <SpaceHandle block={line} />
          <LineHandles block={line} />
        </>
      ) : null}
      {inner ? (
        <div
          data-block-handles="inner"
          className={css.blockHandlesInner}
          style={
            {
              top: inner.top,
              height: inner.lineHeight,
              insetInlineStart: inner.inlineStart,
              "--block-grip-inline-size":
                inner.gripWidth && `${inner.gripWidth}px`,
            } as CSSProperties
          }
        >
          <BlockGrip position={inner.position} />
        </div>
      ) : null}
    </div>
  );
}
