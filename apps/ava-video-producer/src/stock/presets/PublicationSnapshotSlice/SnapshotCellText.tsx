import { getIntersectedStockBounds } from "../../primitives/getIntersectedStockBounds";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import {
  getWrappedSlotFromHint,
  withContainer,
} from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { usePublishedSnapshotBox } from "./usePublishedSnapshotBox";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../textFit/textFit.types";
import type { getSnapshotCellFromFrame } from "./getSnapshotCellFromFrame";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  scene: ReturnType<typeof getSnapshotCellFromFrame>;
  frame: number;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  cellBox: TextFitContainer;
  snapshot: boolean;
};

type CellLabel = ComponentProps<typeof LabelSlots>["labels"][number];
type DataRole = ReturnType<
  typeof GraphicThemeHooks.useGraphicTokens
>["text"]["graphic"]["data"];
type CellFitOptions = Pick<Props, "slotId" | "fieldPath" | "cellBox"> & {
  label: CellLabel;
  role: DataRole;
  publishedBox?: TextFitContainer;
};

function _createCellLabelFit({
  slotId,
  fieldPath,
  cellBox,
  label,
  role,
  publishedBox,
}: Readonly<CellFitOptions>): TextFitHint {
  const hint = { slotId, fieldPath };
  if (!publishedBox) {
    return { ...hint, container: cellBox };
  }
  const [text, x, y, width, fontSize, maxLines] = label;
  const slot = getWrappedSlotFromHint({
    item: "publication-snapshot-slice",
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
    hint: { ...hint, container: cellBox },
  });
  const publishedSlot = withContainer({ slot, container: publishedBox });
  return {
    ...hint,
    bounds: getIntersectedStockBounds(
      slot.availableBounds ?? STOCK_TEXT_CANVAS,
      publishedSlot.availableBounds ?? STOCK_TEXT_CANVAS,
    ),
  };
}

function _createCellLabelProps({
  scene,
  ...options
}: Readonly<
  Omit<CellFitOptions, "label"> & { scene: Props["scene"] }
>): ComponentProps<typeof LabelSlots> {
  const label: CellLabel = [
    scene.value,
    scene.x + 8,
    scene.y + 23,
    scene.width - 16,
    12,
    4,
  ];
  return {
    labels: [label],
    fits: [_createCellLabelFit({ ...options, label })],
  };
}

/** Live edits receive their own visible write cue; snapshots keep old text. */
export function SnapshotCellText({
  scene,
  frame,
  snapshot,
  ...identityAndBox
}: Readonly<Props>): ReactNode {
  const publishedBox = usePublishedSnapshotBox();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const labelProps = _createCellLabelProps({
    scene,
    ...identityAndBox,
    role: tokens.text.graphic.data,
    publishedBox: snapshot ? publishedBox : undefined,
  });
  return (
    <g>
      <g
        opacity={
          scene.isEditTarget
            ? scene.isEdited
              ? motion.reveal(frame, 117)
              : 1 - motion.ramp(frame, 96, motion.scale(14))
            : 1
        }
      >
        <LabelSlots {...labelProps} />
      </g>
      {scene.isEdited ? (
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${scene.x + 5} ${scene.y + 66} h${(scene.width - 10) * motion.ramp(frame, 117, motion.scale(22))}`,
          }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.highlight}
          strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        />
      ) : undefined}
    </g>
  );
}
