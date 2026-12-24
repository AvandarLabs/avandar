import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import {
  makeHandoff,
  makeHandoffElement,
  readHandoffFrame,
} from "./focusHandoff.fixtures";
import type { TestContext } from "node:test";
import type { ReactElement } from "react";

/** Puts the page's globals in place and restores the old ones afterwards. */
function _makePage(context: TestContext): Document {
  const { window } = new JSDOM("<main></main>");
  const globals = {
    window,
    document: window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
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

/** What stands over the interface, without ids that number the tree. */
function _readPicture(container: Element): string {
  const { pictures, ...rest } = readHandoffFrame(container);
  return JSON.stringify({
    ...rest,
    pictures: pictures.map(({ element, ...place }) => {
      const artwork = element.innerHTML.replace(/still-[A-Za-z0-9_-]+/gu, "id");
      return { ...place, artwork };
    }),
  });
}

function _makeTree(page: Document) {
  const container = page.createElement("div");
  const root = createRoot(container);
  return {
    draw: async (element: ReactElement): Promise<string> => {
      await act(() => {
        root.render(element);
      });
      return _readPicture(container);
    },
    unmount: async (): Promise<void> => {
      await act(() => {
        root.unmount();
      });
    },
  };
}

const CUES = [
  309, 310, 322, 332, 350, 357, 358, 443, 444, 454, 464, 513, 523, 524,
];

[true, false].forEach((motionBlur) => {
  test(`a player that seeks shows what a fresh draw does, blur ${motionBlur ? "on" : "off"}`, async (context) => {
    const page = _makePage(context);
    const handoff = makeHandoff({
      change: (_content, props) => {
        props.motionBlur = motionBlur;
      },
    });
    const mounted = _makeTree(page);
    const jumps = CUES.map((_, index) => {
      return CUES[(index * 5) % CUES.length] + (index % 2) / 4;
    });
    const seeks = [...CUES, ...[...CUES].reverse(), ...jumps];
    const seen = await seeks.reduce<Promise<Set<string>>>(
      async (before, frame) => {
        const pictures = await before;
        const element = makeHandoffElement({ handoff, frame });
        const fresh = _makeTree(page);
        const expected = await fresh.draw(element);
        await fresh.unmount();
        assert.equal(await mounted.draw(element), expected, `f${frame}`);
        return pictures.add(expected);
      },
      Promise.resolve(new Set<string>()),
    );
    await mounted.unmount();
    assert.ok(seen.size > CUES.length, "the frames differ from each other");
  });
});
