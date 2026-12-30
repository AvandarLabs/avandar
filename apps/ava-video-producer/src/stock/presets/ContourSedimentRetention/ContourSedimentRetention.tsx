import { ContourLabels } from "./ContourLabels";
import { ContourTreatment } from "./ContourTreatment/ContourTreatment";
import { ExitArrow } from "./ExitArrow";
import { ExportTray } from "./ExportTray";
import { LandSteward } from "./LandSteward";
import { SedimentLoad } from "./SedimentLoad/SedimentLoad";
import { SedimentQuantities } from "./SedimentQuantities/SedimentQuantities";
import { SlopeGround } from "./SlopeGround";
import { useSedimentScene } from "./useSedimentScene";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ContourSedimentRetention.schema";
import type { ReactNode } from "react";
/** Explicit content joins the shared stock frame contract. */
export type Props = GraphicProps & { input: Input };
/**
 * A steward sets a treatment into a slope, then one load of sediment meets
 * it: part stays behind it and part passes over it and leaves at the exit.
 * Each amount shows once the picture has shown what it counts.
 */
export function ContourSedimentRetention({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { scene, lane } = useSedimentScene({ input, frame });
  return (
    <g>
      <SlopeGround />
      {input.showExportTray ? <ExportTray /> : undefined}
      <ContourTreatment
        kind={input.intervention.kind}
        position={scene.treatment}
        accent={accent}
      />
      <LandSteward pose={scene.steward} accent={accent} />
      <SedimentLoad load={scene.load} lane={lane} input={input} />
      {scene.isFrontAtExit ? <ExitArrow /> : undefined}
      <ContourLabels input={input} isInstalled={scene.isTreatmentSeated} />
      <SedimentQuantities input={input} scene={scene} />
    </g>
  );
}
