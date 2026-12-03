/** School Cost Satchel checked SVG paint parity across animation frames. */

import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { denseInput } from "../presets/SchoolCostSatchel/SchoolCostSatchel.fixtures";
import { getSatchelTimelineFromTheme } from "../presets/SchoolCostSatchel/SchoolCostSatchelTextGeometry";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { HandoverConvoyPracticeSatchelFixtures as Helpers } from "./HandoverConvoyPracticeSatchelFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/SchoolCostSatchel/SchoolCostSatchel.schema";

const BASE_INPUT: Input = {
  expenses: [
    { id: "book", label: "sum", object: "book", amount: 3 },
    { id: "fare", label: "van", object: "ticket", amount: 2 },
    { id: "clothing", label: "axe", object: "clothing", amount: 1 },
  ],
  periodLabel: "one term",
  unitLabel: "example credits",
  sceneLabels: {
    learner: "learner a",
    school: "example school",
    total: "listed cost",
  },
  showExpenseShares: true,
  unpackOrder: "input-order",
  caption: "example costs, not an affordability test",
};

const LARGEST_FIRST_INPUT: Input = {
  ...BASE_INPUT,
  unpackOrder: "largest-first",
  expenses: [
    { id: "clothing", label: "axe", object: "clothing", amount: 1 },
    { id: "book", label: "sum", object: "book", amount: 3 },
    { id: "fare", label: "van", object: "ticket", amount: 2 },
  ],
};

function _extractSlotIds(markup: string): string[] {
  return [...markup.matchAll(/data-text-slot="([^"]+)"/g)].map((match) => {
    return match[1];
  });
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = Helpers.render("school-cost-satchel", input, source, frame);
  const paintedIds = new Set(_extractSlotIds(markup));
  const declaredSlots = Helpers.slots("school-cost-satchel", input, source);
  assert.equal(paintedIds.size, declaredSlots.length);
  declaredSlots.forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("school-cost-satchel timeline matches live motion helper across frames", () => {
  const source = Helpers.theme("figtreeStudio");
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const timeline = getSatchelTimelineFromTheme(BASE_INPUT, theme);
  [0, 30, 50, 72, 108, 150].forEach((frame) => {
    const pose = timeline[frame];
    const liveOpening = motion.ramp(
      frame,
      24,
      motion.scale(14),
      motion.entrance.easing,
    );
    const liveReveal = motion.reveal(frame, 108);
    assert.ok(Math.abs(pose.opening - liveOpening) < 1e-5);
    assert.ok(Math.abs(pose.revealOpacity - liveReveal) < 1e-5);
    pose.expenses.forEach((expensePose, index) => {
      const liveTravel = motion.ramp(
        frame,
        38 + index * motion.scaleStagger(9),
        motion.scale(24),
        motion.travel.easing,
      );
      const liveX = Motion.mix({
        t: liveTravel,
        from: 285,
        to: expensePose.targetX,
      });
      const liveY =
        Motion.mix({ t: liveTravel, from: 263, to: 270 }) -
        Math.sin(liveTravel * Math.PI) * 70;
      assert.ok(Math.abs(expensePose.x - liveX) < 1e-3);
      assert.ok(Math.abs(expensePose.y - liveY) < 1e-3);
    });
  });
});

test("school-cost-satchel paints active checked spans across frames and share toggles", () => {
  const source = Helpers.theme("figtreeStudio");
  const earlyIds = _extractSlotIds(
    Helpers.render("school-cost-satchel", BASE_INPUT, source, 30),
  );
  assert.equal(earlyIds.length, 7);
  assert.equal(
    earlyIds.some((id) => {
      return id.startsWith("expenses.");
    }),
    false,
  );
  const midIds = _extractSlotIds(
    Helpers.render("school-cost-satchel", BASE_INPUT, source, 72),
  );
  assert.equal(midIds.length, 13);
  const holdIds = _extractSlotIds(
    Helpers.render("school-cost-satchel", BASE_INPUT, source, 150),
  );
  assert.equal(holdIds.length, 16);
  const hiddenShareIds = _extractSlotIds(
    Helpers.render(
      "school-cost-satchel",
      { ...BASE_INPUT, showExpenseShares: false },
      source,
      150,
    ),
  );
  assert.equal(hiddenShareIds.length, 13);
});

test("school-cost-satchel paints all 12 curated face/weight instances and largest-first order", () => {
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    ([400, 500, 600, 700] as const).forEach((weight) => {
      const source = Helpers.patchDataText({ font, weight });
      _assertPaintedFrame(BASE_INPUT, source, 150);
    });
  });
  _assertPaintedFrame(LARGEST_FIRST_INPUT, Helpers.theme("figtreeStudio"), 150);
});

test("school-cost-satchel rejects unsupported CJK on curated render and admits Classic", () => {
  assert.throws(() => {
    Helpers.render(
      "school-cost-satchel",
      denseInput,
      Helpers.theme("figtreeStudio"),
      150,
    );
  });
  const classicMarkup = Helpers.render(
    "school-cost-satchel",
    denseInput,
    Helpers.classic(),
    150,
  );
  assert.match(classicMarkup, /data-total="100"/);
});
