import assert from "node:assert/strict";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { CuratedFontInstances } from "../../videoTheme/videoFontRegistry/CuratedFontInstances";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { CoordinateFrameRegistration } from "../presets/CoordinateFrameRegistration/CoordinateFrameRegistration";
import { DEFAULT_INPUT } from "../presets/CoordinateFrameRegistration/CoordinateFrameRegistration.fixtures";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import type {
  TextSlot,
  TextFitReport,
  WrappedTextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/CoordinateFrameRegistration/CoordinateFrameRegistration.schema";

/** Preset identifier for coordinate frame registration integration tests. */
export const GEOSPATIAL_REGISTRATION_PRESET = "coordinate-frame-registration";

/** Resolves all declared slots for coordinate frame registration. */
export function getRegistrationSlots(
  input: unknown = DEFAULT_INPUT,
  source = getChartSource(),
): readonly TextSlot[] {
  const capability = stockContracts[GEOSPATIAL_REGISTRATION_PRESET].textLayout;
  assert.ok(
    capability,
    "registration must declare all painted slots without React",
  );
  return capability.getSlots({
    input,
    theme: makeResolvedVideoThemeFromSource(source),
    canvas: { width: 960, height: 600 },
  });
}

/** Builds a preflight text-fit report for coordinate frame registration. */
export function getRegistrationReport(
  input: unknown = DEFAULT_INPUT,
  source = getChartSource(),
): TextFitReport {
  return getTextFitReportFromContent({
    item: GEOSPATIAL_REGISTRATION_PRESET,
    revision: 0,
    slots: getRegistrationSlots(input, source),
  });
}

/** Renders coordinate frame registration to static SVG markup. */
export function renderRegistration(
  input: Input,
  source = getChartSource(),
  frame = 150,
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(CoordinateFrameRegistration, {
        input,
        frame,
        accent: "#3caeff",
        id: "registration",
      }),
    }),
  );
}

/** Independent expected slot inventory for coordinate frame registration. */
export function getRegistrationExpectedIds(input: Input): string[] {
  return [
    "copy.context",
    "copy.before",
    "copy.after",
    ...(["source", "target"] as const).flatMap((frame) => {
      return [
        `frames.${frame}`,
        `frames.${frame}Unit`,
        `axes.${frame}.minimum`,
        `axes.${frame}.maximum`,
        `axes.${frame}.symbol`,
      ];
    }),
    ...input.landmarks.flatMap((_, index) => {
      return [
        `landmarks.${index}.number`,
        `landmarks.${index}.label`,
        `landmarks.${index}.id`,
        ...(input.showCoordinatePairs
          ? [`landmarks.${index}.sourcePair`, `landmarks.${index}.targetPair`]
          : []),
      ];
    }),
  ];
}

/** Builds a baseline wrapped slot derived from registration copy.context. */
export function createRegistrationWrappedSlot(): WrappedTextSlot & {
  fontSize: 16;
} {
  const base = getRegistrationSlots().find(propEq("slotId", "copy.context"))!;
  return {
    ...base,
    policy: "wrap",
    text: "One two three four five six",
    fontSize: 16,
    width: 85,
    maxLines: 6,
    x: 400,
    y: 200,
    anchor: "end",
    availableBounds: { x: 0, y: 0, width: 960, height: 600 },
    normalizeWhitespace: true,
    breakLongWords: true,
  };
}

/** FitText props produced for a wrapped registration text slot. */
export type RegistrationFitOptions = {
  text: string;
  role: WrappedTextSlot["role"];
  fontSize: 16;
  width: number;
  maxLines: number;
  x: number;
  y: number;
  anchor: WrappedTextSlot["anchor"];
  normalizeWhitespace: WrappedTextSlot["normalizeWhitespace"];
  breakLongWords: WrappedTextSlot["breakLongWords"];
  slotContext: WrappedTextSlot & { fontSize: 16; checked: true };
};

/** Builds FitText layout options for a wrapped registration slot. */
export function createRegistrationFitOptions(
  slot: WrappedTextSlot & { fontSize: 16 },
): RegistrationFitOptions {
  return {
    text: slot.text,
    role: slot.role,
    fontSize: slot.fontSize,
    width: slot.width,
    maxLines: slot.maxLines,
    x: slot.x,
    y: slot.y,
    anchor: slot.anchor,
    normalizeWhitespace: slot.normalizeWhitespace,
    breakLongWords: slot.breakLongWords,
    slotContext: { ...slot, checked: true as const },
  };
}

function _assertSources(
  markup: string,
  measured: TextFitReport["layouts"][string],
): void {
  assert.ok(measured.profile === "generic");
  const sources = [
    ...markup.matchAll(
      /<tspan[^>]*font-family="([^"]+)" font-weight="([^"]+)" letter-spacing="([^"]+)"/g,
    ),
  ].map((entry) => {
    return [
      entry[1]
        .replaceAll("&quot;", '"')
        .replaceAll("&#x27;", "'")
        .replaceAll("&amp;", "&"),
      Number(entry[2]),
      Number(entry[3]),
    ];
  });
  const expected = measured.layout.lines.flatMap((line) => {
    return line.run.graphemes.map((glyph) => {
      return [
        CuratedFontInstances.getFontFamilyFromTextSource(glyph.source),
        glyph.source.weight,
        0,
      ];
    });
  });
  assert.deepEqual(sources, expected, measured.slot.slotId);
}

/** Asserts every painted slot matches preflight positions and font sources. */
export function assertRegistrationPositions(
  report: TextFitReport,
  markup: string,
): void {
  Object.entries(report.layouts).forEach(([id, measured]) => {
    assert.ok(measured.profile === "generic");
    const text = markup.match(
      new RegExp(
        `<text[^>]*data-text-slot="${id.replaceAll(".", "\\.")}"[^>]*>(.*?)</text>`,
        "s",
      ),
    );
    assert.ok(text, id);
    const spans = [
      ...text[1].matchAll(
        /<tspan x="([^"]+)" y="([^"]+)"[^>]*>(.*?)<\/tspan>/g,
      ),
    ].map((entry) => {
      return [Number(entry[1]), Number(entry[2]), entry[3]];
    });
    const first = measured.layout.lines[0]?.baseline ?? 0;
    const expected = measured.layout.lines.flatMap((line) => {
      const offset =
        measured.slot.anchor === "middle"
          ? line.run.advance / 2
          : measured.slot.anchor === "end"
            ? line.run.advance
            : 0;
      return line.run.graphemes.map((glyph) => {
        return [
          measured.slot.x - offset + glyph.x,
          measured.slot.y + line.baseline - first,
          glyph.text,
        ];
      });
    });
    assert.deepEqual(spans, expected, id);
    _assertSources(text[1], measured);
  });
}
