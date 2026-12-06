import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatchMember } from "./BatchMember/BatchMember";
import type { Input } from "./BatchRelease.schema";
import type { ReactNode } from "react";

/** Data for Props. */
type PropsLayout = { x: number; y: number; start: number; completeAt: number };

type Props = {
  batchIndex: number;
  batch: Input["batches"][number];
  input: Input;
  frame: number;
  accent: string;
  layout: PropsLayout;
};

/** An envelope retains its exact supplied label and member order. */
export function BatchMembers(props: Readonly<Props>): ReactNode {
  const { batchIndex, batch, input, frame, accent, layout } = props;
  const { x, y, start, completeAt } = layout;
  const titleFit = useBatchTitleFit(batchIndex, x, y);
  return (
    <g>
      <FitText
        fit={titleFit}
        text={batch.label}
        x={x + 15}
        y={y + 22}
        width={330}
        fontSize={14}
        maxLines={2}
        normalizeWhitespace
        breakLongWords
        color={accent}
      />
      {batch.items.map((item, itemIndex) => {
        return (
          <BatchMember
            key={item.id}
            item={item}
            batchId={batch.id}
            batchIndex={batchIndex}
            index={itemIndex}
            numItems={batch.items.length}
            frame={frame}
            start={start}
            completeAt={completeAt}
            envelopeX={x}
            y={y}
            showLabel={input.showItemLabels}
            accent={accent}
          />
        );
      })}
    </g>
  );
}

function useBatchTitleFit(batchIndex: number, x: number, y: number) {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return {
    slotId: `batches.${batchIndex}.label`,
    fieldPath: ["batches", batchIndex, "label"],
    container: {
      left: x,
      top: y,
      width: 360,
      height: 130,
      radius: scales.corner(tokens.corner.card),
      stroke: 0,
    },
  };
}
