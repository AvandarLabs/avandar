import { JSDOM } from "jsdom";
import { createRoot } from "react-dom/client";
import { commitReact } from "../../../../../../tests/helpers/commitReact/commitReact";
import type { TestContext } from "node:test";
import type { ReactNode } from "react";

const SVG = "http://www.w3.org/2000/svg";

/** A session kept mounted while its frame changes, as a player keeps it. */
export type MountedSession = {
  /** Draws an element into the mounted tree and returns its markup. */
  draw: (element: ReactNode) => Promise<string>;
  /** Draws an element into a tree of its own and returns its markup. */
  drawFresh: (element: ReactNode) => Promise<string>;
};

/**
 * Markup with the attributes of every element in one order. A mounted tree
 * appends an attribute it gains, where a new tree writes it in place.
 */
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

/** Puts the page's globals in place and restores the old ones afterwards. */
function _installGlobals({
  context,
  dom,
}: Readonly<{ context: TestContext; dom: JSDOM }>): void {
  const globals = { window: dom.window };
  const previousGlobals = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, globals);
  context.after(() => {
    Object.keys(globals).forEach((key) => {
      const descriptor = previousGlobals[key];
      if (descriptor) {
        Object.defineProperty(globalThis, key, descriptor);
      } else {
        Reflect.deleteProperty(globalThis, key);
      }
    });
    dom.window.close();
  });
}

/**
 * Mounts one React tree whose components keep their state between draws, so
 * a test can seek the way a player does instead of starting over each time.
 */
export function mountSessionInDom(context: TestContext): MountedSession {
  const dom = new JSDOM("<main></main>");
  _installGlobals({ context, dom });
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
