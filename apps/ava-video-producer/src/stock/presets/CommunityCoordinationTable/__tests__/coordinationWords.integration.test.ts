import assert from "node:assert/strict";
import test from "node:test";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getUnion,
  isInside,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  COORDINATION_INPUTS,
  COORDINATION_STAGE,
  getCoordinationInput,
} from "./coordinationStage";
import {
  getMove,
  getOthers,
  readCoordinationFrame,
} from "./readCoordinationFrame";

const { draw, getTheme, themeNames } = COORDINATION_STAGE;

/** Before the tap, with the marker in the air, and the result. */
const STILL_FRAMES = [24, 77, 150];
const TABLE = { left: 330, right: 630, top: 135, bottom: 490 };
const STAGE = { left: 0, right: 960, top: 0, bottom: 600 };
const COLOR_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
  "light-and-clear",
  "bright-muted",
];

/** Hand-drawn lines wander, so their places are read from the smooth ones. */
function _getSmoothName(themeName: string): string {
  return themeName.endsWith("-lines") && themeName !== "thickest-lines"
    ? "classic"
    : themeName;
}

themeNames.forEach((themeName) => {
  test(`words touch no other words, outlines or people under ${themeName}`, () => {
    ["default", "dense", "long-words"].forEach((id) => {
      const input = getCoordinationInput(id);
      STILL_FRAMES.forEach((frame) => {
        const at = `${id} f${frame}`;
        const { texts } = getDrawnStockPaintFromMarkup(
          draw({ input, frame, themeName }),
        );
        const { ink } = readCoordinationFrame(
          draw({ input, frame, themeName: _getSmoothName(themeName) }),
        );
        assert.ok(texts.length >= input.places.length * 3, at);
        texts.forEach((text, index) => {
          const own = getLetterBoxFromDrawnText(text);
          assert.ok(isInside(own, STAGE), `${at}: ${text.label} is cut off`);
          texts.slice(index + 1).forEach((other) => {
            assert.ok(
              !isOverlapping(own, getLetterBoxFromDrawnText(other)),
              `${at}: ${text.label} on ${other.label}`,
            );
          });
          if (isInside(own, TABLE)) {
            return;
          }
          ink.forEach((part) => {
            assert.ok(
              !isOverlapping(own, part) || isInside(own, part),
              `${at}: ${text.label} on ${JSON.stringify(part)}`,
            );
          });
        });
      });
    });
  });
});

/** Every opaque box, ring and marker of a frame, in the order it is painted. */
function _getFaces(markup: string): Array<Box & { fill: string }> {
  return [...markup.matchAll(/<(rect|circle)\b[^>]*>/g)].flatMap(
    ([tag, name]) => {
      const { fill = "none", ...own } = SvgFrames.getSvgAttributes(tag);
      const isOpaque = [own.opacity, own["fill-opacity"]].every((alpha) => {
        return alpha === undefined || Number(alpha) === 1;
      });
      if (!isOpaque || fill === "none") {
        return [];
      }
      const [x, y, width, height] = (
        name === "rect"
          ? [own.x, own.y, own.width, own.height]
          : [
              Number(own.cx) - Number(own.r),
              Number(own.cy) - Number(own.r),
              Number(own.r) * 2,
              Number(own.r) * 2,
            ]
      ).map(Number);
      return [{ left: x, top: y, right: x + width, bottom: y + height, fill }];
    },
  );
}

COLOR_THEMES.forEach((themeName) => {
  test(`every word is readable on what is painted under it under ${themeName}`, () => {
    const { ground } = getTheme(themeName).semantic.color;
    ["default", "changed"].forEach((id) => {
      STILL_FRAMES.forEach((frame) => {
        const markup = draw({
          input: getCoordinationInput(id),
          frame,
          themeName,
        });
        const faces = _getFaces(markup);
        getDrawnStockPaintFromMarkup(markup).texts.forEach((text) => {
          const face = faces
            .filter((box) => {
              return isInside(getLetterBoxFromDrawnText(text), box);
            })
            .at(-1);
          text.lines.forEach(({ fill, opacity, fillOpacity }) => {
            const ratio = getPaintedContrast({
              fill,
              opacity: opacity * fillOpacity,
              ground: face?.fill ?? ground,
            });
            assert.ok(ratio >= 4.5, `${id} f${frame} ${text.label}: ${ratio}`);
          });
        });
      });
    });
  });
});

/** How much the outline around some ink stands out on the table. */
function _getLineContrast({
  lines,
  ground,
}: Readonly<{ lines: readonly Ink[]; ground: string }>): number {
  return Math.max(
    ...lines
      .filter(({ left, right, top, bottom }) => {
        return Math.min(right - left, bottom - top) <= 4;
      })
      .map(({ color, opacity }) => {
        return getPaintedContrast({ fill: color, opacity, ground });
      }),
  );
}

COLOR_THEMES.forEach((themeName) => {
  test(`the marker in the air stands out most under ${themeName}`, () => {
    const input = getCoordinationInput("occupied-target");
    const { index } = getMove(input);
    const { ink, markers } = readCoordinationFrame(
      draw({ input, frame: 77, themeName }),
    );
    const { surface, ground } = getTheme(themeName).semantic.color;
    assert.match(surface, /^#[0-9a-f]{6}$/i, "the table is opaque");
    const carried = _getLineContrast({
      lines: markers[index].lines,
      ground: surface,
    });
    const sign = ink.filter(({ data }) => {
      return data["data-transit-sign"] !== undefined;
    });
    const quiet = [
      ...getOthers(markers, index).map(({ lines }) => {
        return _getLineContrast({ lines, ground: surface });
      }),
      _getLineContrast({ lines: sign, ground }),
    ];
    quiet.forEach((contrast) => {
      assert.ok(contrast >= 3, `${contrast} can be seen`);
      assert.ok(contrast < carried, `${contrast} is quieter than ${carried}`);
    });
  });
});

test("an open caption stands right beside the request it is about", () => {
  COORDINATION_INPUTS.filter(({ input }) => {
    return input.showUnassignedRequests;
  }).forEach(({ id, input }) => {
    const markup = draw({ input, frame: 150 });
    const { ink } = readCoordinationFrame(markup);
    const boxes = (name: string) => {
      return input.places.map((place) => {
        return getUnion(
          ink.filter(({ data }) => {
            return data[name] === place.id;
          }),
        );
      });
    };
    const cards = boxes("data-request-card");
    boxes("data-unassigned-caption").forEach((key, index) => {
      if (!key) {
        return;
      }
      const gaps = cards.map((card) => {
        assert.ok(card);
        return Math.max(card.top - key.bottom, key.top - card.bottom);
      });
      assert.ok(gaps[index] <= 8, `${id}: ${gaps[index]} from its card`);
      getOthers(gaps, index).forEach((gap) => {
        assert.ok(gap > gaps[index] + 8, `${id}: ${gap} from another card`);
      });
    });
  });
});
