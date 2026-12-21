import { RefreshHeadings } from "./RefreshHeadings";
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
  const presentation = useStatePreservingSourceRefreshPresentation(props);

  return (
    <g>
      <RefreshHeadings input={props.input} frame={props.frame} />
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
  );
}
