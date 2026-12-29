import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { exerciseBatch01Paint as _exercise } from "./batch01Paint.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemePatch } from "../../videoTheme/videoTheme.types";
import type { StockRequest } from "../contracts/StockContract.types";

function _graphicPatch(graphic: Record<string, unknown>): VideoThemePatch {
  return { other: { video: { semantic: { text: { graphic } } } } };
}

function _risePatch({
  distance,
  duration,
}: Readonly<{ distance: number; duration: number }>): VideoThemePatch {
  return {
    other: {
      video: {
        semantic: {
          motion: {
            entranceStyle: "rise",
            entrance: { distance, duration, easing: [0, 0, 1, 1] },
            tempo: 1,
            stagger: { list: 0 },
            easingProfile: "authored",
          },
        },
      },
    },
  };
}

test("Word Reveal keeps its mask and original grapheme ranges with a scoped face", () => {
  const request: StockRequest = {
    preset: "word-reveal",
    input: { words: [{ word: "ß A", accented: true }], showArrow: false },
  };
  const patch = _graphicPatch({
    title: {
      family: "inter",
      weight: "400",
      transform: "uppercase",
      letterSpacing: -0.01,
    },
  });
  const { report, draw } = _exercise(request, [patch], 179);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const layout = Object.values(report.layouts).find(({ slot }) => {
    return slot.slotId === "words.0.word";
  });
  assert.ok(layout?.profile === "generic");
  assert.equal(layout.slot.fontSize, 91);
  assert.equal(layout.layout.originalText, "ß A");
  assert.deepEqual(
    layout.layout.lines[0]?.run.graphemes.map(({ start, end }) => {
      return [start, end];
    }),
    [
      [0, 1],
      [0, 1],
      [1, 2],
      [2, 3],
    ],
  );
  const settled = draw();
  assert.match(
    settled,
    /<clipPath id="[^"]+-word-0"><rect x="[^"]+" y="[^"]+" width="232" height="99"/,
  );
  assert.match(
    settled,
    /-word-0\)"><g transform="translate\(0 0\)"><text[^>]+aria-label="ß A"/,
  );
  const baseline = settled.match(
    /aria-label="ß A"[^>]*><tspan[^>]*\by="([^"]+)"/,
  )?.[1];
  assert.equal(Number(baseline), layout.slot.y);
  const transit = _exercise(request, [patch], 0);
  assert.match(
    transit.draw(),
    /-word-0\)"><g transform="translate\(0 [1-9][\d.]+\)"><text[^>]+aria-label="ß A"/,
  );
});

const MOVING_FIELDS = [
  { preset: "data-pipeline", slotId: "stages.0.label", cue: 16 },
  { preset: "schema-mapping", slotId: "targetLabel", cue: 12 },
  { preset: "schema-mapping", slotId: "mappings.0.source", cue: 18 },
  { preset: "schema-mapping", slotId: "mappings.0.type", cue: 22 },
  { preset: "source-merge", slotId: "sources.0.kind", cue: 12 },
  { preset: "source-merge", slotId: "destination.label", cue: 108 },
  { preset: "stagger-cards", slotId: "cards.0.detail", cue: 15 },
  { preset: "node-traversal", slotId: "nodes.0.label", cue: 12 },
  { preset: "radial-network", slotId: "spokes.0", cue: 12 },
  { preset: "radial-network", slotId: "hub.label", cue: 12 },
] as const;

MOVING_FIELDS.forEach(({ preset, slotId, cue }) => {
  test(preset + " measures " + slotId + " where its entrance paints", () => {
    const request = { preset };
    // Every pipeline card has arrived by f43, before the first stage works.
    const isPipeline = preset === "data-pipeline";
    const frame = isPipeline ? 30 : Math.max(90, cue + 60);
    const duration = isPipeline ? 43 - cue : 120;
    const distance = 30;
    // A pipeline card is plainly seen on its cue, 40 percent of the way in.
    const travelled = isPipeline ? 0.6 * distance : distance;
    const result = _exercise(
      request,
      [_risePatch({ distance, duration: 120 })],
      frame,
    );
    assert.equal(result.report.ok, true, JSON.stringify(result.report.issues));
    const report = getRenderedTextFitReport({
      request,
      outerSource: result.source,
      frames: [frame],
    });
    const layout = report.layouts[slotId];
    assert.ok(layout?.profile === "generic");
    const svg = result.draw();
    const segment = [
      ...svg.matchAll(
        /<text[^>]*data-text-slot="([^"]+)"[^>]*><tspan[^>]*\by="([^"]+)"/g,
      ),
    ].find((match) => {
      return match[1] === slotId;
    });
    assert.ok(segment);
    // The merged destination fades in place on its contact frame, so its
    // label is measured where it paints, with no entrance rise.
    const offset =
      slotId === "destination.label"
        ? 0
        : travelled * (1 - (frame - cue) / duration);
    assert.ok(
      Math.abs(layout.slot.y - Number(segment[2]) - offset) < 0.001,
      slotId,
    );
  });
});

(
  ["data-pipeline", "schema-mapping", "source-merge", "scan-lines"] as const
).forEach((preset) => {
  test(
    preset + " rejects text using unverified rough enclosure geometry",
    () => {
      const result = _exercise(
        { preset },
        [
          {
            other: {
              video: {
                semantic: {
                  sketch: {
                    box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
                  },
                },
              },
            },
          },
        ],
        179,
      );
      assert.ok(
        result.report.issues.some(({ reason }) => {
          return reason === "unsupported-geometry";
        }),
      );
      assert.throws(result.draw, /unsupported-geometry/);
    },
  );
});

test("changed Scan Lines paints only its authored slots in order with stable first and last rows", () => {
  const preset = "scan-lines";
  const changed = stockContracts[preset].fixtures.find(({ id }) => {
    return id === "changed";
  });
  assert.ok(changed);
  const request = { preset, input: changed.input } as const;
  const fieldIds = changed.input.fields.map((_, index) => {
    return `fields.${index}`;
  });
  [0, 60, 179].forEach((frame) => {
    const result = _exercise(request, [], frame);
    const report = getRenderedTextFitReport({
      request,
      frames: [frame],
      outerSource: result.source,
    });
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    const markup = result.draw();
    assert.match(markup, /<rect x="153" y="142" width="691" height="344"/u);
    const paintedIds = [...markup.matchAll(/data-text-slot="([^"]+)"/gu)].map(
      (match) => {
        return match[1];
      },
    );
    assert.deepEqual(paintedIds, Object.keys(report.layouts));
    assert.deepEqual(
      paintedIds.filter((id) => {
        return id?.startsWith("fields.");
      }),
      fieldIds,
    );
    [0, fieldIds.length - 1].forEach((index) => {
      const layout = report.layouts[fieldIds[index]!];
      assert.ok(layout?.profile === "generic");
      assert.equal(layout.slot.text, changed.input.fields[index]);
      assert.equal(layout.slot.y, 187 + index * 55);
      assertGeospatialSlotPaint(layout, markup);
    });
  });
});
