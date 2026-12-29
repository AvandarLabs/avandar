import { BatchMember } from "./BatchMember/BatchMember";
import { BatchTitle } from "./BatchTitle";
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
  return (
    <g>
      <BatchTitle
        title={batch.label}
        {...{ batchIndex, x, y, completeAt, frame, accent }}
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
