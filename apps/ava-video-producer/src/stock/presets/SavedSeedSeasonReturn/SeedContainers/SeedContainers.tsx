import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SEED_PLACES } from "../seedPlaces.constants";
import type { Point } from "../useSeedScene/getCarryPoint";
import type { ReactNode } from "react";

type Props = { accent: string; lid: Point };

const { floor, jar, lid: lidSize, mat, tray } = SEED_PLACES;
const MAT_THICKNESS = 6;
const HOLDERS = [
  {
    marks: { "data-harvest-mat": "" },
    d: `M${mat.left} ${floor} H${mat.right} M${mat.left} ${floor + MAT_THICKNESS} H${mat.right}`,
  },
  {
    marks: { "data-seed-jar": "" },
    d: `M${jar.left} ${jar.top} V${floor} H${jar.right} V${jar.top}`,
  },
  {
    marks: { "data-loss-tray": "" },
    d: `M${tray.left} ${tray.top} V${floor} H${tray.right} V${tray.top}`,
  },
];

/** The mat, the jar with its lid, and the tray that seed can lie in. */
export function SeedContainers({ accent, lid }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = useCappedStroke("emphasis");
  return (
    <>
      {HOLDERS.map(({ marks, d }) => {
        return (
          <g key={d} {...marks}>
            <SteadyShape
              shape={{ kind: "path", d }}
              profile={sketch.shape}
              {...{ stroke, strokeWidth }}
            />
          </g>
        );
      })}
      <rect
        data-jar-lid=""
        {...lid}
        width={lidSize.width}
        height={lidSize.height}
        fill={stroke}
      />
    </>
  );
}
