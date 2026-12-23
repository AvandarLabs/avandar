import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneText } from "../SceneText";
import type { Input } from "../SchoolCostSatchel.schema";
import type { useSchoolCostSatchelPresentation } from "../useSchoolCostSatchelPresentation";
import type { ReactNode } from "react";

type Presentation = ReturnType<typeof useSchoolCostSatchelPresentation>;

type Props = {
  expense: Input["expenses"][number];
  targetX: number;
  originalIndex: number;
  layout: Presentation["layout"];
  total: number;
  accent: string;
};

/** Paints one cost's proportional share and its exact numeric caption. */
export function ExpenseShare(props: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <g opacity={tokens.alpha.dimmed}>
        <rect
          x={props.targetX - 44}
          y={props.layout.shareBarY}
          width={88}
          height={6}
          fill={tokens.color.line}
        />
        <rect
          data-share-id={props.expense.id}
          x={props.targetX - 44}
          y={props.layout.shareBarY}
          width={(88 * props.expense.amount) / props.total}
          height={6}
          fill={props.accent}
        />
      </g>
      <SceneText
        fit={{
          slotId: `expenses.${props.originalIndex}.share`,
          fieldPath: ["expenses", props.originalIndex, "amount"],
        }}
        text={`${props.expense.amount} / ${props.total}`}
        anchor="middle"
        slot={[props.targetX, props.layout.shareTextY, 96, 12, 1]}
      />
    </g>
  );
}
