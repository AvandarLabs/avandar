import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TRAY } from "./capacityPlaceHelpers";
import { TrayPlaces } from "./TrayPlaces";
import type { CapacityState } from "./useCapacityState";
import type { Input } from "./WorkspaceCapacityExtension.schema";
import type { ReactNode } from "react";

type Props = { input: Input; state: CapacityState; accent: string };

/** The tray, and the line along its base and the edge that moves out. */
export function CapacityTray({
  input: { allowances, choice },
  state,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const thin = useCappedStroke("hairline");
  const strong = useCappedStroke("emphasis");
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const { left, top, bottom } = TRAY;
  const base = `M${left} ${bottom} H${state.edgeX} V${top}`;
  return (
    <g>
      <SteadyShape
        data-capacity-tray=""
        shape={{
          kind: "path",
          d: `M${left} ${top} H${state.edgeX} V${bottom} H${left} Z`,
        }}
        profile={sketch.shape}
        fill={color.surface}
        stroke={quiet}
        strokeWidth={thin}
      />
      {state.isChosen && choice.decision === "expand" ? (
        <SteadyShape
          data-tray-growth=""
          shape={{ kind: "path", d: base }}
          profile={sketch.shape}
          fill="none"
          stroke={accent}
          strokeWidth={strong}
        />
      ) : null}
      <TrayPlaces
        numCurrent={allowances.currentAllowance.limit}
        {...{ state, accent }}
      />
    </g>
  );
}
