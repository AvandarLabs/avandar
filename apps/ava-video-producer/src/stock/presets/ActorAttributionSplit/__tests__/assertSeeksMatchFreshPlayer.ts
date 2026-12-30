import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createRoot } from "react-dom/client";
import { commitReact } from "../../../../../tests/helpers/commitReact/commitReact";
import type { TestContext } from "node:test";
import type { ReactNode } from "react";

const SVG = "http://www.w3.org/2000/svg";

/** Puts a browser page around React for one test. */
function _installPage(context: TestContext): Document {
  const { window } = new JSDOM();
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  const globals = { window };
  Object.assign(globalThis, globals);
  context.after(() => {
    Object.keys(globals).forEach((key) => {
      if (previous[key]) {
        Object.defineProperty(globalThis, key, previous[key]);
      } else {
        Reflect.deleteProperty(globalThis, key);
      }
    });
    window.close();
  });
  return window.document;
}

/**
 * Seeks one mounted player forward, backward and to and fro, and checks that
 * every frame is what a fresh player paints.
 */
export async function assertSeeksMatchFreshPlayer({
  context,
  makeElement,
  frames,
}: Readonly<{
  context: TestContext;
  makeElement: (frame: number) => ReactNode;
  frames: readonly number[];
}>): Promise<void> {
  const page = _installPage(context);
  const mounted = page.createElementNS(SVG, "svg");
  const player = createRoot(mounted);
  const middle = Math.floor(frames.length / 2);
  const toAndFro = [frames[middle], frames[0], frames.at(-1)!, frames[1]];
  await [...frames, ...[...frames].reverse(), ...toAndFro].reduce(
    async (pending, frame) => {
      await pending;
      const fresh = page.createElementNS(SVG, "svg");
      const reference = createRoot(fresh);
      const element = makeElement(frame);
      await commitReact(() => {
        player.render(element);
        reference.render(element);
      });
      assert.ok(mounted.isEqualNode(fresh), `f${frame}`);
      await commitReact(() => {
        reference.unmount();
      });
    },
    Promise.resolve(),
  );
  await commitReact(() => {
    player.unmount();
  });
}
