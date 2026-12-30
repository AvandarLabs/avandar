import { LockedBlockView } from "@/views/DataPageView/editor/nodeViews/LockedBlockView/LockedBlockView";
import type { ReactNodeViewProps } from "@tiptap/react";
import type { ReactNode } from "react";

/** The locked canvas placeholder in the page editor. */
export function CanvasArea(props: ReactNodeViewProps): ReactNode {
  return <LockedBlockView {...props} />;
}
