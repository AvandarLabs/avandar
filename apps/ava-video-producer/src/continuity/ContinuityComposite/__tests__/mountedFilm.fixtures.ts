/*
 * Seeks through a study in one tree that stays mounted, the way a player does,
 * and compares every frame with a draw from nothing.
 */
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import {
  type Handoff,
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

/** Markup without ids that number the tree, its styles in one order. */
function _normalize(markup: string): string {
  return markup
    .replace(/still-[A-Za-z0-9_-]+/gu, "id")
    .replace(/style="([^"]*)"/gu, (_, style: string) => {
      return `style="${style.split(/;\s*/u).sort().join(";")}"`;
    });
}

/** What stands over the interface. */
function _readPicture(container: Element): string {
  const { pictures, root, ...rest } = readHandoffFrame(container);
  return JSON.stringify({
    ...rest,
    signals: Array.from(root.querySelectorAll(".signalLine")).map((line) => {
      return _normalize(line.outerHTML);
    }),
    pictures: pictures.map(({ element, ...place }) => {
      return { ...place, artwork: _normalize(element.innerHTML) };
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

/**
 * Seeks forward over the cues, back, and in jumps, some of them between two
 * frames, and fails on the first frame that differs from a fresh draw.
 */
export async function assertSeeksLikeFreshDraws({
  context,
  handoff,
  cues,
}: Readonly<{
  context: TestContext;
  handoff: Handoff;
  cues: readonly number[];
}>): Promise<void> {
  const page = _makePage(context);
  const mounted = _makeTree(page);
  const jumps = cues.map((_, index) => {
    return cues[(index * 5) % cues.length] + (index % 2) / 4;
  });
  const seeks = [...cues, ...[...cues].reverse(), ...jumps];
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
  assert.ok(seen.size > cues.length, "the frames differ from each other");
}
