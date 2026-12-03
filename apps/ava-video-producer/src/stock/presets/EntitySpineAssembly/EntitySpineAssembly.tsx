import { prop } from "@avandar/utils";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EntitySpineAssemblyLabels } from "./EntitySpineAssemblyLabels/EntitySpineAssemblyLabels";
import { EntitySpineAssemblyObservationsLayer } from "./EntitySpineAssemblyObservationsLayer/EntitySpineAssemblyObservationsLayer";
import { EntitySpineRow } from "./EntitySpineRow";
import { getSortedSpineObservations } from "./EntitySpineTextGeometry";
import { getEntitySpineTextSlots } from "./getEntitySpineTextSlots/getEntitySpineTextSlots";
import { SpineContributions } from "./SpineContributions";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./EntitySpineAssembly.schema";
import type { ReactNode } from "react";

/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };
/** A unique key spine fixes record grain before repeated values are summed. */
export function EntitySpineAssembly(props: Readonly<Props>): ReactNode {
  const { frame, input, accent } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getEntitySpineTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  const observations = getSortedSpineObservations(input).map(
    prop("observation"),
  );
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <EntitySpineAssemblyLabels input={input} frame={frame} />
        <EntitySpineAssemblyObservationsLayer
          input={input}
          observations={observations}
          frame={frame}
          accent={accent}
        />
        {input.entities.map((entity, index) => {
          return (
            <EntitySpineRow
              key={entity.id}
              input={input}
              entity={entity}
              index={index}
              frame={frame}
              accent={accent}
            />
          );
        })}
        <SpineContributions
          input={input}
          observations={observations}
          frame={frame}
          accent={accent}
        />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
