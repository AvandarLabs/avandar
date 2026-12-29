import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARTRIDGE } from "../pocketCards";
import { usePocketSocketContainer } from "../pocketEnclosureHelpers";
import { InstalledModelCartridge } from "./InstalledModelCartridge";
import type { Input } from "../PocketInference.schema.ts";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  accent: string;
  /** How far the cartridge has come into its socket. */
  seat: number;
  opacity: number;
};

/** How far above its seat the cartridge comes in. */
const LIFT = 24;

/** The empty socket, and the resident model that seats entirely inside it. */
export function ModelCartridge({
  input,
  accent,
  seat,
  opacity,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const socket = usePocketSocketContainer(input.showCutaway);
  return (
    <g>
      <SteadyRect
        data-model-socket={input.showCutaway ? "cutaway" : "screen-inset"}
        x={socket.left}
        y={socket.top}
        width={socket.width}
        height={socket.height}
        rx={socket.radius}
        fill={tokens.color.ground}
        stroke={tokens.color.line}
        strokeDasharray={
          input.showCutaway ? atomic.dash.medium.join(" ") : undefined
        }
      />
      <InstalledModelCartridge
        {...{ input, accent, opacity }}
        y={CARTRIDGE.y - LIFT * (1 - seat)}
      />
    </g>
  );
}
