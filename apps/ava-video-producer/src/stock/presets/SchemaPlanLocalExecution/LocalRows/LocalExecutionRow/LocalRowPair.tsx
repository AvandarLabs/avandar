import { ExecutionLiteral } from "../../ExecutionLiteral";
import type { getLocalExecutionRowLayout } from "./getLocalExecutionRowLayout";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof getLocalExecutionRowLayout>,
  "row" | "index"
>;

/** Paints the exact category and measure inside the retained row. */
export function LocalRowPair(props: Readonly<Props>): ReactNode {
  const { index } = props;
  const container = {
    left: 50,
    top: 342 + index * 32,
    width: 500,
    height: 30,
    radius: 0,
    stroke: 0.5,
  };
  return (
    <g>
      <ExecutionLiteral
        fit={{
          slotId: `rows.${index}.category`,
          fieldPath: ["rows", index, "category"],
          container,
        }}
        value={props.row.category}
        x={60}
        y={363 + props.index * 32}
      />
      <g data-raw-value={props.row.value}>
        <ExecutionLiteral
          fit={{
            slotId: `rows.${index}.value`,
            fieldPath: ["rows", index, "value"],
            container,
          }}
          value={String(props.row.value)}
          x={310}
          y={363 + props.index * 32}
        />
      </g>
    </g>
  );
}
