import { StockRect } from "../../../primitives/StockRect";
import { usePocketSocketContainer } from "../usePocketEnclosures";
import { InstalledModelCartridge } from "./InstalledModelCartridge";
import { useModelCartridgePresentation } from "./useModelCartridgePresentation";
import type { Input } from "../PocketInference.schema.ts";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; accent: string };
/**
 * The resident model seats entirely inside the casing before the single
 * inference ripple.
 */
export function ModelCartridge(props: Readonly<Props>): ReactNode {
  const presentation = useModelCartridgePresentation(props);
  const socket = usePocketSocketContainer(props.input.showCutaway);

  return (
    <g>
      <StockRect
        data-model-socket={props.input.showCutaway ? "cutaway" : "screen-inset"}
        x={socket.left}
        y={socket.top}
        width={socket.width}
        height={socket.height}
        rx={socket.radius}
        fill={presentation.tokens.color.ground}
        stroke={presentation.tokens.color.line}
        strokeDasharray={
          props.input.showCutaway
            ? presentation.atomic.dash.medium.join(" ")
            : undefined
        }
      />
      <InstalledModelCartridge {...presentation} />
    </g>
  );
}
