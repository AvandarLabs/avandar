/** Narrow native-CSS oracle for transformed analytical and painted runs. */
import assert from "node:assert/strict";
import {
  FontOracle,
  type OracleSample,
} from "../../scripts/fonts/fixtures/FontOracle";
import { getTextRunFromText } from "../../src/textMetrics/getTextRunFromText";
import { getTextPresentationFromRun } from "../../src/textMetrics/theme/getTextPresentationFromRun";
import {
  CURATED_FONT_INSTANCES,
  getFallbacksFromFontInstance,
} from "../../src/videoTheme/videoFontRegistry/CuratedFontInstances";
import type {
  TextStyle,
  TextTransform,
} from "../../src/textMetrics/textMetrics.types";

const CASES: ReadonlyArray<readonly [TextTransform, string]> = [
  ["uppercase", "e\u0301 straße AV↦01"],
  ["lowercase", "É STRASSE ẞ AV↦01"],
  ["capitalize", "a¼b a²b a½b"],
  ["capitalize", "foo_ __foo foo__ foo__bar 12foo_foo"],
  ["capitalize", "foo..bar foo::bar foo''bar foo’’bar"],
  ["capitalize", "e\u0301lan a\u0308ngel_ßeta"],
  ["capitalize", "foo.bar"],
  ["capitalize", "foo/bar"],
  ["capitalize", "foo:bar"],
  ["capitalize", "foo+bar"],
  ["capitalize", "foo_bar"],
  ["capitalize", "foo@bar"],
  ["capitalize", "a1b2 _foo foo’bar foo·bar 'foo'"],
  ["capitalize", "ßeta ĳssel élan's STRASSE foo-bar 12abc (test)"],
];
function _sample(style: TextStyle, text: string): OracleSample {
  const result = getTextRunFromText({ style, text });
  assert.ok(result.ok, JSON.stringify(result));
  const presentation = getTextPresentationFromRun({ style, run: result.value });
  assert.ok(presentation.profile === "generic");
  return {
    text: result.value.text,
    advance: result.value.advance,
    attributes: {
      ...presentation.attributes,
      fontFamily: [
        ...new Set([
          presentation.attributes.fontFamily,
          ...presentation.spans.map((span) => {
            return span.fontFamily;
          }),
        ]),
      ].join(", "),
    },
    spans: presentation.spans,
  };
}
async function _verify(style: TextStyle, text: string): Promise<void> {
  const sample = _sample(style, text);
  const native = {
    ...sample,
    text: text.normalize("NFC"),
    attributes: { ...sample.attributes, textTransform: style.textTransform! },
  };
  assert.equal(
    sample.text,
    await FontOracle.transform(native),
    `${style.textTransform} native innerText: ${text}`,
  );
  const [observed] = await FontOracle.measure([native]);
  const tolerance = Math.max(0.1, Math.abs(observed!.svgWidth) * 0.001);
  assert.ok(
    Math.abs(sample.advance - (observed!.svgWidth - style.tracking)) <=
      tolerance,
    `${style.textTransform}: ${text} metric=${sample.advance} native=${observed!.svgWidth - style.tracking}`,
  );
  for (const anchor of ["start", "middle", "end"]) {
    const positioned = await FontOracle.positioned(sample, 77, anchor);
    const factor = anchor === "middle" ? 0.5 : anchor === "end" ? 1 : 0;
    const expectedStart = -factor * (observed!.svgWidth - style.tracking);
    assert.ok(Math.abs(positioned.svg.start - expectedStart) <= tolerance);
    assert.ok(
      Math.abs(positioned.svg.end - expectedStart - sample.advance) <=
        tolerance,
    );
    assert.equal(positioned.svg.baseline, 77);
  }
  const nativeRaster = await FontOracle.raster(native, false);
  const positionedRaster = await FontOracle.raster(sample, true);
  for (const edge of ["xMin", "xMax", "yMin", "yMax"] as const) {
    assert.ok(
      Math.abs(nativeRaster[edge] - positionedRaster[edge]) <= 1,
      `${style.textTransform} ${edge}: native=${nativeRaster[edge]} positioned=${positionedRaster[edge]}`,
    );
  }
}

/** Verifies all casing policies against Chrome's independent CSS transform. */
export async function verifyTextTransforms(): Promise<void> {
  const instance = CURATED_FONT_INSTANCES.find((candidate) => {
    return (
      candidate.fontId === "figtreeStudio" && candidate.instanceId === "700"
    );
  })!;
  for (const [textTransform, text] of CASES) {
    await _verify(
      {
        profile: "generic",
        font: instance.font,
        metricsSha256: instance.metricsSha256,
        fallbacks: getFallbacksFromFontInstance(instance),
        fontSize: 26,
        lineHeight: 52,
        tracking: 0.52,
        textTransform,
      },
      text,
    );
  }
}
