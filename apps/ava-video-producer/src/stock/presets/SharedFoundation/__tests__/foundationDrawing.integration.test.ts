/** The drawing under seeks and with every theme value replaced. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { mountReportInDom } from "../../ReportPageBind/__tests__/mountReportInDom";
import { INPUTS, makeElement } from "./foundationStage";

const FRAMES = [0, 12, 40, 45, 64.25, 83, 84, 95, 104, 150, 179];

test("seeking in any order draws the same as starting there", async (context) => {
  const mounted = mountReportInDom(context);
  const orders = [FRAMES, [...FRAMES].reverse(), [83, 12, 150, 45, 95, 0, 84]];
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

(["join", "uncover"] as const).forEach((foundationReveal) => {
  test(`a moving ${foundationReveal} base keeps no value of Classic`, () => {
    assertFollowsSentinelTheme({
      request: {
        preset: "shared-foundation",
        schemaVersion: 1,
        input: { ...INPUTS.default, foundationReveal },
      },
      frames: [40, 64, 90, 150],
      marks: ["data-foundation-slab", "data-foundation-support"],
    });
  });
});
