import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMaterialBalanceFromInput } from "./getMaterialBalanceFromInput";
import {
  getMaterialBoardFromInput,
  getMaterialPlaces,
} from "./getMaterialBoardFromInput";
import { getMaterialMovesFromInput } from "./getMaterialMovesFromInput";
import { getMaterialSceneFromFrame } from "./getMaterialSceneFromFrame";
import { MaterialBoundary } from "./MaterialBoundary/MaterialBoundary";
import { MaterialCaptions } from "./MaterialCaptions";
import { MaterialLegend } from "./MaterialLegend";
import { MaterialMassEquation } from "./MaterialMassEquation";
import { MaterialNotes } from "./MaterialNotes";
import { MaterialOperator } from "./MaterialOperator";
import { MaterialParts } from "./MaterialParts/MaterialParts";
import { MaterialQuantities } from "./MaterialQuantities";
import { useMaterialType } from "./useMaterialType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { ReactNode } from "react";

/** Explicit content joins the shared stock frame contract. */
export type Props = GraphicProps & { input: Input };

/**
 * An operator takes a returned device apart, one part after another. Every
 * part keeps its number and its mass on the way to its zone, and the masses of
 * all zones add up once the new device is closed.
 */
export function ComponentMaterialReturn({
  accent,
  frame,
  id,
  input,
}: Readonly<Props>): ReactNode {
  const { travel } = GraphicThemeHooks.useGraphicMotion();
  const board = getMaterialBoardFromInput(input);
  const moves = getMaterialMovesFromInput(input);
  const type = useMaterialType({ board, input });
  const scene = getMaterialSceneFromFrame({
    frame,
    board,
    moves,
    places: getMaterialPlaces({ board, input }),
    easing: travel.easing,
  });
  return (
    <g
      data-assembled="quantity"
      data-quantity={getMaterialBalanceFromInput(input).assembled}
    >
      <MaterialNotes {...{ input, type }} />
      <MaterialBoundary
        {...{ accent, board, input, frame, moves, scene }}
        hasMark={type.cradleNameWidth === undefined}
      />
      <MaterialParts {...{ board, input, scene, type }} />
      <MaterialOperator {...{ id, scene, accent }} />
      <MaterialCaptions {...{ board, input, type }} />
      <MaterialQuantities {...{ board, input, frame, type }} />
      <MaterialLegend {...{ input, type }} />
      {input.showMassEquation ? (
        <MaterialMassEquation {...{ input, frame, type }} />
      ) : undefined}
    </g>
  );
}
