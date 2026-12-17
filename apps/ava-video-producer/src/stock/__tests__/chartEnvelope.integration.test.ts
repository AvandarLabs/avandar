import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  createChartTextSlotFixture,
  getChartSource,
} from "./chartSlots.fixtures";

test("counter witnesses fail under the canonical slot while primary text fits", () => {
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const primary = createChartTextSlotFixture({
    item: "metric-counter",
    slotId: "value",
    fieldPath: ["value", "unit"],
    theme,
    text: "1",
    roleName: "figure",
    x: 0,
    y: 100,
    width: 100,
  });
  assert.ok(getStockTextLayoutFromSlot(primary).ok);
  const result = getStockTextLayoutFromSlot({
    ...primary,
    envelopeTexts: ["999999"],
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.issues.every(propEq("slotId", "value")));
  }
});

test("generic counters ignore classic admission policies for current text and witnesses", () => {
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const slot = createChartTextSlotFixture({
    item: "metric-counter",
    slotId: "value",
    fieldPath: ["value"],
    theme,
    text: "1",
    roleName: "figure",
    x: 0,
    y: 100,
    width: 100,
  });
  const policies = [
    { policy: "target", text: "1" },
    { policy: "unbounded" },
  ] as const;
  policies.forEach((classicValidation) => {
    [{ text: "999999" }, { text: "1", envelopeTexts: ["999999"] }].forEach(
      (state) => {
        const result = getStockTextLayoutFromSlot({
          ...slot,
          ...state,
          classicValidation,
        });
        assert.equal(result.ok, false);
        if (!result.ok) {
          assert.ok(
            result.issues.every((issue) => {
              return (
                issue.item === "metric-counter" && issue.slotId === "value"
              );
            }),
          );
        }
      },
    );
  });
});

import { getTextRunFromText } from "../../textMetrics/getTextRunFromText";
import { getUnionFromBounds } from "../../textMetrics/getUnionFromBounds";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import {
  getCounterEnvelopeTexts,
  buildChartCounterText,
} from "../presets/legacy/getCounterEnvelopeTexts";

type CounterSlot = ReturnType<typeof createChartTextSlotFixture>;
type CounterTextStyle = Parameters<typeof getTextRunFromText>[0]["style"];

/** The union of the run bounds of each text, measured in one style. */
function _getUnionBoundsOfTexts(
  options: Readonly<{
    texts: readonly string[];
    style: CounterTextStyle;
  }>,
): ReturnType<typeof getUnionFromBounds> {
  const { texts, style } = options;
  return getUnionFromBounds(
    texts.map((text) => {
      const run = getTextRunFromText({ text, style });
      assert.ok(run.ok);
      return run.value.bounds;
    }),
  );
}

type AssertWitnessesMatchLegalOptions = {
  slot: CounterSlot;
  style: CounterTextStyle;
  tracking: number;
  maximum: number;
  unit: string;
};

/**
 * Asserts that the bounded witnesses for one maximum and unit are all legal
 * counter texts and span the same bounds as every legal text up to it.
 */
function _assertWitnessesMatchLegal(
  options: Readonly<AssertWitnessesMatchLegalOptions>,
): void {
  const { slot, style, tracking, maximum, unit } = options;
  const witnesses = getCounterEnvelopeTexts({
    maximum,
    unit,
    grouped: true,
    slot,
  });
  assert.ok(witnesses && witnesses.length <= 6);
  const legal = Array.from({ length: maximum + 1 }, (_, value) => {
    return buildChartCounterText(value, unit, true);
  });
  assert.ok(
    witnesses.every((text) => {
      return legal.includes(text);
    }),
  );
  assert.deepEqual(
    _getUnionBoundsOfTexts({ texts: witnesses, style }),
    _getUnionBoundsOfTexts({ texts: legal, style }),
    `${tracking}/${maximum}/${unit}`,
  );
}

/**
 * Checks the bounded witnesses at every maximum and unit for one signed
 * tracking value of the counter's figure.
 */
