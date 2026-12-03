import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getGroupedValuePickerTextSlots } from "./getGroupedValuePickerTextSlots/getGroupedValuePickerTextSlots";
import { GroupedValuePickerLabels } from "./GroupedValuePickerLabels/GroupedValuePickerLabels";
import { PickerCalculation } from "./PickerCalculation/PickerCalculation";
import { PickerDerivedResult } from "./PickerDerivedResult/PickerDerivedResult";
import { PickerObservation } from "./PickerObservation";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./GroupedValuePicker.schema";
import type { ReactNode } from "react";

/** Frame-driven authored study props. */
export type Props = GraphicProps & {
  input: Input;
};

/**
 * A selected aggregation rule produces one nullable field from retained rows.
 */
export function GroupedValuePicker({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getGroupedValuePickerTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <GroupedValuePickerLabels input={input} />
        {input.observations.map((observation, index) => {
          return (
            <PickerObservation
              key={observation.id}
              input={input}
              index={index}
              frame={frame}
              accent={accent}
            />
          );
        })}
        <PickerDerivedResult input={input} frame={frame} accent={accent} />
        {input.showCalculation ? (
          <PickerCalculation input={input} frame={frame} accent={accent} />
        ) : null}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
