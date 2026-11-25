import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { withSubscriptionTotalText } from "../FilterSubscriptionTextGeometry";
import { SubscriptionFrame } from "../SubscriptionFrame/SubscriptionFrame";
import { SubscriptionRecord } from "../SubscriptionRecord";
import type { Input } from "../FilterSubscriptionScope.schema";
import type { ReactNode } from "react";

type ParentProps = {
  view: Input["views"][number];
  index: number;
  input: Input;
  frame: number;
  accent: string;
};

type Props = {
  view: Readonly<ParentProps>["view"];
  viewIndex: number;
  input: Readonly<ParentProps>["input"];
  frame: Readonly<ParentProps>["frame"];
  accent: Readonly<ParentProps>["accent"];
  x: number;
  width: number;
  rows: Readonly<ParentProps>["input"]["records"];
  sum: number;
};

/** Samples the subscription totals labels for the current authored frame. */
function _getSubscriptionTotalsLabels(
  options: Readonly<Props>,
): NonNullable<Parameters<typeof LabelSlots>[0]["labels"]> {
  return [
    [
      `${options.sum} ${options.input.metric.valueUnit}`,
      options.x + 12,
      506,
      options.width - 24,
      12,
      3,
    ],
    [
      `${options.rows.length} ${options.input.metric.countUnit}`,
      options.x + 12,
      560,
      options.width - 24,
      12,
      3,
    ],
  ];
}

/** Renders the subscription records in authored paint order. */
export function SubscriptionRecords(options: Readonly<Props>): ReactNode {
  const labels = _getSubscriptionTotalsLabels(options);
  const totalValueSlot = withSubscriptionTotalText(
    useStockWrappedTextSlot(`views.${options.viewIndex}.totalValue`),
    labels[0][0],
  );
  const totalCountSlot = withSubscriptionTotalText(
    useStockWrappedTextSlot(`views.${options.viewIndex}.totalCount`),
    labels[1][0],
  );
  return (
    <>
      <SubscriptionFrame
        view={options.view}
        viewIndex={options.viewIndex}
        x={options.x}
        width={options.width}
        accent={options.accent}
      />
      {options.input.records.map((record, rowIndex) => {
        return (
          <SubscriptionRecord
            key={record.id}
            record={record}
            rowIndex={rowIndex}
            viewIndex={options.viewIndex}
            x={options.x}
            width={options.width}
            view={options.view}
            input={options.input}
            frame={options.frame}
            accent={options.accent}
          />
        );
      })}
      <LabelSlots
        slotContexts={[totalValueSlot, totalCountSlot]}
        labels={labels}
      />
    </>
  );
}
