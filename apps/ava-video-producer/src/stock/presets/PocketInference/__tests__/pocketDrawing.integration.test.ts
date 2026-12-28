/** The drawing under seeks, without labels, and with every value replaced. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { mountReportInDom } from "../../ReportPageBind/__tests__/mountReportInDom";
import { draw, INPUTS, makeElement } from "./pocketStage";

const FRAMES = [0, 20, 24, 32, 38, 60, 64.25, 72, 84, 87, 96, 103, 150, 179];
const SHAPES = ["phone", "tablet", "laptop"] as const;

test("seeking in any order draws the same as starting there", async (context) => {
  const mounted = mountReportInDom(context);
  const orders = [FRAMES, [...FRAMES].reverse(), [84, 12, 150, 64.25, 38, 90]];
  for (const input of Object.values(INPUTS)) {
    for (const frame of orders.flat()) {
      const element = makeElement({ frame, input });
      assert.equal(
        await mounted.draw(element),
        await mounted.drawFresh(element),
        `f${frame}`,
      );
    }
  }
});

test("without labels every device takes the same steps", () => {
  SHAPES.forEach((deviceShape) => {
    const base = { ...INPUTS.default, deviceShape };
    FRAMES.forEach((frame) => {
      const read = (showLabels: boolean) => {
        const markup = draw({ frame, input: { ...base, showLabels } });
        const steps = [
          ...markup.matchAll(
            /<(?:g|rect)[^>]*data-(?:cartridge|model|instruction|inference|pocket|internal|response-writing)[^>]*>/g,
          ),
        ];
        return { markup, steps: steps.map(String) };
      };
      const plain = read(false);
      assert.deepEqual(plain.steps, read(true).steps, `f${frame}`);
      assert.doesNotMatch(plain.markup, /<text/);
      assert.match(plain.markup, /data-response-stroke="0"/);
    });
  });
});

test("a device at work keeps no value of Classic", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "pocket-inference",
      schemaVersion: 1,
      input: INPUTS.default,
    },
    frames: [26, 38, 64, 72, 80, 87, 96, 150],
    marks: ["data-pocket-route", "data-model-scan", "data-inference-ripple"],
  });
});

test("every line of the laptop follows the theme's line width", () => {
  const read = (themeName: string) => {
    const markup = draw({ frame: 12, input: INPUTS.changed, themeName });
    const [, base] = markup.match(/data-device-base[^>]*>(.*?)<\/g>/s) ?? [];
    assert.ok(base, "no base under the screen");
    return [...base.matchAll(/stroke-width="([^"]*)"/g)].map(([, width]) => {
      return Number(width);
    });
  };
  const [classic, heavy] = [read("classic"), read("heavy-lines")];
  assert.ok(classic.length > 0);
  assert.ok(Math.max(...heavy) > Math.max(...classic));
});
