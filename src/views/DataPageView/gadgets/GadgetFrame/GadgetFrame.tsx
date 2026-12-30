import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import { DataFrame } from "./DataFrame";
import { PlainFrame } from "./PlainFrame";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { ReactNode } from "react";

/** Draws a named block, its controls, and its current data state. */
export function GadgetFrame(props: Readonly<GadgetFrameProps>): ReactNode {
  const view = GadgetViews.get(props.block.kind);
  if (view?.drawing.type === "plain") {
    return <PlainFrame {...props} view={view} Body={view.drawing.Body} />;
  }
  return <DataFrame {...props} view={view} />;
}