function _assertTrackingWitnesses(
  options: Readonly<{ original: CounterSlot; tracking: number }>,
): void {
  const { original, tracking } = options;
  const slot = {
    ...original,
    role: {
      ...original.role,
      letterSpacing: tracking,
      fontVariantNumeric: "normal" as const,
      textTransform: "uppercase" as const,
    },
  };
  const resolved = getTextStyleFromTypeStyle({
    role: slot.role,
    sizePx: slot.fontSize,
    defaultLineHeight: 1.3,
  });
  assert.ok(resolved.ok && resolved.value.profile === "generic");
  const style = resolved.value;
  [0, 9, 11, 111, 999, 1001].forEach((maximum) => {
    ["", "-ß↦."].forEach((unit) => {
      _assertWitnessesMatchLegal({ slot, style, tracking, maximum, unit });
    });
  });
}

["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
  test(`${font} bounded witnesses equal exhaustive legal run envelopes with signed tracking and units`, () => {
    const theme = makeResolvedVideoThemeFromSource(getChartSource(font));
    const original = createChartTextSlotFixture({
      item: "counter",
      slotId: "value",
      fieldPath: ["value"],
      theme,
      text: "0",
      roleName: "figure",
      x: 0,
      y: 100,
      width: 624,
    });
    [0.03, -0.8].forEach((tracking) => {
      _assertTrackingWitnesses({ original, tracking });
    });
  });
});

test("proportional intermediate integers overflow when both endpoint strings fit", () => {
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const original = createChartTextSlotFixture({
    item: "counter",
    slotId: "value",
    fieldPath: ["value"],
    theme,
    text: "0",
    roleName: "figure",
    x: 0,
    y: 100,
    width: 624,
  });
  const slot = {
    ...original,
    role: { ...original.role, fontVariantNumeric: "normal" as const },
    availableBounds: undefined,
  };
  const resolved = getTextStyleFromTypeStyle({
    role: slot.role,
    sizePx: slot.fontSize,
    defaultLineHeight: 1.3,
  });
  assert.ok(resolved.ok && resolved.value.profile === "generic");
  const style = resolved.value;
  const width = (text: string) => {
    const run = getTextRunFromText({ text, style });
    assert.ok(run.ok);
    return run.value.bounds.width;
  };
  const endpointWidth = Math.max(width("0"), width("111"));
  const witnesses = getCounterEnvelopeTexts({ maximum: 111, slot });
  assert.ok(witnesses);
  const widest = Math.max(...witnesses.map(width));
  assert.ok(widest > endpointWidth);
  const narrow = { ...slot, width: (endpointWidth + widest) / 2 };
  assert.ok(
    getStockTextLayoutFromSlot({
      ...narrow,
      text: "0",
      envelopeTexts: undefined,
    }).ok,
  );
  assert.ok(
    getStockTextLayoutFromSlot({
      ...narrow,
      text: "111",
      envelopeTexts: undefined,
    }).ok,
  );
  const failed = getStockTextLayoutFromSlot({
    ...narrow,
    envelopeTexts: witnesses,
  });
  assert.equal(failed.ok, false);
  if (!failed.ok) {
    assert.ok(failed.issues.every(propEq("slotId", "value")));
  }
});

test("canonical layouts keep primary run while reporting a bounded union and reject invalid collections", () => {
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const slot = createChartTextSlotFixture({
    item: "counter",
    slotId: "value",
    fieldPath: ["value"],
    theme,
    text: "0",
    roleName: "figure",
    x: 0,
    y: 100,
    width: 624,
  });
  const result = getStockTextLayoutFromSlot({
    ...slot,
    envelopeTexts: getCounterEnvelopeTexts({ maximum: 111, slot }),
  });
  assert.ok(result.ok && result.value.profile === "generic");
  assert.equal(result.value.layout.originalText, "0");
  assert.ok(result.value.envelope);
  assert.ok(result.value.envelope.width >= result.value.width);
  [
    Array.from({ length: 65 }, () => {
      return "1";
    }),
    ["1\n2"],
  ].forEach((texts) => {
    const failed = getStockTextLayoutFromSlot({
      ...slot,
      envelopeTexts: texts,
    });
    assert.equal(failed.ok, false);
    if (!failed.ok) {
      assert.equal(failed.issues[0].field, "envelopeTexts");
    }
  });
  assert.throws(() => {
    return getCounterEnvelopeTexts({
      maximum: 1,
      slot: { ...slot, anchor: "end" },
    });
  }, /start anchor/);
});
