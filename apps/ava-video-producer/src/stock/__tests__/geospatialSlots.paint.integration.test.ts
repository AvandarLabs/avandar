import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { coordinateFrameRegistrationContract as contract } from "../presets/CoordinateFrameRegistration/CoordinateFrameRegistration.contract";
import {
  DEFAULT_INPUT,
  INVALID_INPUTS,
} from "../presets/CoordinateFrameRegistration/CoordinateFrameRegistration.fixtures";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import {
  GEOSPATIAL_REGISTRATION_PRESET,
  assertRegistrationPositions,
  getRegistrationExpectedIds,
  getRegistrationReport,
  getRegistrationSlots,
  renderRegistration,
} from "./geospatialSlots.fixtures";

function _createHugeClassicRoleSource() {
  return getScopedVideoThemeSource({
    outer: getChartSource("arial"),
    inner: {
      patches: [
        {
          fontSizes: { registrationHuge: "31.25rem" },
          other: {
            video: {
              atomic: {
                fontWeight: { registrationHeavy: 700 },
                letterSpacing: { registrationWide: 3 },
              },
              semantic: {
                text: {
                  graphic: {
                    data: {
                      size: "$fontSizes.registrationHuge",
                      weight: "$atomic.fontWeight.registrationHeavy",
                      letterSpacing: "$atomic.letterSpacing.registrationWide",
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

function _createUppercaseDataSource() {
  return getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: { graphic: { data: { transform: "uppercase" } } },
              },
            },
          },
        },
      ],
    },
  });
}

test("registration report and SVG retain every fixture string with stable field identities", () => {
  for (const font of ["arial", "figtreeStudio", "inter", "jetbrainsMono"]) {
    for (const fixture of contract.fixtures) {
      const source = getChartSource(font);
      const report = getRegistrationReport(fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${fixture.id}: ${JSON.stringify(report.issues)}`,
      );
      assert.deepEqual(
        Object.keys(report.layouts),
        getRegistrationExpectedIds(fixture.input),
      );
      const markup = renderRegistration(fixture.input, source);
      if (font !== "arial") {
        assertRegistrationPositions(report, markup);
      }
      if (font === "arial") {
        assert.doesNotMatch(markup, /data-text-slot=/);
      } else {
        assert.deepEqual(
          [...markup.matchAll(/<text[^>]*data-text-slot="([^"]+)"/g)]
            .map((entry) => {
              return entry[1];
            })
            .sort(),
          getRegistrationExpectedIds(fixture.input).sort(),
        );
      }
      assert.equal(
        [...markup.matchAll(/<text\b/g)].length,
        getRegistrationExpectedIds(fixture.input).length,
      );
    }
  }
});

test("registration raw numbers preserve classic unbudgeted role edits while generic enforces actual clearances", () => {
  const source = getChartSource("arial");
  const theme = makeResolvedVideoThemeFromSource(source);
  const slot = getRegistrationSlots(DEFAULT_INPUT, source).find((entry) => {
    return entry.slotId === "axes.source.minimum";
  })!;
  assert.equal(
    getStockTextLayoutFromSlot({
      ...slot,
      role: {
        ...theme.semantic.text.graphic.data,
        fontSize: 500,
        fontWeight: 700,
        letterSpacing: 3,
      },
      fontSize: 500,
    }).ok,
    true,
  );
  const generic = getRegistrationSlots().find((entry) => {
    return entry.slotId === "axes.source.minimum";
  })!;
  assert.equal(
    getStockTextLayoutFromSlot({
      ...generic,
      role: { ...generic.role, fontSize: 500 },
      fontSize: 500,
    }).ok,
    false,
  );
});

test("registration structural capability rejects malformed complete input and keeps omitted defaults independent", () => {
  for (const input of INVALID_INPUTS) {
    assert.throws(() => {
      return getRegistrationSlots(input);
    });
  }
  const first = parseStockInput({ preset: GEOSPATIAL_REGISTRATION_PRESET });
  first.landmarks[0].label = "Changed";
  assert.equal(
    parseStockInput({ preset: GEOSPATIAL_REGISTRATION_PRESET }).landmarks[0]
      .label,
    DEFAULT_INPUT.landmarks[0].label,
  );
});

test("registration scoped casing and whitespace preserve original source and measured SVG line positions", () => {
  const source = _createUppercaseDataSource();
  const input = {
    ...DEFAULT_INPUT,
    copy: { ...DEFAULT_INPUT.copy, context: "e\u0301ß\t mixed\nCase" },
  };
  const report = getRegistrationReport(input, source);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const measured = report.layouts["copy.context"];
  assert.ok(measured.profile === "generic");
  assert.equal(measured.slot.text, input.copy.context);
  assert.equal(
    measured.layout.lines
      .map((line) => {
        return line.text;
      })
      .join(" "),
    "ÉSS MIXED CASE",
  );
  const markup = renderRegistration(input, source, 40);
  assert.match(markup, /aria-label="éß\t mixed\nCase"/);
  assert.match(markup, /data-text-slot="copy.context"/);
  assert.equal(
    renderRegistration(input, source, 40).match(
      /data-text-slot="copy.context"[^>]*>(.*?)<\/text>/s,
    )?.[1],
    renderRegistration(input, source, 150).match(
      /data-text-slot="copy.context"[^>]*>(.*?)<\/text>/s,
    )?.[1],
  );
});

test("registration standalone and structural schemas preserve exact semantic rejection paths", () => {
  const capability = stockContracts[GEOSPATIAL_REGISTRATION_PRESET].textLayout!;
  for (const input of [
    {
      ...DEFAULT_INPUT,
      landmarks: [DEFAULT_INPUT.landmarks[0], DEFAULT_INPUT.landmarks[0]],
    },
    {
      ...DEFAULT_INPUT,
      frames: { ...DEFAULT_INPUT.frames, target: DEFAULT_INPUT.frames.source },
    },
    {
      ...DEFAULT_INPUT,
      transform: { ...DEFAULT_INPUT.transform, scaleY: 1, offsetY: 50 },
    },
  ]) {
    const standalone = contract.inputSchema.safeParse(input);
    const structural = capability.structuralSchema.safeParse(input);
    assert.ok(!standalone.success && !structural.success);
    assert.deepEqual(structural.error.issues, standalone.error.issues);
  }
});

test("full classic preflight retains historically valid very large raw-role edits", () => {
  const source = _createHugeClassicRoleSource();
  assert.equal(getRegistrationReport(DEFAULT_INPUT, source).ok, true);
  assert.doesNotThrow(() => {
    return parseStockInput({
      preset: GEOSPATIAL_REGISTRATION_PRESET,
      rawInput: DEFAULT_INPUT,
      theme: makeResolvedVideoThemeFromSource(source),
    });
  });
  assert.doesNotThrow(() => {
    return renderRegistration(DEFAULT_INPUT, source);
  });
});
