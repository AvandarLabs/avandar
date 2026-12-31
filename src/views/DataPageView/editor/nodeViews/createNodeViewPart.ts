import { ReactRenderer } from "@tiptap/react";
import type { Editor } from "@tiptap/core";
import type { ComponentType } from "react";

/** A React component inside a node view that draws itself. */
type NodeViewPart = {
  element: HTMLElement;

  /** Shows the component or takes it away. */
  setIsShown: (isShown: boolean) => void;

  /** Has to be called when the node view goes. */
  destroy: () => void;
};

/**
 * Makes a place in a node view for a React component, such as a row of
 * buttons, which is there only while it is needed.
 */
export function createNodeViewPart<Props extends object>(
  options: Readonly<{
    editor: Editor;
    component: ComponentType<Props>;
    props: Props;
  }>,
): NodeViewPart {
  const { editor, component, props } = options;
  const element = document.createElement("div");
  element.contentEditable = "false";
  let renderer: ReactRenderer | undefined;
  const destroy = () => {
    renderer?.destroy();
    renderer = undefined;
    element.replaceChildren();
  };
  return {
    element,
    destroy,
    setIsShown: (isShown) => {
      if (!isShown) {
        destroy();
      } else if (!renderer) {
        renderer = new ReactRenderer(component, { editor, props });
        element.append(renderer.element);
      }
    },
  };
}
