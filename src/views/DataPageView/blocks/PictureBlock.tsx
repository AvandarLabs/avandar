import { LockedBlockView } from "@/views/DataPageView/editor/nodeViews/LockedBlockView/LockedBlockView";
import type { ReactNodeViewProps } from "@tiptap/react";
import type { ReactNode } from "react";

/** The locked picture placeholder in the page editor. */
export function PictureBlock(props: ReactNodeViewProps): ReactNode {
  return <LockedBlockView {...props} />;
}
