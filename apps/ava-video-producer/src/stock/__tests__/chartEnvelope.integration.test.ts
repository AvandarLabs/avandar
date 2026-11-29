import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getChartTextSlot } from "../presets/legacy/getChartTextSlot";
import { getChartSource } from "./chartSlots.fixtures";

test("counter witnesses fail under the canonical slot while primary text fits", () => {
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const primary = getChartTextSlot({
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
    assert.ok(
      result.issues.every((issue) => {
        return issue.slotId === "value";
      }),
    );
  }
});

test("generic counters ignore classic admission policies for current text and witnesses", () => {
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const slot = getChartTextSlot({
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
import { getMetricCounterValueSlot } from "../presets/MetricCounter/getMetricCounterTextSlots";
import { stockContracts } from "../registry/stockContracts";

for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
  test(`${font} bounded witnesses equal exhaustive legal run envelopes with signed tracking and units`, () => {
    const theme = makeResolvedVideoThemeFromSource(getChartSource(font));
    const original = getMetricCounterValueSlot({
      input: stockContracts["metric-counter"].defaultInput,
      theme,
    });
    for (const tracking of [0.03, -0.8]) {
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
      for (const maximum of [0, 9, 11, 111, 999, 1001]) {
        for (const unit of ["", "-ß↦."]) {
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
          const bounds = (texts: readonly string[]) => {
            return getUnionFromBounds(
              texts.map((text) => {
                const run = getTextRunFromText({ text, style });
                assert.ok(run.ok);
                return run.value.bounds;
              }),
            );
          };
          assert.deepEqual(
            bounds(witnesses),
            bounds(legal),
            `${tracking}/${maximum}/${unit}`,
          );
        }
      }
    }
  });
}

test("proportional intermediate integers overflow when both endpoint strings fit", () => {
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const original = getMetricCounterValueSlot({
    input: { ...stockContracts["metric-counter"].defaultInput, value: 111 },
    theme,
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
    assert.ok(
      failed.issues.every((issue) => {
        return issue.slotId === "value";
      }),
    );
  }
});

test("canonical layouts keep primary run while reporting a bounded union and reject invalid collections", () => {
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const slot = getMetricCounterValueSlot({
    input: { ...stockContracts["metric-counter"].defaultInput, value: 111 },
    theme,
    value: 0,
  });
  const result = getStockTextLayoutFromSlot(slot);
  assert.ok(result.ok && result.value.profile === "generic");
  assert.equal(result.value.layout.originalText, "0");
  assert.ok(result.value.envelope);
  assert.ok(result.value.envelope.width >= result.value.width);
  for (const texts of [
    Array.from({ length: 65 }, () => {
      return "1";
    }),
    ["1\n2"],
  ]) {
    const failed = getStockTextLayoutFromSlot({
      ...slot,
      envelopeTexts: texts,
    });
    assert.equal(failed.ok, false);
    if (!failed.ok) {
      assert.equal(failed.issues[0].field, "envelopeTexts");
    }
  }
  assert.throws(() => {
    return getCounterEnvelopeTexts({
      maximum: 1,
      slot: { ...slot, anchor: "end" },
    });
  }, /start anchor/);
});
