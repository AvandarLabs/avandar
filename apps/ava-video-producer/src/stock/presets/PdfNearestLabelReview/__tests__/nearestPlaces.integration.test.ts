import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { makePresetStage } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { PdfNearestLabelReview } from "../PdfNearestLabelReview";
import { inputSchema, type Input } from "../PdfNearestLabelReview.schema";
import { getPagePlaces } from "../ReviewPage/getPagePlaces";
import {
  getPagePoint,
  getTexts,
  NEAREST_INPUTS,
  NEAREST_NAMES,
  nearestStage,
} from "./nearestStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import { valNotEq } from "@avandar/utils";

const { drawShot, getMarkedBox, getMarkedInk, getTheme, paintThemes } =
  nearestStage;
/** The marks that stand for blanks belong to the words over them. */
const BLANK_MARKS = /<rect data-literal-underline=""[^>]*><\/rect>/gu;
const PAGE = { left: 60, top: 170, right: 460, bottom: 470 };

type Point = { x: number; y: number };

/** How far a point is from a straight line between two others. */
function _getDistanceToLine({
  point,
  from,
  to,
}: Readonly<{ point: Point; from: Point; to: Point }>): number {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const share =
    ((point.x - from.x) * dx + (point.y - from.y) * dy) /
    Math.max(1e-9, dx * dx + dy * dy);
  const t = Math.min(1, Math.max(0, share));
  return Math.hypot(point.x - from.x - t * dx, point.y - from.y - t * dy);
}

/** The least distance of a box from a line, read along the box's edges. */
function _getBoxDistance({
  box,
  from,
  to,
}: Readonly<{ box: Box; from: Point; to: Point }>): number {
  const steps = Array.from({ length: 21 }, (_, index) => {
    return index / 20;
  });
  return Math.min(
    ...steps.flatMap((along) => {
      return steps.map((down) => {
        const point = {
          x: box.left + along * (box.right - box.left),
          y: box.top + down * (box.bottom - box.top),
        };
        return _getDistanceToLine({ point, from, to });
      });
    }),
  );
}

/** Fails where the figure as large as it gets has no free place. */
function _assertRoomForLargest(input: Input): void {
  const from = getPagePoint(input.figure);
  const { figure, keys } = getPagePlaces({
    input,
    widthShare: 0.75 * input.figure.text.length,
    sizes: [32, 28, 24, 20, 18, 16, 14, 12],
  });
  const { x, y, width, height } = figure.box;
  const box = { left: x, top: y, right: x + width, bottom: y + height };
  const where = JSON.stringify([input.figure, input.labels]);
  assert.ok(isInside(box, PAGE), where);
  input.labels.map(getPagePoint).forEach((to, index) => {
    assert.ok(_getBoxDistance({ box, from, to }) >= 5, where);
    assert.ok(_getBoxDistance({ box, from: to, to: keys[index] }) >= 5, where);
  });
}

/** Fails where the figure or a key stands on a line, a point or an edge. */
function _assertFreePage(
  shot: Readonly<Shot<Input> & Readonly<{ input: Input; where: string }>>,
): void {
  const { input, where } = shot;
  const from = getPagePoint(input.figure);
  const ends = input.labels.map(getPagePoint);
  // The figure may read like one of the keys, which are smaller.
  const [word] = getTexts(shot)
    .filter(({ label, left }) => {
      return label === input.figure.text && left < 460;
    })
    .sort((one, other) => {
      return other.size - one.size;
    });
  const badges = [0, 1].map((index) => {
    return getMarkedBox({
      ...shot,
      name: "data-key-badge",
      value: `page:${index}`,
    })!;
  });
  assert.ok(isInside(word, PAGE), `${where} figure on the page`);
  [word, ...badges].forEach((box, index) => {
    assert.ok(isInside(box, PAGE), `${where} ${index} on the page`);
    ends.forEach((to) => {
      const distance = _getBoxDistance({ box, from, to });
      assert.ok(distance >= 3, `${where} ${index} ${distance}`);
    });
  });
  badges.forEach((badge) => {
    assert.ok(!isOverlapping(badge, word), `${where} key on the figure`);
  });
  assert.ok(!isOverlapping(badges[0], badges[1]), `${where} key on key`);
}

