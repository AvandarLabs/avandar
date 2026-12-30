import { AccountTable } from "./AccountTable/AccountTable";
import { AreaRuler } from "./AreaRuler/AreaRuler";
import { ContextLine } from "./ContextLine";
import { getCapacityFromFloorTiles } from "./getCapacityFromFloorTiles";
import { PlanWords } from "./PlanWords/PlanWords";
import { ShelterFloor } from "./ShelterFloor/ShelterFloor";
import { useShelterLayout } from "./shelterLayout/useShelterLayout";
import { useShelterPaints } from "./useShelterPaints";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

/** Explicit authored scene props. */
export type Props = GraphicProps & { input: Input };

/**
 * From a floor to its places. The plan stays as it is. The share of each
 * sleeping tile goes to one ruler, which is as long as the usable part of the
 * gross area. The ruler is divided by the area for each place, and a table
 * tells each step with its figure: the places, the registered people, and who
 * is left without a place or which places are left.
 */
export function ShelterUsableAreaCapacity({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { gross, usable, equivalents, shortfall, spare } =
    getCapacityFromFloorTiles(input);
  const layout = useShelterLayout(input);
  const paints = useShelterPaints({ accent, frame });
  return (
    <g
      data-gross={gross}
      data-usable={usable}
      data-equivalents={equivalents}
      data-shortfall={shortfall}
      data-spare={spare}
    >
      <ContextLine text={input.copy.context} fontSize={layout.context} />
      <ShelterFloor {...{ input, frame, paints }} fontSize={layout.number} />
      <PlanWords {...{ input, frame, layout }} />
      <AreaRuler {...{ input, frame, layout, paints }} />
      <AccountTable {...{ input, frame, layout, paints }} />
    </g>
  );
}
