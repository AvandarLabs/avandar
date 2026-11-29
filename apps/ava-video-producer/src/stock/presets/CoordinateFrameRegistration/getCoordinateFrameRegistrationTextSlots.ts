import { getBoundsFromEdges } from "../../../textMetrics/getBoundsFromEdges";
import { getUnionFromBounds } from "../../../textMetrics/getUnionFromBounds";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getChartTextSlot } from "../legacy/getChartTextSlot";
import {
  getRegistrationReferenceClearance,
  getRegistrationReferenceBottom,
} from "./getRegistrationReferenceClearance";
import type { TextBounds } from "../../../textMetrics/textMetrics.types";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { Input } from "./CoordinateFrameRegistration.schema";

/** Registration labels retain their authored fixed-size wrapping policy. */
export type RegistrationLabelSlot = WrappedTextSlot & { fontSize: FitTextSize };
const ITEM = "coordinate-frame-registration";

/** Every registration string and local rectangle, independent of animation. */
export function getCoordinateFrameRegistrationTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): readonly TextSlot[] {
  const slots: TextSlot[] = [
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
  const guarded = slots.map((slot) => {
    const nearShape =
      slot.slotId.startsWith("axes.") ||
      /^landmarks\.\d+\.(number|label)$/.test(slot.slotId);
    return nearShape && theme.semantic.sketch.shape.roughness
      ? { ...slot, unsupportedGeometry: "rough-shape" as const }
      : slot;
  });
  return _withReferenceClearance(_withClearance(guarded, input), input, theme);
}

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
      ? [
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
              `◇ (${point.x * input.transform.scaleX + input.transform.offsetX}, ${point.y * input.transform.scaleY + input.transform.offsetY})`,
              x,
              562,
              210,
              12,
              3,
            ),
            fieldPath: [...path, "x"],
          },
        ]
      : []),
  ];
}
function _paint(slot: TextSlot): TextBounds | undefined {
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: undefined,
    unsupportedGeometry: undefined,
  });
  if (!measured.ok || measured.value.profile === "classic") {
    return undefined;
  }
  const layout = measured.value.layout;
  const baseline = layout.lines[0]?.baseline ?? 0;
  const stroke = (slot.role.strokeWidth ?? 0) / 2;
  return (
    getUnionFromBounds(
      layout.lines.flatMap((line) => {
        const ink = line.run.inkBounds;
        if (!ink) {
          return [];
        }
        const offset =
          slot.anchor === "middle"
            ? line.run.advance / 2
            : slot.anchor === "end"
              ? line.run.advance
              : 0;
        return [
          getBoundsFromEdges({
            xMin: slot.x - offset + ink.xMin - stroke,
            xMax: slot.x - offset + ink.xMax + stroke,
            yMin: slot.y + line.baseline - baseline + ink.yMin - stroke,
            yMax: slot.y + line.baseline - baseline + ink.yMax + stroke,
            round: true,
          }),
        ];
      }),
    ) ?? undefined
  );
}
function _withReferenceClearance(
  slots: readonly TextSlot[],
  input: Input,
  theme: ResolvedVideoTheme,
): readonly TextSlot[] {
  const envelopes = getRegistrationReferenceClearance(input, theme);
  return slots.map((slot) => {
    if (
      !/^landmarks\.\d+\.(number|label)$/.test(slot.slotId) ||
      !slot.availableBounds
    ) {
      return slot;
    }
    const ink = _paint(slot);
    if (!ink) {
      return slot;
    }
    const region = slot.availableBounds;
    const y = Math.max(
      region.y,
      getRegistrationReferenceBottom(ink, envelopes),
    );
    return {
      ...slot,
      availableBounds: { ...region, y, height: region.y + region.height - y },
    };
  });
}
type RegistrationClearance = Readonly<{
  slotId: string;
  above?: readonly string[];
  below?: readonly string[];
  left?: readonly string[];
  right?: readonly string[];
}>;
function _relations(input: Input): readonly RegistrationClearance[] {
  return [
    { slotId: "copy.context", below: ["copy.before", "copy.after"] },
    ...["copy.before", "copy.after"].map((slotId) => {
      return {
        slotId,
        above: ["copy.context"],
        below: ["frames.source", "frames.target"],
        left: slotId === "copy.after" ? ["copy.before"] : [],
        right: slotId === "copy.before" ? ["copy.after"] : [],
      };
    }),
    ...(["source", "target"] as const).flatMap((frame) => {
      return _gridRelations(input, frame);
    }),
    ...input.landmarks.flatMap((_, index) => {
      return _ledgerRelations(input, index);
    }),
  ];
}
function _gridRelations(
  input: Input,
  frame: "source" | "target",
): readonly RegistrationClearance[] {
  return [
    {
      slotId: `frames.${frame}`,
      left: frame === "target" ? ["frames.source"] : [],
      right: frame === "source" ? ["frames.target"] : [],
      above: ["copy.before", "copy.after"],
      below: [`frames.${frame}Unit`],
    },
    {
      slotId: `frames.${frame}Unit`,
      left: [`axes.${frame}.symbol`],
      right: frame === "source" ? ["frames.targetUnit"] : [],
      above: [`frames.${frame}`],
    },
    {
      slotId: `axes.${frame}.symbol`,
      right: [`frames.${frame}Unit`],
      below: [`axes.${frame}.minimum`],
    },
    {
      slotId: `axes.${frame}.minimum`,
      above: [`axes.${frame}.symbol`],
      below: [`axes.${frame}.maximum`],
    },
    {
      slotId: `axes.${frame}.maximum`,
      above: [`axes.${frame}.minimum`],
      below: input.landmarks.flatMap((_, index) => {
        return [`landmarks.${index}.number`, `landmarks.${index}.label`];
      }),
    },
  ];
}
function _ledgerRelations(
  input: Input,
  index: number,
): readonly RegistrationClearance[] {
  const prefix = `landmarks.${index}`;
  return [
    {
      slotId: `${prefix}.number`,
      above: ["axes.source.maximum", "axes.target.maximum"],
      right: [`${prefix}.label`],
      below: [`${prefix}.id`],
    },
    {
      slotId: `${prefix}.label`,
      above: ["axes.source.maximum", "axes.target.maximum"],
      left: [`${prefix}.number`],
      right:
        index < input.landmarks.length - 1
          ? [`landmarks.${index + 1}.number`]
          : [],
      below: [`${prefix}.id`],
    },
    {
      slotId: `${prefix}.id`,
      left: index ? [`landmarks.${index - 1}.id`] : [],
      right:
        index < input.landmarks.length - 1 ? [`landmarks.${index + 1}.id`] : [],
      above: [`${prefix}.number`, `${prefix}.label`],
      below: input.showCoordinatePairs ? [`${prefix}.sourcePair`] : [],
    },
    ...(input.showCoordinatePairs ? _pairRelations(input, index) : []),
  ];
}
function _pairRelations(
  input: Input,
  index: number,
): readonly RegistrationClearance[] {
  const prefix = `landmarks.${index}`;
  return (["sourcePair", "targetPair"] as const).map((field) => {
    return {
      slotId: `${prefix}.${field}`,
      left: index ? [`landmarks.${index - 1}.${field}`] : [],
      right:
        index < input.landmarks.length - 1
          ? [`landmarks.${index + 1}.${field}`]
          : [],
      above: [`${prefix}.${field === "sourcePair" ? "id" : "sourcePair"}`],
      below: field === "sourcePair" ? [`${prefix}.targetPair`] : [],
    };
  });
}
function _withClearance(
  slots: readonly TextSlot[],
  input: Input,
): readonly TextSlot[] {
  const bounds = new Map(
    slots.map((slot) => {
      return [slot.slotId, _paint(slot)];
    }),
  );
  const relations = _relations(input);
  return slots.map((slot) => {
    const relation = relations.find((entry) => {
      return entry.slotId === slot.slotId;
    });
    if (!relation || !bounds.get(slot.slotId) || !slot.availableBounds) {
      return slot;
    }
    const legacy = _legacyNeighbors(slots, relation);
    if (legacy.length) {
      return {
        ...slot,
        unsupportedGeometry: slot.unsupportedGeometry ?? "legacy-neighbor",
        unsupportedNeighbors: legacy,
      };
    }
    return {
      ...slot,
      availableBounds: _availableBounds(slot.availableBounds, relation, bounds),
    };
  });
}
function _legacyNeighbors(
  slots: readonly TextSlot[],
  relation: RegistrationClearance,
): readonly TextSlot[] {
  const neighborIds = new Set([
    ...(relation.above ?? []),
    ...(relation.below ?? []),
    ...(relation.left ?? []),
    ...(relation.right ?? []),
  ]);
  return slots.filter((entry) => {
    if (!neighborIds.has(entry.slotId)) {
      return false;
    }
    const style = getTextStyleFromTypeStyle({
      role: entry.role,
      sizePx: entry.fontSize,
      defaultLineHeight: 1.3,
    });
    return style.ok && style.value.profile === "classic";
  });
}
function _availableBounds(
  region: NonNullable<TextSlot["availableBounds"]>,
  relation: RegistrationClearance,
  bounds: ReadonlyMap<string, TextBounds | undefined>,
): NonNullable<TextSlot["availableBounds"]> {
  const edges = (
    ids: readonly string[] | undefined,
    edge: "xMin" | "xMax" | "yMin" | "yMax",
  ) => {
    return (ids ?? []).flatMap((id) => {
      if (!bounds.has(id)) {
        throw new Error(`Missing registration neighbor ${id}`);
      }
      const bound = bounds.get(id);
      return bound ? [bound[edge]] : [];
    });
  };
  const x = Math.max(region.x, ...edges(relation.left, "xMax"));
  const y = Math.max(region.y, ...edges(relation.above, "yMax"));
  return {
    x,
    y,
    width:
      Math.min(region.x + region.width, ...edges(relation.right, "xMin")) - x,
    height:
      Math.min(region.y + region.height, ...edges(relation.below, "yMin")) - y,
  };
}

/** Finds the same authored slot for the drawing consumer. */
export function getRegistrationTextSlot(
  slots: readonly TextSlot[],
  slotId: string,
): TextSlot {
  const slot = slots.find((entry) => {
    return entry.slotId === slotId;
  });
  if (!slot) {
    throw new Error(`Missing registration text slot ${slotId}`);
  }
  return slot;
}
/** Keeps LabelSlots tuple generation tied to the checked pure geometry. */
export function getRegistrationLabelTuples(
  slots: readonly TextSlot[],
): Array<[string, number, number, number, FitTextSize, number]> {
  return slots.map((slot) => {
    if (slot.policy === "single-line") {
      throw new Error(`Expected wrapped registration slot ${slot.slotId}`);
    }
    return [
      slot.text,
      slot.x,
      slot.y,
      slot.width,
      slot.fontSize as FitTextSize,
      slot.maxLines,
    ];
  });
}
