import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { GeneralLiteralFixtures as fixtures } from "./GeneralLiteralFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "late-type-evidence";

function _getLatePaint(font: string) {
  const input = stockContracts[preset].defaultInput;
  const source = getChartSource(font);
  const motion = makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(source).semantic.motion,
  );
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, true);
  return { input, source, motion, report };
}

type LatePaint = ReturnType<typeof _getLatePaint>;

function _getExpectedLateIds(paint: LatePaint, frame: number) {
  const { input, motion } = paint;
  return [
    "copy.context",
    "labels.column",
    "copy.source",
    "copy.result",
    "labels.provisional",
    "labels.rows",
    "values.count",
    ...(frame >= 101 ? ["labels.text"] : []),
    ...input.values.flatMap((_, index) => {
      return frame >= (index === 3 ? 56 : 13 + index * motion.stagger.list) &&
        (frame < 101 || frame >= 139)
        ? [`values.${index}.source`]
        : [];
    }),
    ...(frame >= 101
      ? input.values.map((_, index) => {
          return `values.${index}.output`;
        })
      : []),
  ];
}

function _getLatePose(paint: LatePaint, id: string, frame: number) {
  const { input, motion, report } = paint;
  const layout = report.layouts[id];
  assert.ok(layout, id);
  const index = layout.slot.fieldPath[1];
  let pose;
  if (
    typeof index === "number" &&
    id.endsWith(".source") &&
    index === input.values.length - 1
  ) {
    const progress = motion.ramp(frame, 56, 44, motion.entrance.easing);
    pose = { x: 88, y: layout.slot.y + 16 * (1 - progress) };
  }
  if (typeof index === "number" && id.endsWith(".output")) {
    const progress = motion.ramp(
      frame,
      101 + index * motion.stagger.list,
      motion.scale(28),
      motion.travel.easing,
    );
    pose = { x: 88 + 476 * progress, y: layout.slot.y };
  }
  return pose;
}

function _assertLateFramePaint(paint: LatePaint, frame: number) {
  const { input, source, report } = paint;
  const markup = fixtures.render(preset, input, source, frame);
  const ids = [...markup.matchAll(/<text[^>]*data-text-slot="([^"]+)"/g)].map(
    (match) => {
      return match[1];
    },
  );
  assert.deepEqual([...ids].sort(), _getExpectedLateIds(paint, frame).sort());
  ids.forEach((id) => {
    assertGeospatialSlotPaint(
      report.layouts[id],
      markup,
      _getLatePose(paint, id, frame),
    );
  });
  assert.equal(ids.includes("labels.text"), frame >= 101);
  assert.equal(
    ids.filter((id) => {
      return id.endsWith(".output");
    }).length,
    frame >= 101 ? 4 : 0,
  );
}

test("late evidence checked paint keeps local intrinsic runs during late arrival and transfer", () => {
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    const paint = _getLatePaint(font);
    [13, 56, 75, 100, 101, 120, 139, 150].forEach((frame) => {
      _assertLateFramePaint(paint, frame);
    });
  });
});

test("late evidence raw data preserves source casing, markers and all twelve font instances", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    values: ["12", "8", "4", "a\tCafe\u0301\r\n"],
  };
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    ["400", "500", "600", "700"].forEach((weight) => {
      const source = getScopedVideoThemeSource({
        outer: GeneralFitTextFixtures.source(font, weight, 0.05),
        inner: {
          patches: [
            {
              other: {
                video: {
                  semantic: {
                    text: {
                      graphic: { body: { family: "inter", lineHeight: 1.5 } },
                    },
                  },
                },
              },
            },
          ],
        },
      });
      const report = fixtures.report(preset, input, source);
      assert.equal(report.ok, true, JSON.stringify(report.issues));
      const literal = report.layouts["values.3.source"];
      const count = report.layouts["values.count"];
      assert.ok(literal.profile === "generic" && count.profile === "generic");
      assert.equal(literal.style.font.fontId, font);
      assert.equal(literal.style.font.weight, Number(weight));
      assert.equal(count.style.font.fontId, "inter");
      assert.equal(literal.layout.lines[0].text, "a⇥Café␍↵");
      assertGeospatialSlotPaint(
        literal,
        fixtures.render(preset, input, source, 150),
      );
      assertGeospatialSlotPaint(
        count,
        fixtures.render(preset, input, source, 150),
      );
    });
  });
});

test("late evidence omits post-transfer originals while retaining exact lexical outputs", () => {
  const input = stockContracts[preset].fixtures.find(
    propEq("id", "changed"),
  )!.input;
  const markup = fixtures.render(preset, input);
  assert.equal(
    (markup.match(/data-text-slot="values.[0-9]+.source"/g) ?? []).length,
    0,
  );
  assert.equal(
    (markup.match(/data-text-slot="values.[0-9]+.output"/g) ?? []).length,
    4,
  );
  assert.ok(markup.includes('data-text-slot="labels.review"'));
});
