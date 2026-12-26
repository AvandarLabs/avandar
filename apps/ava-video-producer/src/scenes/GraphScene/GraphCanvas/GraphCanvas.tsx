import { GraphNodeView } from "../GraphNodeView/GraphNodeView";
import { ArrivalLayer } from "./ArrivalLayer/ArrivalLayer";
import { EdgeLayer } from "./EdgeLayer/EdgeLayer";
import type { GraphCanvasProps } from "./GraphCanvas.types";
import type { ReactNode } from "react";

/** Renders graph canvas. */
export function GraphCanvas({
  width,
  height,
  ...content
}: Readonly<GraphCanvasProps>): ReactNode {
  const { nodes, ringed } = content;
  const size = { width, height };
  return (
    <>
      <EdgeLayer {...content} size={size} />
      {nodes.map((node, index) => {
        const colors =
          ringed?.colors[node.frame === "ticks" ? "ticks" : "card"];
        return (
          <GraphNodeView
            key={node.id}
            node={node}
            index={index}
            {...content}
            scene={colors ?? content.scene}
          />
        );
      })}
      <ArrivalLayer {...content} size={size} />
    </>
  );
}
