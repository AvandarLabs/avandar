/** The drawing under seeks, without labels, and with every value replaced. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { mountReportInDom } from "../../ReportPageBind/__tests__/mountReportInDom";
import { INPUTS, makeElement, readFrame } from "./handoffStage";

const FRAMES = [
  0, 36, 40, 48, 55, 64.25, 70, 76, 95, 109, 124, 128, 135, 141, 150, 179,
];

test("seeking in any order draws the same as starting there", async (context) => {
  const mounted = mountReportInDom(context);
  const orders = [FRAMES, [...FRAMES].reverse(), [95, 12, 150, 64.25, 135, 40]];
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

test("without labels the envelope takes the same steps", () => {
  FRAMES.forEach((frame) => {
    const [labelled, plain] = [true, false].map((showLabels) => {
      const input = { ...INPUTS.default, showLabels };
      return readFrame({ frame, input });
    });
    assert.deepEqual(plain.tips, labelled.tips, `f${frame}`);
    assert.deepEqual(plain.offset, labelled.offset, `f${frame}`);
    assert.equal(plain.isBriefHidden, labelled.isBriefHidden, `f${frame}`);
    assert.doesNotMatch(plain.markup, /<text/);
  });
});

test("an envelope on its way keeps no value of Classic", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "sealed-handoff",
      schemaVersion: 1,
      input: INPUTS.default,
    },
    frames: [12, 40, 48, 55, 64, 72, 95, 110, 126, 135, 150],
    marks: ["data-recipient-tray", "data-landing-mark", "data-brief-paper"],
  });
});
