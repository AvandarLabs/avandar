import { CanvasArea } from "@/views/DataPageView/blocks/CanvasArea";
import { PictureBlock } from "@/views/DataPageView/blocks/PictureBlock";
import { LockedBlockView } from "@/views/DataPageView/editor/nodeViews/LockedBlockView/LockedBlockView";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNodeViewProps } from "@tiptap/react";
import type { ComponentType, ReactNode } from "react";

/** Dedicated views for locked block types in the page editor. */
const LOCKED_BLOCK_VIEWS: Partial<
  Record<DataPageDocument.Block["type"], ComponentType<ReactNodeViewProps>>
> = {
  image: PictureBlock,
  canvas: CanvasArea,
};

/** Chooses the locked block placeholder for the editor. */
export function LockedBlockNodeView(props: ReactNodeViewProps): ReactNode {
  const blockType = props.node.attrs.block?.type as
    | DataPageDocument.Block["type"]
    | undefined;
  const View = (blockType && LOCKED_BLOCK_VIEWS[blockType]) || LockedBlockView;
  return <View {...props} />;
}
