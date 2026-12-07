import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import {
  getWrappedSlotFromHint,
  withEnclosingBounds,
} from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EvolutionAddedValue } from "./EvolutionAddedValue";
import { EvolutionRowBackdrop } from "./EvolutionRowBackdrop";
import { EVOLUTION_TABLE } from "./EvolutionTableGeometry.constants";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../textFit/textFit.types";
import type { Input } from "./SchemaColumnEvolution.schema";
import type { ComponentProps, ReactNode } from "react";

type RecordPath =
  | readonly ["earlierRecords", number]
  | readonly ["laterRecord"];
type LabelSlotsProps = ComponentProps<typeof LabelSlots>;
type Label = LabelSlotsProps["labels"][number];

type Props = {
  record: Input["earlierRecords"][number] & { addedValue?: string | null };
  recordPath: RecordPath;
  x: number;
  y: number;
  accent: string;
  expansion: number;
  missingLabel: string;
  missingOpacity: number;
};

type RowLabelOptions = Pick<Props, "record" | "recordPath"> & {
  container: TextFitContainer;
  notchRight: number;
  role: ResolvedTypeStyle;
};

function _createNotchFit({
  label,
  fit,
  container,
  notchRight,
  role,
}: Readonly<
  Omit<RowLabelOptions, "record" | "recordPath"> & {
    label: Label;
    fit: TextFitHint;
  }
>): TextFitHint {
  const [text, x, y, width, fontSize, maxLines] = label;
  const slot = getWrappedSlotFromHint({
    item: "schema-column-evolution",
    tokenPath: "text.graphic.data",
    role,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: {
      ...fit,
      bounds: {
        x: notchRight,
        y: container.top,
        width: container.left + container.width - notchRight,
        height: container.height,
      },
    },
  });
  const bounds = withEnclosingBounds({ slot, container }).availableBounds;
  return {
    ...fit,
    bounds: bounds && { ...bounds, width: Math.max(0.01, bounds.width) },
  };
}

function _createRowLabelProps({
  record,
  recordPath,
  container,
  notchRight,
  role,
}: Readonly<RowLabelOptions>): LabelSlotsProps {
  const { left: x, top: y, stroke } = container;
  const labels: LabelSlotsProps["labels"] = [
    [record.label, x + 14, y + 16, 294, 12, 2],
    [record.id, x + 14, y + 52, 280, 12, 1],
    [record.recordedValue, x + 310, y + 15, 195, 12, 3],
  ];
  const fits = (["label", "id", "recordedValue"] as const).map(
    (field, index) => {
      const fieldPath = [...recordPath, field];
      const fit = { slotId: fieldPath.join("."), fieldPath };
      return field !== "recordedValue" && notchRight > x + stroke
        ? _createNotchFit({
            label: labels[index],
            fit,
            container,
            notchRight,
            role,
          })
        : { ...fit, container };
    },
  );
  return { labels, fits };
}

type RowFitOptions = Pick<Props, "record" | "recordPath" | "x" | "y"> & {
  isLater: boolean;
  isMissing: boolean;
};

function useEvolutionRowFit(options: Readonly<RowFitOptions>) {
  const { record, recordPath, x, y, isLater, isMissing } = options;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const {
    originalWidth,
    addedWidth,
    rowHeight,
    boxHalfStroke,
    laterNotchOffset,
  } = EVOLUTION_TABLE;
  // Text uses settled row widths even while the row is expanding.
  const container = {
    left: x,
    top: y,
    width: originalWidth,
    height: rowHeight,
    radius: scales.corner(tokens.corner.chip),
    stroke: boxHalfStroke,
  };
  const notchRight = isLater
    ? x + laterNotchOffset + scales.stroke(tokens.stroke.emphasis) / 2
    : x;
  const labels = _createRowLabelProps({
    record,
    recordPath,
    container,
    notchRight,
    role: tokens.text.graphic.data,
  });
  const addedFieldPath = [...recordPath, "addedValue"];
  const addedFit = {
    slotId: addedFieldPath.join("."),
    fieldPath: isMissing ? ["fields", "missingLabel"] : addedFieldPath,
    container: { ...container, width: originalWidth + addedWidth },
  };
  return { labels, addedFit };
}

/** Retained identity, original value and explicit absent collection value. */
export function EvolutionRow(props: Readonly<Props>): ReactNode {
  const {
    record,
    recordPath,
    x,
    y,
    accent,
    expansion,
    missingLabel,
    missingOpacity,
  } = props;
  const isLater = recordPath[0] === "laterRecord";
  const isMissing = !isLater || record.addedValue === null;
  const { labels, addedFit } = useEvolutionRowFit({
    record,
    recordPath,
    x,
    y,
    isLater,
    isMissing,
  });
  return (
    <g
      data-earlier-record={isLater ? undefined : record.id}
      data-later-record={isLater ? record.id : undefined}
    >
      <EvolutionRowBackdrop
        id={record.id}
        {...{ x, y, accent, expansion, isLater }}
      />
      <LabelSlots {...labels} />
      <EvolutionAddedValue
        id={record.id}
        fit={addedFit}
        value={isMissing ? missingLabel : (record.addedValue ?? missingLabel)}
        {...{ x, y, isMissing }}
        opacity={missingOpacity}
      />
    </g>
  );
}
