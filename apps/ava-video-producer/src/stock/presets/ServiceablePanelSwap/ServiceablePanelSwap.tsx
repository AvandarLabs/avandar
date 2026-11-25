import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getServiceablePanelSwapTextSlots } from "./getServiceablePanelSwapTextSlots/getServiceablePanelSwapTextSlots";
import { getServiceSceneFromFrame } from "./getServiceSceneFromFrame";
import { ServiceCaptions } from "./ServiceCaptions";
import { ServiceEnclosure } from "./ServiceEnclosure/ServiceEnclosure";
import { ServiceModule } from "./ServiceModule";
import { ServiceWorker } from "./ServiceWorker";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ServiceablePanelSwap.schema";
import type { ReactNode } from "react";
/** Inputs for ServiceablePanelSwap. */
type Props = GraphicProps & { input: Input };
/** A worker services one opening without moving any unaffected module. */
export function ServiceablePanelSwap({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getServiceablePanelSwapTextSlots({ input, theme });
  const scene = getServiceSceneFromFrame({ motion, frame, input });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <ServiceCaptions slots={slots} frame={frame} />
        <ServiceEnclosure input={input} scene={scene} />
        {input.modules.map((module, index) => {
          return (
            <ServiceModule
              key={module.id}
              module={module}
              slotId={`modules.${index}.label`}
              x={
                index === scene.targetIndex
                  ? scene.original.x
                  : 180 + index * 170
              }
              y={index === scene.targetIndex ? scene.original.y : 235}
              isRemoved={index === scene.targetIndex && frame >= 94}
              accent={accent}
            />
          );
        })}
        <ServiceModule
          module={input.replacement}
          slotId="replacement.label"
          x={scene.replacement.x}
          y={scene.replacement.y}
          isReplacement
          accent={accent}
        />
        <ServiceWorker hand={scene.hand} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
