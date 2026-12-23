import { TraversalText } from "./TraversalText";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { NodeLabelPlacement } from "./getLabelPlacementsFromNodes";
import type { ReactNode } from "react";

const CLASSIC_REFERENCES = {
  label: { fontId: "arial", fontSize: 18, width: 150 },
  detail: { fontId: "arial", fontSize: 12, width: 170 },
} as const;

function getLabelFit({
  index,
  field,
}: Readonly<{
  index: number;
  field: keyof typeof CLASSIC_REFERENCES;
}>): TextFitHint {
  const classicReference = CLASSIC_REFERENCES[field];
  return {
    slotId: `nodes.${index}.${field}`,
    fieldPath: ["nodes", index, field],
    width: classicReference.width,
    classicReference,
  };
}

type LabelProps = Readonly<{
  frame: number;
  index: number;
  placement: NodeLabelPlacement;
  label: string;
  detail?: string;
}>;

/** One node's label and optional detail, each in its own bounded slot. */
export function TraversalNodeLabels({
  frame,
  index,
  placement,
  label,
  detail,
}: LabelProps): ReactNode {
  const { x, labelY, detailY, anchor } = placement;
  return (
    <>
      <TraversalText
        {...{ frame, index, x, anchor }}
        y={labelY}
        role="label"
        fit={getLabelFit({ index, field: "label" })}
      >
        {label}
      </TraversalText>
      {detail ? (
        <TraversalText
          {...{ frame, index, x, anchor }}
          y={detailY}
          role="detail"
          fit={getLabelFit({ index, field: "detail" })}
        >
          {detail}
        </TraversalText>
      ) : null}
    </>
  );
}
