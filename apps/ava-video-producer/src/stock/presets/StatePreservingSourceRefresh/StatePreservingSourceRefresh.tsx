import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSourceRefreshTextSlots } from "./getSourceRefreshTextSlots/getSourceRefreshTextSlots";
import { RefreshRecord } from "./RefreshRecord/RefreshRecord";
import { RefreshWriteCount } from "./RefreshWriteCount";
import { useStatePreservingSourceRefreshPresentation } from "./useStatePreservingSourceRefreshPresentation";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";

/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };

/** One source refresh preserves identities and every human-owned field. */
export function StatePreservingSourceRefresh(
  props: Readonly<Props>,
): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const presentation = useStatePreservingSourceRefreshPresentation(props);
  const slots = getSourceRefreshTextSlots({
    input: props.input,
    theme,
    canvas: { width: 960, height: 600 },
  });

  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CheckedLabels
          slots={slots}
          ids={[
            "copy.context",
            props.frame >= 140 ? "copy.after" : "copy.before",
            "labels.derived",
            "labels.human",
          ]}
        />
        {props.input.records.map((record, index) => {
          return (
            <RefreshRecord
              key={record.id}
              input={props.input}
              record={record}
              index={index}
              frame={props.frame}
              accent={props.accent}
            />
          );
        })}
        {props.input.showWriteCount ? (
          <RefreshWriteCount {...presentation} />
        ) : null}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
