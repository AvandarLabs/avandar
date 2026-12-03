import { Eyebrow } from "../../graphics-common/Eyebrow";
import { getOrbitalSystemTextSlots } from "../../presets/OrbitalSystem/getOrbitalSystemTextSlots";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { getContentColorFromValue } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getKeyedBodiesFromOrbits } from "./getKeyedBodiesFromOrbits";
import { OrbitalCore } from "./OrbitalCore";
import { OrbitalPulse } from "./OrbitalPulse";
import { OrbitingBody } from "./OrbitingBody/OrbitingBody";
import type { OrbitalSystemInput } from "../../presets/OrbitalSystem/OrbitalSystem.schema";
import type { Props } from "./OrbitalSystem.types";
import type { ReactNode } from "react";

/** Renders OrbitalSystem within the authored stock graphics. */
export function OrbitalSystem({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const textSlots = useTextSlots(input);
  const style = GraphicThemeHooks.useGraphicProps({
    name: "OrbitalSystem",
    props: {},
  });
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <Eyebrow fit={getFitFromSlot(textSlots[0])}>{textSlots[0].text}</Eyebrow>
      {getKeyedBodiesFromOrbits(input.bodies).map(({ key, orbit }, index) => {
        return (
          <OrbitingBody
            key={key}
            textSlot={textSlots[index + 1]}
            orbit={orbit}
            frame={frame}
            color={getContentColorFromValue({
              value: orbit.color,
              options: { tokens, accent },
            })}
            showOrbit={input.showOrbits}
          />
        );
      })}
      <OrbitalPulse {...{ frame, accent, style, tokens, shapes }} />
      <OrbitalCore
        {...{ accent, style, tokens, shapes }}
        captionSlot={textSlots[textSlots.length - 1]}
      />
    </g>
  );
}

function useTextSlots(input: OrbitalSystemInput) {
  const resolved = GraphicThemeHooks.useGraphicTheme();
  const semantic = GraphicThemeHooks.useGraphicTokens();
  const textSlots = getOrbitalSystemTextSlots({
    input: input,
    theme: { ...resolved, semantic },
    canvas: { width: 960, height: 600 },
  });
  return textSlots;
}
