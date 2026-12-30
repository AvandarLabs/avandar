import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getServiceSceneFromFrame } from "./getServiceSceneFromFrame";
import { ServiceCaptions } from "./ServiceCaptions";
import { ServiceEnclosure } from "./ServiceEnclosure/ServiceEnclosure";
import { ServiceModules } from "./ServiceModules";
import { ServiceWorker } from "./ServiceWorker";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ServiceablePanelSwap.schema";
import type { ReactNode } from "react";

/** Inputs for ServiceablePanelSwap. */
type Props = GraphicProps & { input: Input };

/** A worker takes one part out of a case and puts another in its slot. */
export function ServiceablePanelSwap({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scene = getServiceSceneFromFrame({ motion, frame, input });
  const { modules, replacement } = input;
  return (
    <g>
      <ServiceCaptions input={input} frame={frame} />
      <g data-service-scene="true">
        <ServiceEnclosure input={input} scene={scene} accent={accent} />
        <ServiceModules {...{ modules, replacement, frame, scene, accent }} />
        <ServiceWorker pose={scene.worker} />
      </g>
    </g>
  );
}
