import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { makeFilmElement, readPlan } from "./windowFilm.fixtures";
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

/**
 * Every element with its styles in one order, however they were written, and
 * without the part of an id that numbers the tree.
 */
function _getSortedMarkup(container: Element): string[] {
  return [...container.querySelectorAll("*")].map((element) => {
    const attributes = [...element.attributes].map(({ name, value }) => {
      const plain = value.replace(/window-blur-[A-Za-z0-9_-]+/gu, "blur");
      return name === "style"
        ? plain
            .split(/;(?![^(]*\))/u)
            .map((rule) => {
              return rule.trim();
            })
            .sort()
            .join(";")
        : `${name}=${plain}`;
    });
    const text = element.children.length === 0 ? element.textContent : "";
    return [element.tagName, ...attributes.sort(), text].join("|");
  });
}

function _makeTree(page: Document) {
  const container = page.createElement("div");
  const root = createRoot(container);
  return {
    draw: async (element: ReactElement): Promise<string[]> => {
      await act(() => {
        root.render(element);
      });
      return _getSortedMarkup(container);
    },
    unmount: async (): Promise<void> => {
      await act(() => {
        root.unmount();
      });
    },
  };
}

[
  {
    path: "vocabulary/window-entrances",
    cues: [3, 7, 89, 90, 140, 154, 220, 224, 240, 241, 340, 342, 361, 370, 383],
  },
  {
    path: "vocabulary/tilted-window",
    cues: [42, 90, 103, 106, 113, 159, 160, 181, 230, 262, 263, 281, 298],
  },
].forEach(({ path, cues }) => {
  test(`a player that seeks through ${path} shows what a fresh draw does`, async (context) => {
    const page = _makePage(context);
    const plan = readPlan({ path });
    const mounted = _makeTree(page);
    // Forward, backward, then jumps of every length and a fraction of a frame.
    const jumps = cues.map((_, index) => {
      return cues[(index * 7) % cues.length] + (index % 2) / 4;
    });
    const seeks = [...cues, ...[...cues].reverse(), ...jumps];
    const seen = await seeks.reduce<Promise<Set<string>>>(
      async (before, frame) => {
        const pictures = await before;
        const element = makeFilmElement({ plan, frame });
        const fresh = _makeTree(page);
        const expected = await fresh.draw(element);
        await fresh.unmount();
        const drawn = await mounted.draw(element);
        assert.deepEqual(drawn, expected, `f${frame}`);
        return pictures.add(drawn.join());
      },
      Promise.resolve(new Set<string>()),
    );
    await mounted.unmount();
    assert.ok(seen.size >= cues.length, "the frames differ from each other");
  });
});
