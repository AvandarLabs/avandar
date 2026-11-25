import { SketchedShape } from "../../primitives/SketchedShape";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { LeaseCaptions } from "./LeaseCaptions";
import { LeasePoolDock } from "./LeasePoolDock/LeasePoolDock";
import { LeaseSocket } from "./LeaseSocket/LeaseSocket";
import { useLeaseScene } from "./useLeaseScene";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ExpiringLease.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & {
  input: Input;
};

/** One token expires into neutral custody without inferring a successor. */
export function ExpiringLease(props: Readonly<Props>): ReactNode {
  const { frame, accent, input } = props;
  const { theme, tokens, scales, motion, holder, token, slots } =
    useLeaseScene(props);
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <LeasePoolDock
          frame={frame}
          tokens={tokens}
          scales={scales}
          motion={motion}
        />
        <SketchedShape
          shape={{ kind: "path", d: `M${holder.x} ${holder.y} L480 430` }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={tokens.color.line}
          strokeWidth={scales.stroke(tokens.stroke.default)}
          strokeDasharray={theme.atomic.dash.airy.join(" ")}
          opacity={motion.reveal(frame, 24)}
        />
        {input.participants.map((participant, index) => {
          return (
            <LeaseSocket
              key={participant.id}
              participant={participant}
              index={index}
              input={input}
              frame={frame}
              accent={accent}
            />
          );
        })}
        <circle data-permission-token="single" {...token} />
        {input.showLabels ? (
          <LeaseCaptions input={input} frame={frame} />
        ) : undefined}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
