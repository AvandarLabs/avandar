import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createRoot } from "react-dom/client";
import { commitReact } from "../../../../../tests/helpers/commitReact/commitReact";
import {
  BAR_RACE_INPUTS,
  getFrames,
  makeBarRaceElement,
} from "./barRaceMarkup";
import type { TestContext } from "node:test";
import type { ReactElement } from "react";

const SVG = "http://www.w3.org/2000/svg";

/** Puts the page's globals in place and restores the old ones afterwards. */
function _makePage(context: TestContext): Document {
  const { window } = new JSDOM("<main></main>");
  const globals = { window };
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
    window.close();
  });
  return window.document;
}

/**
 * Elements with their attributes in one order, however they were written, and
 * without the part of an id that numbers the tree.
 */
function _getSortedMarkup(container: Element): string[] {
  return [...container.querySelectorAll("*")].map((element) => {
    const attributes = [...element.attributes].map(({ name, value }) => {
      return `${name}=${value.replace(/_r_\w+_/gu, "tree")}`;
    });
    const text = element.children.length === 0 ? element.textContent : "";
    return [element.tagName, ...attributes.sort(), text].join("|");
  });
}

function _makeTree(page: Document) {
  const container = page.createElementNS(SVG, "svg");
  const root = createRoot(container);
  return {
    draw: async (element: ReactElement): Promise<string[]> => {
      await commitReact(() => {
        root.render(element);
      });
      return _getSortedMarkup(container);
    },
    unmount: async (): Promise<void> => {
      await commitReact(() => {
        root.unmount();
      });
    },
  };
}

const FORWARD = getFrames({ from: 0, to: 176, step: 8 });
const SEEKS = [
  ...FORWARD,
  ...[...FORWARD].reverse(),
  ...[90, 12, 11, 167, 52, 86.25, 87.5, 30, 116, 115, 84, 3, 150],
];

(["default", "reversing"] as const).forEach((name) => {
  test(`a player that seeks through ${name} shows what a fresh draw does`, async (context) => {
    // React reports two bars it cannot tell apart, such as two equal names.
    const complaints = context.mock.method(console, "error", () => {});
    const page = _makePage(context);
    const mounted = _makeTree(page);
    const input = BAR_RACE_INPUTS[name];
    await SEEKS.reduce(async (before, frame) => {
      await before;
      const element = makeBarRaceElement({ frame, input });
      const fresh = _makeTree(page);
      const expected = await fresh.draw(element);
      await fresh.unmount();
      assert.deepEqual(await mounted.draw(element), expected, `f${frame}`);
    }, Promise.resolve());
    await mounted.unmount();
    assert.deepEqual(
      complaints.mock.calls.map(({ arguments: [message] }) => {
        return message;
      }),
      [],
    );
  });
});
