/** Units, marks and words of the payments stay readable and apart. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { assertWordsStayClear } from "../../PrivateCaseConversation/__tests__/assertWordsStayClear";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getUnion,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { mountSessionInDom } from "../../VaccinationSessionBalance/__tests__/VaccinationSessionBalance.test/mountSessionInDom";
import {
  draw,
  getInkByData,
  getTheme,
  INPUTS,
  makeElement,
  readFrame,
  themeNames,
  type InputName,
} from "./paymentStage";

const INPUT_NAMES = Object.keys(INPUTS) as InputName[];

[
  "classic",
  "wildest-lines",
  "thickest-lines",
  "slow-tempo",
  "loose-stagger",
].forEach((themeName) => {
  test(`nothing of a payment reaches another payment, the key or a foreign well under ${themeName}`, () => {
    INPUT_NAMES.forEach((name) => {
      // Every frame of each move, and those around it.
      getQuarterFrames({ from: 30, to: 114 })
        .filter((frame) => {
          return themeName === "classic" || Number.isInteger(frame);
        })
        .forEach((frame) => {
          const { payments, ink } = readFrame({
            frame,
            input: INPUTS[name],
            themeName,
          });
          const key = getInkByData({ ink, name: "data-legend" });
          assert.ok(key.length > 0, "no key");
          const label = `${name} f${frame}`;
          payments.forEach((payment, row) => {
            const others = payments.slice(row + 1).flatMap((other) => {
              return other.ink;
            });
            const [own, foreign] = [getUnion(payment.ink)!, getUnion(others)];
            assert.ok(!foreign || !isOverlapping(own, foreign), label);
            key.forEach((icon) => {
              assert.ok(!isOverlapping(own, icon), label);
            });
            payment.wells.forEach(({ x, token }) => {
              token?.ink.forEach(({ left, right }) => {
                assert.ok(left > x - 26 && right < x + 26, label);
              });
            });
          });
        });
    });
  });
});

test("units only show once they leave the envelope under their own well", () => {
  getQuarterFrames({ from: 0, to: 112 }).forEach((frame) => {
    const [{ wells, ink }] = readFrame({
      frame,
      input: INPUTS.default,
    }).payments;
    const envelope = getUnion(
      getInkByData({ ink, name: "data-correction-envelope" }),
    )!;
    assert.ok(envelope.left < wells[3].x && envelope.right > wells[3].x);
    assert.ok(envelope.left > wells[2].x && envelope.right < wells[4].x);
    const { token } = wells[3];
    assert.ok(!token || token.box.bottom <= envelope.top + 3, `f${frame}`);
  });
});

test("one unit is named once, however many payments there are", () => {
  INPUT_NAMES.forEach((name) => {
    // No other word of these inputs is the same.
    const input = { ...INPUTS[name], unitLabel: "Food credits" };
    [0, 60, 150].forEach((frame) => {
      const { texts } = readFrame({ frame, input });
      const names = texts.filter(({ label }) => {
        return label === input.unitLabel;
      });
      assert.equal(names.length, 1, `${name} f${frame}`);
    });
  });
});

/** How well the label of one amount can be read on one frame. */
function _getLabelContrast({
  quantity,
  frame,
  themeName,
}: Readonly<{
  quantity: keyof typeof INPUTS.default.labels;
  frame: number;
  themeName: string;
}>): number {
  const { labels } = INPUTS.default;
  const { texts } = readFrame({ frame, input: INPUTS.default, themeName });
  const label = texts.find((text) => {
    return text.label === labels[quantity];
  })!;
  return getPaintedContrast({
    ...label.lines[0],
    ground: getTheme(themeName).semantic.color.ground,
  });
}

