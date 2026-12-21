import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { RefreshLiteral } from "../RefreshLiteral";
import { MovingSourceLabel } from "./MovingSourceLabel";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";

type ParentProps = {
  input: Input;
  record: Input["records"][number];
  index: number;
  frame: number;
  accent: string;
};

type Props = {
  record: Readonly<ParentProps>["record"];
  frame: Readonly<ParentProps>["frame"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  source: Readonly<ParentProps>["input"]["sourceRows"][number] | undefined;
  index: number;
  sourceIndex: number;
  container: TextFitContainer;
  y: number;
  refresh: number;
  isChanged: boolean;
};

/** Renders the refreshed source label in authored paint order. */
export function RefreshedSourceLabel(options: Readonly<Props>): ReactNode {
  return (
    <>
      <RefreshLiteral
        value={options.record.id}
        x={65}
        y={options.y + 28}
        fit={{
          slotId: `records.${options.index}.id`,
          fieldPath: ["records", options.index, "id"],
          container: options.container,
        }}
      />
      <g
        opacity={options.source && options.isChanged ? 1 - options.refresh : 1}
      >
        <LabelSlots
          fits={[
            {
              slotId: `records.${options.index}.label`,
              fieldPath: ["records", options.index, "label"],
              container: options.container,
            },
          ]}
          labels={[[options.record.label, 220, options.y + 22, 350, 12, 1]]}
        />
      </g>
      {options.source && options.isChanged && options.frame >= 51 ? (
        <MovingSourceLabel {...options} source={options.source} />
      ) : null}
    </>
  );
}
