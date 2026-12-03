import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DEFAULT_INPUT } from "./CommunityCoordinationTable.fixtures";
import { CommunityCoordinationTableRequestTag } from "./CommunityCoordinationTableRequestTag/CommunityCoordinationTableRequestTag";
import { CommunityCoordinationTableTeamsLayer } from "./CommunityCoordinationTableTeamsLayer/CommunityCoordinationTableTeamsLayer";
import { CoordinationActors } from "./CoordinationActors";
import { CoordinationLabels } from "./CoordinationLabels";
import { CoordinationPlaceConnections } from "./CoordinationPlaceConnections";
import { CoordinationTableSurface } from "./CoordinationTableSurface/CoordinationTableSurface";
import { getCommunityCoordinationTableTextSlots } from "./getCommunityCoordinationTableTextSlots/getCommunityCoordinationTableTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./CommunityCoordinationTable.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/**
 * One authored reallocation responds to community input on a schematic table.
 */
export function CommunityCoordinationTable({
  input = DEFAULT_INPUT,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const slots = getCommunityCoordinationTableTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CoordinationTableSurface
          atomic={theme.atomic}
          tokens={tokens}
          scales={scales}
        />
        <CommunityCoordinationTableRequestTag
          input={input}
          tokens={tokens}
          accent={accent}
          frame={frame}
        />
        <CoordinationPlaceConnections input={input} accent={accent} />
        <CoordinationActors input={input} frame={frame} accent={accent} />
        <CommunityCoordinationTableTeamsLayer
          input={input}
          frame={frame}
          accent={accent}
        />
        <CoordinationLabels input={input} frame={frame} accent={accent} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
