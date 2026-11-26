import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getGrievanceRemedyRetestTextSlots } from "./getGrievanceRemedyRetestTextSlots/getGrievanceRemedyRetestTextSlots";
import { RemedyActions } from "./RemedyActions/RemedyActions";
import { RemedyObject } from "./RemedyObject";
import { RemedyResponse } from "./RemedyResponse";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./GrievanceRemedyRetest.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

const HEADER_SLOT_IDS = [
  "labels.example",
  "people.participant",
  "people.worker",
  "object.label",
] as const;

/** Repair, participant operation and acceptance remain independent facts. */
export function GrievanceRemedyRetest({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slots = getGrievanceRemedyRetestTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g
        data-complaint-state={
          frame >= 120 && input.participantResponse === "accepted"
            ? "closed"
            : "open"
        }
      >
        <CheckedLabels slots={slots} ids={HEADER_SLOT_IDS} />
        <PersonGlyph x={200} y={310} color={accent} />
        <PersonGlyph
          x={760}
          y={310}
          color={tokens.color.accentAlt}
          role="worker"
        />
        <RemedyObject frame={frame} input={input} accent={accent} />
        <RemedyActions frame={frame} input={input} accent={accent} />
        <RemedyResponse frame={frame} input={input} accent={accent} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
