import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getSvgAttributeMatchesFromMarkup } from "../../../../tests/helpers/getSvgAttributeMatchesFromMarkup/getSvgAttributeMatchesFromMarkup";
import { registerStockDefaultTextAssertions } from "../../../../tests/helpers/registerStockDefaultTextAssertions";
import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../tests/helpers/SvgAttributes";
import { SvgPaintAssertions } from "../../../../tests/helpers/SvgPaintAssertions/SvgPaintAssertions";
import { getInks } from "./__tests__/registrationStage";
import { CoordinateFrameRegistration } from "./CoordinateFrameRegistration";
import { coordinateFrameRegistrationContract as contract } from "./CoordinateFrameRegistration.contract";
import {
  DEFAULT_INPUT,
  CHANGED_INPUT,
  fixtures,
  INVALID_INPUTS,
} from "./CoordinateFrameRegistration.fixtures";
import { inputSchema, type Input } from "./CoordinateFrameRegistration.schema";

function _assertHiddenCoordinatePairs(): void {
  assert.equal(
    getSvgAttributeMatchesFromMarkup({
      markup: _render({ frame: 150, input: CHANGED_INPUT }),
      attribute: "data-coordinate-pair",
    }).tags.length,
    0,
  );
}

function _assertAuthoredLandmarkTargets(
  markup: ReturnType<typeof _render>,
): void {
  assert.deepEqual(
    getSvgAttributeMatchesFromMarkup({
      markup: markup,
      attribute: "data-landmark",
    }).tags.map((tag) => {
      return [
        SvgAttributes.getNumberFromMarkup({
          attributes: tag,
          name: "data-target-x",
        }),
        SvgAttributes.getNumberFromMarkup({
          attributes: tag,
          name: "data-target-y",
        }),
      ];
    }),
    [
      [0, 0],
      [100, 100],
    ],
  );
}

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      {},
      createElement(CoordinateFrameRegistration, {
        frame,
        accent: "#3caeff",
        id: "packet29",
        input,
      }),
    ),
  );
}

