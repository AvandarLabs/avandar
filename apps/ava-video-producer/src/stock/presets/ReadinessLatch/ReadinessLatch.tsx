import { prop } from "@avandar/utils";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReadinessLatchTextSlots } from "./getReadinessLatchTextSlots/getReadinessLatchTextSlots";
import { ReadinessCaptions } from "./ReadinessCaptions";
import { ReadinessGate } from "./ReadinessGate/ReadinessGate";
import { ReadinessResult } from "./ReadinessResult";
import { ReadinessRibbon } from "./ReadinessRibbon/ReadinessRibbon";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ReadinessLatch.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/** Every authored branch must finish and withdraw its pin before release. */
export function ReadinessLatch(props: Readonly<Props>): ReactNode {
  const { frame, accent, input } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const horizontal = input.orientation === "horizontal";
  const allReady = input.participants.every(prop("ready"));
  const maxWork = Math.max(...input.participants.map(prop("workUnits")));
  return (
    <StockTextSlotsContext.Provider
      value={getReadinessLatchTextSlots({ input, theme })}
    >
      <g>
        {input.participants.map((participant, index) => {
          return (
            <ReadinessRibbon
              key={participant.id}
              participant={participant}
              index={index}
              numParticipants={input.participants.length}
              maxWork={maxWork}
              frame={frame}
              input={input}
              accent={accent}
            />
          );
        })}
        <ReadinessGate
          horizontal={horizontal}
          allReady={allReady}
          frame={frame}
        />
        <ReadinessResult
          horizontal={horizontal}
          allReady={allReady}
          frame={frame}
          accent={accent}
          input={input}
        />
        {input.showLabels ? (
          <ReadinessCaptions input={input} frame={frame} allReady={allReady} />
        ) : undefined}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
