import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SERVICE_PART } from "../getServiceLayoutFromInput";
import { ServiceCase } from "./ServiceCase";
import { ServiceGuide } from "./ServiceGuide";
import { ServiceModuleLatch } from "./ServiceModuleLatch";
import { ServiceShelf } from "./ServiceShelf";
import type { ServiceScene } from "../getServiceSceneFromFrame";
import type { Input } from "../ServiceablePanelSwap.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  scene: ServiceScene;
  accent: string;
};

/** The socket at the top of the slot, around the handle of a seated part. */
const SOCKET = { reach: 14, top: 216, bottom: 230 };

/** The case, the empty socket, the latch and the shelf for the old part. */
export function ServiceEnclosure({
  input: { enclosure, showConnectorGuide },
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const socketColor = useQuietLineColor({ accent, on: "ground" });
  const { layout, latchSlide, original, replacement } = scene;
  const socketLeft = layout.slotX + SERVICE_PART.width / 2 - SOCKET.reach;
  return (
    <g>
      <ServiceCase {...{ enclosure, layout }} />
      <g data-connector="true">
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${socketLeft} ${SOCKET.bottom} V${SOCKET.top} h${2 * SOCKET.reach} V${SOCKET.bottom}`,
          }}
          profile={sketch.shape}
          stroke={socketColor}
          strokeWidth={strokeWidth}
        />
      </g>
      <ServiceModuleLatch {...{ layout, latchSlide }} />
      {showConnectorGuide ? (
        <ServiceGuide {...{ layout, original, replacement }} />
      ) : undefined}
      <ServiceShelf />
    </g>
  );
}