NEAREST_NAMES.forEach((name) => {
  test(`no words run into words, lines, points or edges: ${name}`, () => {
    const input = NEAREST_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [28, 45, 60, 94, 113].forEach((frame) => {
        const shot = { frame, input, themeName };
        const markup = drawShot(shot).replace(BLANK_MARKS, "");
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listWordClashes({ markup }), [], where);
      });
      const where = `${name} ${themeName}`;
      _assertFreePage({ frame: 60, input, themeName, where });
    });
  });
});

test("figure and keys find a free place wherever the three points are", () => {
  const places = [5, 28, 50, 73, 95];
  const texts = ["8", "1,250", "WWWWWWWWWWWW"];
  const points = places.flatMap((x) => {
    return places.map((y) => {
      return { x, y };
    });
  });
  points.forEach((figure, figureIndex) => {
    points.forEach((first, firstIndex) => {
      // Another second name for each pair, all over the page.
      const second = points[(figureIndex * 7 + firstIndex * 11 + 3) % 25];
      if (first === figure || second === figure) {
        return;
      }
      const text = texts[(figureIndex + firstIndex) % 3];
      const [west, east] = NEAREST_INPUTS.default.labels;
      const input = {
        ...NEAREST_INPUTS.default,
        figure: { ...figure, text },
        labels: [
          { ...west, ...first },
          { ...east, ...second },
        ],
      };
      const where = JSON.stringify([text, figure, first, second]);
      _assertFreePage({ frame: 60, input, where });
      _assertRoomForLargest(input);
    });
  });
});

test("every number is 24 units large, or as large as its place allows", () => {
  NEAREST_NAMES.forEach((name) => {
    const input = NEAREST_INPUTS[name];
    [60, 74, 113, 165].forEach((frame) => {
      ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
        (themeName) => {
          const numbers = getTexts({ frame, input, themeName }).filter(
            ({ label }) => {
              return label.startsWith("≈") || /^[\d,.]+$/u.test(label);
            },
          );
          numbers
            .filter(({ label, size }) => {
              // The smaller 1 and 2 are the keys of the names.
              return !/^[12]$/u.test(label) || size >= 20;
            })
            .forEach(({ label, size }) => {
              assert.ok(size >= 24, `${name} ${themeName} ${label} ${size}`);
            });
        },
      );
    });
  });
});

test("a theme's larger numbers still fit and its smaller ones are followed", () => {
  const stage = makePresetStage<Input>({
    presetId: "pdf-nearest-label-review",
    Preset: PdfNearestLabelReview,
    inputSchema,
    themes: [14, 40, 96].map((size) => {
      return {
        name: `numbers-${size}`,
        themeId: "classic",
        patches: [{ fontSizes: { "6xl": `${size}px` } }],
      };
    }),
  });
  NEAREST_NAMES.forEach((name) => {
    [14, 40, 96].forEach((size) => {
      const input = NEAREST_INPUTS[name];
      const themeName = `numbers-${size}`;
      // How near a slanting line comes is judged exactly further up.
      const markup = stage
        .draw({ frame: 150, input, themeName })
        .replace(
          /<g data-distance-guide="[^"]*"><line[^>]*><\/line><\/g>/gu,
          "",
        );
      assert.deepEqual(listWordClashes({ markup }), [], `${name} ${size}`);
    });
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "unresolved", "clearButFarther"] as const).forEach((name) => {
      [28, 60, 95, 113].forEach((frame) => {
        const markup = drawShot({
          frame,
          input: NEAREST_INPUTS[name],
          themeName,
        });
        assert.deepEqual(
          listFaintWords({ markup, ground }),
          [],
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});

test("the chosen name stands out and the other one never does", () => {
  INK_THEMES.filter(valNotEq("clear-colors")).forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const getOutline = ({
      id,
      frame,
    }: Readonly<{ id: string; frame: number }>): number => {
      const { color, opacity } = getMarkedInk({
        frame,
        input: NEAREST_INPUTS.default,
        themeName,
        name: "data-candidate-label",
        value: id,
      })
        .filter(({ data }) => {
          return data["data-card-outline"] !== undefined;
        })
        .at(-1)!;
      return getPaintedContrast({ fill: color, opacity, ground });
    };
    const other = getOutline({ id: "east", frame: 113 });
    const { color, opacity } = getMarkedInk({
      frame: 113,
      input: NEAREST_INPUTS.default,
      themeName,
      name: "data-chosen-outline",
    })[0];
    const chosen = getPaintedContrast({ fill: color, opacity, ground });
    assert.ok(chosen > other, `${themeName} ${chosen} ${other}`);
    assert.equal(other, getOutline({ id: "east", frame: 94 }), themeName);
  });
});
