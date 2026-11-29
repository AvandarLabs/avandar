import { getChartTextSlot } from "../../legacy/getChartTextSlot";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../CoordinateFrameRegistration.schema";

/** Registration labels retain their authored fixed-size wrapping policy. */
export type RegistrationLabelSlot = WrappedTextSlot & { fontSize: FitTextSize };

const ITEM = "coordinate-frame-registration";

function _label(
  theme: ResolvedVideoTheme,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  x: number,
  y: number,
  width: number,
  fontSize: FitTextSize,
  maxLines: number,
): RegistrationLabelSlot {
  return {
    item: ITEM,
    slotId: fieldPath.join("."),
    fieldPath,
    tokenPath: "text.graphic.data",
    text,
    role: theme.semantic.text.graphic.data,
    x,
    y,
    width,
    fontSize,
    maxLines,
    normalizeWhitespace: true,
    breakLongWords: true,
    availableBounds: { x: 0, y: 0, width: 960, height: 600 },
  };
}

function _raw(
  theme: ResolvedVideoTheme,
  slotId: string,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  x: number,
  y: number,
  width: number,
  anchor: "start" | "end" = "start",
): TextSlot {
  return getChartTextSlot({
    theme,
    item: ITEM,
    roleName: "data",
    slotId,
    fieldPath,
    text,
    x,
    y,
    width,
    anchor,
    classicValidation: { policy: "unbounded" },
    availableBounds: { x: 0, y: 0, width: 960, height: 600 },
  });
}

function _axisSlots(
  theme: ResolvedVideoTheme,
  frame: "source" | "target",
  index: number,
  x: number,
  border: number,
): TextSlot[] {
  const axes: ReadonlyArray<readonly [string, string, number]> = [
    ["minimum", "0", 185],
    ["maximum", "100", 425],
    ["symbol", index ? "◇" : "○", 167],
  ];
  return axes.map(([name, text, y]) => {
    return {
      ..._raw(
        theme,
        `axes.${frame}.${name}`,
        ["frames", frame],
        text,
        x - 20,
        y,
        x - 20,
        "end",
      ),
      availableBounds: { x: 0, y: 0, width: x - border, height: 600 },
    };
  });
}

function _gridSlots(
  input: Input,
  theme: ResolvedVideoTheme,
  frame: "source" | "target",
  index: number,
): TextSlot[] {
  const x = index ? 555 : 65;
  const unit = `${frame}Unit` as const;
  const border =
    (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2;
  return [
    _label(theme, ["frames", frame], input.frames[frame], x, 140, 330, 14, 2),
    {
      ..._label(
        theme,
        ["frames", unit],
        input.frames[unit],
        x,
        167,
        330,
        12,
        2,
      ),
      availableBounds: { x: 0, y: 0, width: 960, height: 185 - border },
      unsupportedGeometry: theme.semantic.sketch.shape.roughness
        ? "rough-shape"
        : undefined,
    },
    ..._axisSlots(theme, frame, index, x, border),
  ];
}

function _pairSlots(
  input: Input,
  theme: ResolvedVideoTheme,
  point: Input["landmarks"][number],
  path: readonly ["landmarks", number],
  x: number,
): TextSlot[] {
  const targetX = point.x * input.transform.scaleX + input.transform.offsetX;
  const targetY = point.y * input.transform.scaleY + input.transform.offsetY;
  return [
    {
      ..._label(
        theme,
        [...path, "sourcePair"],
        `○ (${point.x}, ${point.y})`,
        x,
        516,
        210,
        12,
        3,
      ),
      fieldPath: [...path, "x"],
    },
    {
      ..._label(
        theme,
        [...path, "targetPair"],
        `◇ (${targetX}, ${targetY})`,
        x,
        562,
        210,
        12,
        3,
      ),
      fieldPath: [...path, "x"],
    },
  ];
}

function _ledgerSlots(
  input: Input,
  theme: ResolvedVideoTheme,
  point: Input["landmarks"][number],
  index: number,
): TextSlot[] {
  const x = 40 + index * 220;
  const path = ["landmarks", index] as const;
  return [
    _raw(theme, `${path.join(".")}.number`, path, `${index + 1}·`, x, 445, 26),
    _label(theme, [...path, "label"], point.label, x + 26, 445, 190, 12, 3),
    _label(theme, [...path, "id"], point.id, x, 493, 210, 12, 1),
    ...(input.showCoordinatePairs
      ? _pairSlots(input, theme, point, path, x)
      : []),
  ];
}

/**
 * Builds the unclipped copy, grid, axis, and landmark text slots for the
 * coordinate frame registration scene.
 *
 * Called by `getCoordinateFrameRegistrationTextSlots` before applying
 * neighbor and reference clearance bounds.
 */
export function getRegistrationSceneTextSlots(
  input: Input,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  return [
    _label(theme, ["copy", "context"], input.copy.context, 40, 34, 880, 16, 2),
    _label(theme, ["copy", "before"], input.copy.before, 40, 78, 420, 14, 3),
    _label(theme, ["copy", "after"], input.copy.after, 520, 78, 400, 14, 3),
    ...(["source", "target"] as const).flatMap((frame, index) => {
      return _gridSlots(input, theme, frame, index);
    }),
    ...input.landmarks.flatMap((point, index) => {
      return _ledgerSlots(input, theme, point, index);
    }),
  ];
}
