import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createRoot } from "react-dom/client";
import { commitReact } from "../../../../../tests/helpers/commitReact/commitReact";
import { CLUSTER_INPUTS, clusterStage, getInkOf } from "./clusterStage";

const SVG = "http://www.w3.org/2000/svg";

test("seeking in one mounted player matches a fresh player", async (context) => {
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
  // The frames below stand on both sides of lines, rings and totals.
  const input = CLUSTER_INPUTS.spread;
  assert.deepEqual(
    [50, 100].map((frame) => {
      const markup = clusterStage.draw({ frame, input });
      return ["data-identity-guide", "data-focused-column"].map((attribute) => {
        return getInkOf({ markup, attribute }).length > 0;
      });
    }),
    [
      [true, false],
      [false, true],
    ],
  );
  const mounted = window.document.createElementNS(SVG, "svg");
  const player = createRoot(mounted);
  const frames = [0, 24, 39, 40, 47, 56, 71, 90, 100, 120, 150];
  await [
    ...frames,
    ...[...frames].reverse(),
    93.75,
    11.75,
    101.5,
    52.25,
  ].reduce(async (pending, frame) => {
    await pending;
    const fresh = window.document.createElementNS(SVG, "svg");
    const reference = createRoot(fresh);
    const element = clusterStage.makeElement({ input, frame });
    await commitReact(() => {
      player.render(element);
      reference.render(element);
    });
    assert.ok(mounted.isEqualNode(fresh), `f${frame}`);
    await commitReact(() => {
      reference.unmount();
    });
  }, Promise.resolve());
  await commitReact(() => {
    player.unmount();
  });
});
