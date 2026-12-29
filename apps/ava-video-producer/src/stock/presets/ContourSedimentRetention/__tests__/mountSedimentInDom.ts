import { JSDOM } from "jsdom";
import { type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { commitReact } from "../../../../../tests/helpers/commitReact/commitReact";
import type { TestContext } from "node:test";

const SVG = "http://www.w3.org/2000/svg";

/** A clip kept mounted while its frame changes, as a player keeps it. */
export type MountedSediment = {
  /** Draws an element into the mounted tree and returns its markup. */
  draw: (element: ReactNode) => Promise<string>;
  /** Draws an element into a tree of its own and returns its markup. */
  drawFresh: (element: ReactNode) => Promise<string>;
};

/** Attributes in one order, since a mounted tree appends the ones it gains. */
function _getSortedMarkup(container: Element): string {
  const copy = container.cloneNode(true) as Element;
  copy.querySelectorAll("*").forEach((element) => {
    const attributes = Array.from(element.attributes).sort((first, second) => {
      return first.name.localeCompare(second.name);
    });
    attributes.forEach((attribute) => {
      element.removeAttributeNode(attribute);
    });
    attributes.forEach((attribute) => {
      element.setAttributeNode(attribute);
    });
  });
  return copy.innerHTML;
}

/**
 * Mounts one React tree whose components keep their state between draws, so
 * a test can seek the way a player does instead of starting over each time.
 */
export function mountSedimentInDom(context: TestContext): MountedSediment {
  const dom = new JSDOM("<main></main>");
  const globals = { window: dom.window };
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, globals);
  context.after(() => {
    Object.keys(globals).forEach((key) => {
      const descriptor = previous[key];
      if (descriptor) {
        Object.defineProperty(globalThis, key, descriptor);
      } else {
        Reflect.deleteProperty(globalThis, key);
      }
    });
    dom.window.close();
  });
  const makeTree = () => {
    const container = dom.window.document.createElementNS(SVG, "svg");
    const root = createRoot(container);
    return {
      draw: async (element: ReactNode) => {
        await commitReact(() => {
          root.render(element);
        });
        return _getSortedMarkup(container);
      },
      unmount: () => {
        return commitReact(() => {
          root.unmount();
        });
      },
    };
  };
  const retained = makeTree();
  return {
    draw: retained.draw,
    drawFresh: async (element) => {
      const fresh = makeTree();
      const markup = await fresh.draw(element);
      await fresh.unmount();
      return markup;
    },
  };
}
