import assert from "node:assert/strict";
import test from "node:test";
import { getTextRunFromText } from "../../../../textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getChartSource } from "../../../__tests__/chartSlots.fixtures";
import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { DEFAULT_INPUT } from "../KernelDensitySpread.fixtures";
import {
  getKernelRadiusTextFromRadius,
  getKernelRadiusTextsFromRange,
} from "./getKernelRadiusTextEnvelope";
import type { EasingValue } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";

function _radius(easing?: EasingValue) {
  const source = getChartSource();
  const patch = {
    other: {
      video: {
        semantic: {
          motion: {
            easingProfile: "authored" as const,
            travel: { easing },
          },
        },
      },
    },
  };
  const slots: TextSlot[] = [];
  getRenderedTextFitReport({
    request: {
      preset: "kernel-density-spread",
      schemaVersion: 1,
      input: DEFAULT_INPUT,
    },
    outerSource: easing ? { ...source, scope: { patches: [patch] } } : source,
    frames: [179],
    onSlot: (slot) => {
      if (slot.slotId === "radii") {
        slots.push(slot);
      }
    },
  });
  const radius = slots[0];
  assert.ok(radius, "the painted radius produces a text fit slot");
  return radius;
}

test("precision-three domain contains every exhaustive bounded reference output and decimal carry", () => {
  const candidates = getKernelRadiusTextsFromRange({ minimum: 5, maximum: 40 });
  assert.ok(candidates.ok);
  const texts = new Set(candidates.value);
  Array.from({ length: 35001 }, (_, index) => {
    return 5 + index / 1000;
  }).forEach((radius) => {
    assert.ok(texts.has(String(Number(radius.toPrecision(3)))), String(radius));
  });
  [
    9.994, 9.995, 9.996, 9.999999999999998, 10, 10.000000000000002, 39.949,
    39.95, 39.951,
  ].forEach((radius) => {
    assert.ok(texts.has(getKernelRadiusTextFromRadius(radius)), String(radius));
  });
  assert.equal(getKernelRadiusTextFromRadius(15), "15");
  assert.equal(getKernelRadiusTextFromRadius(15.01), "15");
  assert.equal(getKernelRadiusTextFromRadius(15.11), "15.1");
  assert.ok(texts.size <= 1802);
});

test("decimal domain thresholds retain Number exponent formatting and reject unsupported domains structurally", () => {
  const candidates = getKernelRadiusTextsFromRange({
    minimum: 1e-6,
    maximum: 9.999e20,
  });
  assert.ok(candidates.ok);
  assert.ok(candidates.value.length <= 27 * 901);
  [1e-6, 1.234e-6, 1e20, 9.999e20].forEach((radius) => {
    assert.ok(candidates.value.includes(String(Number(radius.toPrecision(3)))));
  });
  assert.ok(candidates.value.includes("1e+21"));
  [
    { minimum: 0, maximum: 30 },
    { minimum: -1, maximum: 30 },
    { minimum: 9.999e-7, maximum: 30 },
    { minimum: 5, maximum: 1e21 },
    { minimum: 5, maximum: Infinity },
    { minimum: 10, maximum: 5 },
  ].forEach((range) => {
    const result = getKernelRadiusTextsFromRange(range);
    assert.deepEqual(result, {
      ok: false,
      issues: [
        { reason: "unsupported-numeric-domain", field: "numeric-domain" },
      ],
    });
  });
});

test("radius witnesses dominate every full-domain styled run without replacing the primary source", () => {
  const slot = _radius();
  const measured = getStockTextLayoutFromSlot(slot);
  assert.ok(
    measured.ok &&
      measured.value.profile === "generic" &&
      measured.value.envelope,
  );
  assert.equal(measured.value.layout.lines[0].run.originalText, "30");
  assert.ok(slot.envelopeTexts && slot.envelopeTexts.length <= 6);
  const style = getTextStyleFromTypeStyle({
    role: slot.role,
    sizePx: 20,
    defaultLineHeight: 1.3,
  });
  assert.ok(style.ok && style.value.profile === "generic");
  const resolved = style.value;
  const envelope = measured.value.envelope;
  const candidates = getKernelRadiusTextsFromRange({
    minimum: 15,
    maximum: 30,
  });
  assert.ok(candidates.ok);
  candidates.value.forEach((text) => {
    const run = getTextRunFromText({ text, style: resolved });
    assert.ok(run.ok);
    assert.ok(envelope.width >= run.value.advance, text);
  });
});

test("radius certificates admit positive overshoot and expose zero-crossing as consumer-domain failure", () => {
  const supported = _radius([0.2, -0.1, 0.8, 1.1]);
  assert.equal(getStockTextLayoutFromSlot(supported).ok, true);
  const unsupported = _radius([0.2, -1, 0.8, 2]);
  assert.deepEqual(unsupported.unsupportedNumericDomain, {
    minimum: 0,
    maximum: 45,
  });
  const measured = getStockTextLayoutFromSlot(unsupported);
  assert.ok(!measured.ok);
  assert.equal(measured.issues[0].reason, "unsupported-numeric-domain");
  assert.equal(measured.issues[0].slotId, "radii");
});
