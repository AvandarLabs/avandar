import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CustodyCaptions } from "./CustodyCaptions";
import { CustodyLane } from "./CustodyLane/CustodyLane";
import { CustodyLegend } from "./CustodyLegend";
import { CustodyStops } from "./CustodyStops";
import { getCustodyLayoutFromInput } from "./getCustodyLayoutFromInput";
import { getCustodySceneFromFrame } from "./getCustodySceneFromFrame";
import { GlobeContext } from "./GlobeContext";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ColdChainCustody.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * Containers travel a schematic route in rows of their own. What each stop
 * recorded about a container appears under it as it arrives there.
 */
export function ColdChainCustody({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const layout = getCustodyLayoutFromInput(input);
  const scene = getCustodySceneFromFrame({ frame, motion, layout });
  return (
    <g>
      <CustodyCaptions
        sceneLabel={input.sceneLabel}
        schematic={input.copy.schematic}
      />
      {input.geographyMode === "globe-and-schematic" ? (
        <GlobeContext accent={accent} />
      ) : undefined}
      <CustodyStops
        stops={input.stops}
        places={layout.stops}
        opacities={scene.headings}
        accent={accent}
      />
      {input.crates.map((crate, index) => {
        return (
          <CustodyLane
            key={crate.id}
            {...{ crate, index, accent, input }}
            place={layout.rows[index]}
            stops={layout.stops}
            state={scene.rows[index]}
            emphasis={scene.emphasis}
          />
        );
      })}
      <CustodyLegend
        {...{ input, layout, accent }}
        opacity={scene.headings[0]}
        receipt={scene.receipt}
      />
    </g>
  );
}
