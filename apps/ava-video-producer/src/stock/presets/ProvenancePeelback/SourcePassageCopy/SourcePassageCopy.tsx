import { ClassicFitText } from "../../../primitives/FitText/ClassicFitText";
import { FitText } from "../../../primitives/FitText/FitText";
import { GenericFitText } from "../../../primitives/FitText/GenericFitText";
import { CitationUnderline } from "../CitationUnderline";
import { useMeasuredCitationExcerpt } from "./useMeasuredCitationExcerpt";
import { useSourcePassageCopyPresentation } from "./useSourcePassageCopyPresentation";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProvenancePeelback.schema.ts";
import type { ReactNode } from "react";

type Props = {
  source: Input["sources"][number];
  selected: boolean;
  showLocators: boolean;
  height: number;
  accent: string;
  index: number;
  frame: number;
  bounds: StockTextRectangle;
};
/** Source text stays upright even when its background sheet fans out. */
export function SourcePassageCopy(props: Readonly<Props>): ReactNode {
  const { headings, excerpt } = useSourcePassageCopyPresentation(props);
  const fitted = useMeasuredCitationExcerpt(excerpt, props.selected);

  return (
    <>
      <g data-copy-block={props.source.id} data-bottom={props.height - 8}>
        {headings.map((label) => {
          return <FitText key={label.y} {...label} />;
        })}
        {props.selected ? (
          _paintSelectedExcerpt(fitted)
        ) : (
          <FitText {...excerpt} />
        )}
      </g>
      {fitted ? (
        <CitationUnderline
          source={props.source}
          fitted={fitted}
          frame={props.frame}
          accent={props.accent}
        />
      ) : undefined}
    </>
  );
}

function _paintSelectedExcerpt(
  fitted: ReturnType<typeof useMeasuredCitationExcerpt>,
): ReactNode {
  if (!fitted) {
    return null;
  }
  const color = fitted.slot.role.color;
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={fitted} color={color} />
  ) : (
    <GenericFitText fitted={fitted} color={color} slotId={fitted.slot.slotId} />
  );
}
