import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { coordinateFrameRegistrationContract as contract } from "../presets/CoordinateFrameRegistration/CoordinateFrameRegistration.contract";
import { DEFAULT_INPUT } from "../presets/CoordinateFrameRegistration/CoordinateFrameRegistration.fixtures";
import { getChartSource } from "./chartSlots.fixtures";
import {
  GEOSPATIAL_REGISTRATION_PRESET,
  getRegistrationReport,
  renderRegistration,
} from "./geospatialSlots.fixtures";

function _createRegistrationNumberSource(font: string) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font),
    inner: {
      patches: [
        {
          fontSizes: { registrationNumber: "1rem" },
          other: {
            video: {
              atomic: { letterSpacing: { registrationTracking: 0.45 } },
              semantic: {
                text: {
                  graphic: {
                    data: {
                      size: "$fontSizes.registrationNumber",
                      letterSpacing:
                        "$atomic.letterSpacing.registrationTracking",
                    },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
}

function _createRoughShapeSource(font: string) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: { sketch: { shape: "$sketch.profile.rough" } },
            },
          },
        },
      ],
    },
  });
}

function _createOvershootTravelSource(font?: string) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: {
                  easingProfile: "authored",
                  travel: { easing: [0.25, 0, 0.75, 2] },
                },
              },
            },
          },
        },
      ],
    },
  });
}

test("fixed-size registration number passes Figtree and fails JetBrains at the same real boundary", () => {
  const figtree = _createRegistrationNumberSource("figtreeStudio");
  const mono = _createRegistrationNumberSource("jetbrainsMono");
  assert.equal(
    getRegistrationReport(DEFAULT_INPUT, figtree).ok,
    true,
    JSON.stringify(getRegistrationReport(DEFAULT_INPUT, figtree).issues),
  );
  const report = getRegistrationReport(DEFAULT_INPUT, mono);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "landmarks.0.number" &&
        issue.reason === "word-overflow" &&
        issue.availableWidth === 26
      );
    }),
  );
  assert.doesNotThrow(() => {
    return parseStockInput({
      preset: GEOSPATIAL_REGISTRATION_PRESET,
      rawInput: DEFAULT_INPUT,
      theme: makeResolvedVideoThemeFromSource(figtree),
    });
  });
  assert.throws(() => {
    return parseStockInput({
      preset: GEOSPATIAL_REGISTRATION_PRESET,
      rawInput: DEFAULT_INPUT,
      theme: makeResolvedVideoThemeFromSource(mono),
    });
  }, /landmarks.0.number: word-overflow/);
  assert.throws(() => {
    return renderRegistration(DEFAULT_INPUT, mono);
  }, /landmarks.0.number/);
});

test("rough registration neighbors fail explicitly while the classic sketch remains accepted", () => {
  const report = getRegistrationReport(
    DEFAULT_INPUT,
    _createRoughShapeSource("figtreeStudio"),
  );
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "frames.sourceUnit" &&
        issue.reason === "unsupported-geometry" &&
        issue.field === "sketch.shape"
      );
    }),
  );
  assert.equal(
    getRegistrationReport(DEFAULT_INPUT, _createRoughShapeSource("arial")).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return renderRegistration(DEFAULT_INPUT, _createRoughShapeSource("arial"));
  });
});

test("a stationary target ring that reaches ledger ink fails at its authored landmark slot", () => {
  const input = {
    ...DEFAULT_INPUT,
    transform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 },
    landmarks: [
      ...DEFAULT_INPUT.landmarks,
      { id: "d", label: "Wide label", x: 75, y: 100 },
    ],
  };
  assert.equal(contract.inputSchema.safeParse(input).success, true);
  const report = getRegistrationReport(input);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "landmarks.3.label" &&
        issue.reason === "height-overflow" &&
        issue.fieldPath.join(".") === "landmarks.3.label"
      );
    }),
  );
  assert.throws(() => {
    return renderRegistration(input);
  }, /landmarks.3.label: height-overflow/);
  assert.equal(getRegistrationReport(input, getChartSource("arial")).ok, true);
});

test("unsupported authored source and unsupported curated line height fail at precise declared data slots", () => {
  const input = {
    ...DEFAULT_INPUT,
    landmarks: DEFAULT_INPUT.landmarks.map((point, index) => {
      return index === 0 ? { ...point, id: "界".repeat(12) } : point;
    }),
  };
  assert.equal(getRegistrationReport(input, getChartSource("arial")).ok, true);
  const report = getRegistrationReport(input);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "landmarks.0.id" &&
        issue.fieldPath.join(".") === "landmarks.0.id" &&
        issue.fontId === "figtreeStudio"
      );
    }),
  );
  const style = getRegistrationReport(
    DEFAULT_INPUT,
    getChartSource("jetbrainsMono", 1.3),
  );
  assert.equal(style.ok, false);
  assert.ok(style.issues.some(propEq("slotId", "copy.context")));
});

test("the full themed travel envelope rejects ledger regions crossed by conservative swept bounds", () => {
  const input = {
    ...DEFAULT_INPUT,
    landmarks: [
      { id: "a", label: "Ledger A", x: 10, y: 25 },
      { id: "b", label: "Ledger B", x: 20, y: 25 },
    ],
    transform: { scaleX: 1, scaleY: 2, offsetX: 0, offsetY: 50 },
  };
  const source = _createOvershootTravelSource();
  assert.equal(contract.inputSchema.safeParse(input).success, true);
  assert.equal(getRegistrationReport(input).ok, true);
  const report = getRegistrationReport(input, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "landmarks.0.label" &&
        issue.field === "availableBounds"
      );
    }),
  );
  assert.throws(() => {
    return renderRegistration(input, source);
  }, /landmarks.0/);
  assert.equal(
    getRegistrationReport(input, _createOvershootTravelSource("arial")).ok,
    true,
  );
});
