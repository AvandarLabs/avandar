import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import { DataFrame } from "./DataFrame";
import { PlainFrame } from "./PlainFrame";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { ReactNode } from "react";

/** Draws a named block, its controls, and its current data state. */
export function GadgetFrame({
  block,
  ...frameProps
}: Readonly<GadgetFrameProps>): ReactNode {
  const view = GadgetViews.get(block.kind);
  if (view?.drawing.type === "plain") {
    return (
      <PlainFrame
        block={block}
        {...frameProps}
        view={view}
        Body={view.drawing.Body}
      />
    );
  }
  return <DataFrame block={block} {...frameProps} view={view} />;
}
