import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MAP } from "../clusterPlaces.constants";
import { CasePin } from "./CasePin";
import { InvestigationBracket } from "./InvestigationBracket";
import { PinTie } from "./PinTie";
import type { Input } from "../ClusterEpicurveLink.schema";
import type { ClusterScene } from "../clusterScene/makeClusterSceneFromInput";
import type { ReactNode } from "react";

type Props = {
  cases: Input["cases"];
  scene: ClusterScene;
  /** How far each case was found. */
  getLight: (id: string) => number;
  frame: number;
  accent: string;
};

/** Every case on a schematic map, with a bracket around the investigated. */
export function CaseMap({
  cases,
  scene: { pins, bracket },
  getLight,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { x, y, width, height } = MAP;
  return (
    <g data-case-map>
      <StockRect
        {...{ x, y, width, height }}
        rx={scales.corner(corner.cell)}
        fill={color.surface}
      />
      <InvestigationBracket {...{ frame, accent }} edges={bracket} />
      {cases.map(({ id }, index) => {
        return pins[index].isTied ? (
          <PinTie key={id} id={id} place={pins[index]} accent={accent} />
        ) : undefined;
      })}
      {cases.map(({ id }, index) => {
        return (
          <CasePin
            key={id}
            {...{ id, index, accent }}
            {...pins[index].pin}
            light={getLight(id)}
          />
        );
      })}
    </g>
  );
}
