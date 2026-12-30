import { isDefined, prop } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getWorkNames } from "./getWorkNames";
import { WorkGroupingLabel } from "./WorkGroupingLabel";
import { WorkItemName } from "./WorkItemName";
import { getNameOpacityFromSchedule } from "./workScheduleHelpers";
import type { getWorkPartitionFromInput } from "./getWorkPartitionFromInput";
import type { Input } from "./WorkDecomposition.schema";
import type { WorkSchedule } from "./workScheduleHelpers";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  pieces: ReturnType<typeof getWorkPartitionFromInput>;
  /** The color of each piece, in item order. */
  colors: readonly string[];
  schedule: WorkSchedule;
};

/** Every name once the gutters are open, and what the pieces are together. */
export function WorkNames({
  frame,
  input,
  accent,
  pieces,
  colors,
  schedule,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  if (frame <= schedule.names.start) {
    return undefined;
  }
  const names = getWorkNames({ pieces, role });
  const getOpacity = (index: number) => {
    return getNameOpacityFromSchedule({ frame, index, schedule, motion });
  };
  return (
    <>
      <g opacity={getOpacity(0)}>
        <WorkGroupingLabel
          text={input.groupingLabel}
          accent={accent}
          hasList={names.map(prop("letter")).some(isDefined)}
        />
      </g>
      {pieces.map((piece, index) => {
        return (
          <WorkItemName
            key={piece.id}
            {...{ piece, index }}
            name={names[index]}
            color={colors[index]}
            showValue={input.showEffortValues}
            opacity={getOpacity(index)}
          />
        );
      })}
    </>
  );
}
