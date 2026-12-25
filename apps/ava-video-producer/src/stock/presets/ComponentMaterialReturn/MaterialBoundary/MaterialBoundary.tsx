import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { OpenZones } from "./OpenZones";
import { OutputShell } from "./OutputShell";
import { RepairCradle } from "./RepairCradle";
import { ReturnedShell } from "./ReturnedShell";
import type { Input } from "../ComponentMaterialReturn.schema";
import type { MaterialBoard } from "../getMaterialBoardFromInput";
import type { MaterialMove } from "../getMaterialMovesFromInput";
import type { MaterialScene } from "../getMaterialSceneFromFrame";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  board: MaterialBoard;
  input: Input;
  frame: number;
  moves: readonly MaterialMove[];
  scene: MaterialScene;
  /** Whether the cradle shows its route by itself, without a name below. */
  hasMark: boolean;
};

/** The bench with every zone on it, and what closes, opens or appears. */
export function MaterialBoundary({
  accent,
  input,
  moves,
  scene,
  hasMark,
  ...stage
}: Readonly<Props>): ReactNode {
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const device = {
    ...stage,
    stroke,
    strokeWidth: useCappedStroke("emphasis"),
    isAppliance: input.assemblyShape === "appliance",
  };
  const line = { stroke, strokeWidth: useCappedStroke("default") };
  const firstRepair = moves.find(({ rest }) => {
    return rest;
  });
  const assembled = scene.parts.filter((_, index) => {
    return moves[index].destination === "assembled";
  });
  return (
    <g>
      <OpenZones {...line} board={stage.board} />
      <ReturnedShell {...device} />
      {firstRepair?.rest ? (
        <RepairCradle
          {...{ ...stage, ...line, hasMark }}
          cue={firstRepair.grip}
          last={firstRepair.rest.from}
        />
      ) : undefined}
      {assembled.length > 0 ? (
        <OutputShell {...device} parts={assembled} />
      ) : undefined}
    </g>
  );
}
