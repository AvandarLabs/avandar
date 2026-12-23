import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { usePocketRoute } from "./usePocketRoute";
import type { Input } from "./PocketInference.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** Half the length of a port. */
const HALF_PORT = 9;

/** The fixed ports the instruction leaves from and the response comes in at. */
export function PocketPorts({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { toModel, toResponse, strokeWidth } = usePocketRoute(input);
  const ports = [
    { name: "instruction", point: toModel[0] },
    { name: "response", point: toResponse[toResponse.length - 1] },
  ];
  return ports.map(({ name, point: { x, y } }) => {
    return (
      <g key={name} data-pocket-port={name}>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${x} ${y - HALF_PORT} v${2 * HALF_PORT}`,
          }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.textMuted}
          strokeWidth={strokeWidth * 2}
        />
      </g>
    );
  });
}
