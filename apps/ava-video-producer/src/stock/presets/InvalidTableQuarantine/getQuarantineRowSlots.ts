import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import {
  QuarantineGeometry as geometry,
  getQuarantineVerdictBounds,
} from "./QuarantineGeometry";
import type {
  SingleLineTextSlot,
  TextSlot,
  StockTextRectangle,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./InvalidTableQuarantine.schema";

type Context = StockTextSlotContext<Input>;
type Source = Readonly<{
  text: string;
  index: number;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  incoming?: boolean;
}>;
function _getRow(
  context: Context,
  source: Source,
  labels: readonly TextSlot[],
): SingleLineTextSlot {
  const { theme } = context;
  const row = geometry.row(source.index);
  const region = {
    x: row.x + 0.5,
    y: row.y + 0.5,
    width: row.width - 1,
    height: row.height - 1,
  };
  const slot = getLiteralDataTextSlot({
    theme,
    item: "invalid-table-quarantine",
    slotId: source.slotId,
    fieldPath: source.fieldPath,
    text: source.text,
    x: row.textX,
    y: row.textY,
    width: row.width - 20,
    availableBounds: region,
  });
  return {
    ...slot,
    availableBounds: source.incoming
      ? _getIncomingRegion(context, slot, labels, region)
      : region,
    ..._getRoughRelation(context, source, slot),
  };
}
function _getRoughRelation(
  context: Context,
  source: Source,
  slot: SingleLineTextSlot,
): Partial<SingleLineTextSlot> {
  const { theme } = context;
  const kind = theme.semantic.sketch.box.roughness ? "box" : "shape";
  const rough =
    source.text.length > 0 &&
    (theme.semantic.sketch.box.roughness ||
      (source.incoming && theme.semantic.sketch.shape.roughness));
  return {
    unsupportedGeometry: rough
      ? kind === "box"
        ? "rough-box"
        : "rough-shape"
      : undefined,
    unsupportedGeometryField: `sketch.${kind}`,
    unsupportedNeighbors: rough
      ? [
          {
            item: slot.item,
            slotId:
              kind === "box" ? `${source.slotId}.rowBox` : "table.readRoute",
            fieldPath: source.fieldPath,
            tokenPath: `sketch.${kind}`,
          },
        ]
      : undefined,
  };
}
function _getIncomingRegion(
  { input, theme }: Context,
  slot: SingleLineTextSlot,
  labels: readonly TextSlot[],
  row: StockTextRectangle,
): StockTextRectangle {
  const paint = getStockTextPaint(slot);
  const progress = getChartMotionProgressBounds(theme, "travel");
  const maximumDelta =
    (geometry.incomingX - geometry.tableX) * (1 - progress.minimum);
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const stroke = scales.stroke(theme.semantic.stroke.default) / 2;
  const labelRights = labels
    .filter((candidate) => {
      return ["labels.blocked", "labels.reload"].includes(candidate.slotId);
    })
    .flatMap((label) => {
      const neighbor = getStockTextPaint(label);
      return paint &&
        neighbor &&
        paint.yMax >= neighbor.yMin &&
        paint.yMin <= neighbor.yMax
        ? [neighbor.xMin - maximumDelta]
        : [];
    });
  const verdict = getQuarantineVerdictBounds(
    input,
    scales.stroke(theme.semantic.stroke.emphasis),
  );
  const verdictRights =
    verdict &&
    paint &&
    paint.yMax >= verdict.top &&
    paint.yMin <= verdict.bottom
      ? [verdict.left - maximumDelta]
      : [];
  const right = Math.min(
    row.x + row.width,
    geometry.route.right - stroke - maximumDelta,
    ...labelRights,
    ...verdictRights,
  );
  return { ...row, width: right - row.x };
}

function _getReloadSources(input: Input, incoming: boolean): Source[] {
  return input.reload.performed
    ? input.reload.rows.map((text, index) => {
        return {
          text,
          index,
          slotId: `reload.rows.${index}.${incoming ? "incoming" : "committed"}`,
          fieldPath: ["reload", "rows", index],
          incoming,
        };
      })
    : [];
}

/** Literal rows include original, attempted, incoming and committed sources. */
export function getQuarantineRowSlots(
  context: Context,
  labels: readonly TextSlot[],
): readonly SingleLineTextSlot[] {
  const { input } = context;
  const sources: Source[] = [
    ...input.originalRows.map((text, index) => {
      return {
        text,
        index,
        slotId: `originalRows.${index}`,
        fieldPath: ["originalRows", index],
      };
    }),
    ...(input.showAttempt
      ? [
          {
            text: input.attempt.replacement,
            index: input.attempt.rowIndex,
            slotId: "attempt.replacement",
            fieldPath: ["attempt", "replacement"],
          },
        ]
      : []),
    ..._getReloadSources(input, false),
    ..._getReloadSources(input, true),
  ];
  return sources.map((source) => {
    return _getRow(context, source, labels);
  });
}