/** The middle of the first landmark's mark in one of the grids. */
function _getMarkMiddle({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): [number, number] {
  const place = name === "data-source-mark" ? "10,20" : "30,20";
  const own = getInks({ markup, name }).filter(({ data }) => {
    return data[name] === place;
  });
  assert.ok(own.length > 0, `${name} is painted`);
  const { left, right, top, bottom } = own[0];
  return [
    Number(((left + right) / 2).toFixed(6)),
    Number(((top + bottom) / 2).toFixed(6)),
  ];
}

function _getVisibleTexts({ input }: Readonly<{ input: Input }>): string[] {
  return [
    ...Object.values(input.copy),
    ...Object.values(input.frames),
    ...input.landmarks.map(prop("label")),
  ];
}
const EXCLUSIONS: string[] = ["id", "source", "target"];
registerStockPresetAssertions({
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  contract,
  invalidInputs: INVALID_INPUTS,
  render: _render,
  excludedTextFields: EXCLUSIONS,
  getVisibleTexts: _getVisibleTexts,
});
registerStockDefaultTextAssertions({
  contract,
  expectedTextPaths: [
    ["landmarks", 0, "label"],
    ["landmarks", 1, "label"],
    ["landmarks", 2, "label"],
    ["frames", "source"],
    ["frames", "target"],
    ["frames", "sourceUnit"],
    ["frames", "targetUnit"],
    ["copy", "context"],
    ["copy", "before"],
    ["copy", "after"],
  ],
  suppliedInputs: fixtures.map(prop("input")),
});
registerStockTextLayoutAssertions({
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: EXCLUSIONS,
  getVisibleTexts: _getVisibleTexts,
});

test("default A registers at actual target canvas coordinate corresponding to thirty, twenty", () => {
  const markup = _render({ frame: 150 });
  const points = getSvgAttributeMatchesFromMarkup({
    markup: markup,
    attribute: "data-landmark",
  }).tags;
  assert.equal(points.length, 3);
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: points[0],
      name: "data-target-x",
    }),
    30,
  );
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: points[0],
      name: "data-target-y",
    }),
    20,
  );
  assert.deepEqual(_getMarkMiddle({ markup, name: "data-target-mark" }), [
    555 + 30 * 2.4,
    185 + 20 * 2.4,
  ]);
  assert.match(markup, /\(30, 20\)/);
});
test("every landmark uses both affine coefficients with unchanged identity and exact transformed boundaries", () => {
  const input = {
    ...DEFAULT_INPUT,
    landmarks: [
      { id: "", label: "", x: 25, y: 20 },
      { id: "界".repeat(12), label: "Bound", x: 75, y: 100 },
    ],
    transform: { scaleX: 2, scaleY: 1.25, offsetX: -50, offsetY: -25 },
  };
  const markup = _render({ frame: 150, input: inputSchema.parse(input) });
  assert.deepEqual(
    getSvgAttributeMatchesFromMarkup({
      markup: markup,
      attribute: "data-landmark",
    }).values,
    ["", "界".repeat(12)],
  );
  _assertAuthoredLandmarkTargets(markup);
  assert.equal(
    inputSchema.safeParse({
      ...input,
      transform: { ...input.transform, offsetX: -49 },
    }).success,
    false,
  );
});
test("source points stay in place while each target appears at its contact and units stay owned by their grids", () => {
  const looks = [52, 79, 80, 92, 104, 150].map((frame) => {
    const markup = _render({ frame });
    return {
      found: getSvgAttributeMatchesFromMarkup({
        markup,
        attribute: "data-landmark",
      }).values,
      source: getInks({ markup, name: "data-source-mark" }),
      target: getInks({ markup, name: "data-target-mark" }),
    };
  });
  assert.deepEqual(looks.map(prop("found")), [
    [],
    [],
    ["a"],
    ["a", "b"],
    ["a", "b", "c"],
    ["a", "b", "c"],
  ]);
  looks.forEach(({ source }) => {
    assert.deepEqual(source, looks[0].source);
  });
  assert.deepEqual(
    _getMarkMiddle({
      markup: _render({ frame: 52 }),
      name: "data-source-mark",
    }),
    [65 + 10 * 2.4, 185 + 20 * 2.4],
  );
  // Nothing travels: the first target is on its place as soon as it is there.
  assert.deepEqual(
    _getMarkMiddle({
      markup: _render({ frame: 80 }),
      name: "data-target-mark",
    }),
    [555 + 30 * 2.4, 185 + 20 * 2.4],
  );
  _assertHiddenCoordinatePairs();
  Object.values(DEFAULT_INPUT.frames).forEach((text) => {
    return assert.ok(_render({ frame: 80 }).includes(`aria-label="${text}"`));
  });
  assert.ok(
    _render({ frame: 80 }).indexOf("data-grid-ground") <
      _render({ frame: 80 }).indexOf("data-landmark"),
  );
});
test("full precision coordinate pairs coexist with all maximum labels and units", () => {
  const input = inputSchema.parse({
    ...fixtures[2].input,
    landmarks: fixtures[2].input.landmarks.map((point, index) => {
      return {
        ...point,
        id: `${"界".repeat(11)}${index}`,
        x: 0.0000010000000000000002,
        y: 0.0000010000000000000002,
      };
    }),
    transform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 },
  });
  assert.doesNotThrow(() => {
    return _render({ frame: 150, input: input });
  });
});

test("complete authored captions remain clear of other captions and opaque foreground rectangles", () => {
  fixtures.forEach(({ input }) => {
    [40, 47, 60, 73, 80, 92, 104, 110, 139, 150].forEach((frame) => {
      const paint = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(
        _render({ frame: frame, input: input }),
      );
      SvgPaintAssertions.assertPaintClearance({
        texts: paint.filter((item) => {
          return item.kind === "text" && item.ariaLabel !== undefined;
        }),
        rectangles: paint.filter((item) => {
          return (
            item.kind === "rect" &&
            item.fill !== "none" &&
            item.opacity * item.fillOpacity > 0.9
          );
        }),
      });
    });
  });
});