[
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
  "bright-muted",
].forEach((themeName) => {
  (["received", "correction", "unresolved"] as const).forEach((quantity) => {
    test(`the ${quantity} label is quiet but readable until it is counted under ${themeName}`, () => {
      const [first, before, after, last] = [0, 59, 60, 167].map((frame) => {
        return _getLabelContrast({ quantity, frame, themeName });
      });
      assert.equal(first, before);
      assert.ok(before < after, `${before} before, ${after} after`);
      assert.equal(after, last);
      assert.ok(before >= 4.5, `${before}`);
    });
  });
});

test("a payment without a correction has no envelope", () => {
  const [first, second] = readFrame({
    frame: 150,
    input: INPUTS.uncorrected,
  }).payments;
  const name = "data-correction-envelope";
  assert.equal(getInkByData({ ink: first.ink, name }).length, 0);
  assert.ok(getInkByData({ ink: second.ink, name }).length > 0);
});

test("stated wells look the same whether or not a unit is in them", () => {
  const { payments } = readFrame({ frame: 150, input: INPUTS.default });
  const [{ ink, wells }] = payments;
  assert.deepEqual(
    wells.map(({ token }) => {
      return token !== undefined;
    }),
    [true, true, true, true, false],
  );
  const rings = wells.map((_, unit) => {
    const [{ left, right, top, bottom, color, opacity }] = getInkByData({
      ink,
      name: "data-stated-slot",
      value: String(unit),
    });
    return { width: right - left, height: bottom - top, color, opacity };
  });
  const missing = getInkByData({ ink, name: "data-unit-kind", value: "gap" });
  assert.notEqual(rings[0].color, missing[0].color);
  rings.forEach((ring) => {
    assert.deepEqual(ring, rings[0]);
  });
});

test("only a missing unit is drawn with dashes", () => {
  const markup = draw({ frame: 150, input: INPUTS.default });
  const [, ...wells] = markup.split(/<g data-stated-slot=/);
  assert.equal(wells.length, 5);
  wells.forEach((well) => {
    const [ring] = well.split("</g>");
    assert.doesNotMatch(ring, /stroke-dasharray/);
  });
  assert.match(markup, /data-unit-kind="gap">.*?stroke-dasharray/);
});

themeNames.forEach((themeName) => {
  test(`no words or amounts run into anything under ${themeName}`, () => {
    INPUT_NAMES.forEach((name) => {
      [20, 60, 84, 150].forEach((frame) => {
        const { ink, texts } = readFrame({
          frame,
          input: INPUTS[name],
          themeName,
        });
        assertWordsStayClear({
          texts,
          getObstacles: () => {
            return ink;
          },
          message: `${name} f${frame}`,
        });
      });
    });
  });

  test(`the finished picture holds still from f112 under ${themeName}`, () => {
    (["default", "packed"] as const).forEach((name) => {
      const input = INPUTS[name];
      const settled = draw({ frame: 112, input, themeName });
      [130, 150, 167, 179].forEach((frame) => {
        assert.equal(draw({ frame, input, themeName }), settled);
      });
    });
  });
});

test("receipt, marks and the bringing hand take every value from the theme", () => {
  (["default", "packed"] as const).forEach((name) => {
    assertFollowsSentinelTheme({
      request: { preset: "benefit-shortfall-correction", input: INPUTS[name] },
      frames: [45, 62, 76, 84, 92, 100, 108, 130],
      marks: ["data-correction-hand", "data-gap-brace"],
    });
  });
});

test("seeking in one mounted picture draws what a fresh one does", async (context) => {
  const seek = [
    0, 36, 48.5, 60, 72, 98, 112, 179, 90.25, 66, 59, 40, 20, 105, 61, 150, 5,
  ];
  const mounted = mountSessionInDom(context);
  await (["default", "packed"] as const)
    .flatMap((name) => {
      return seek.map((frame) => {
        return { name, frame };
      });
    })
    .reduce(async (previous, { name, frame }) => {
      await previous;
      const element = makeElement({ frame, input: INPUTS[name] });
      assert.equal(
        await mounted.draw(element),
        await mounted.drawFresh(element),
        `${name} f${frame}`,
      );
    }, Promise.resolve());
});
