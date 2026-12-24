import { FitText } from "../../../primitives/FitText/FitText";
import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { CitationUnderline } from "../CitationUnderline";
import { PassageMark } from "../PassageMark";
import { usePeelbackOpacity } from "../usePeelbackOpacity";
import { useMeasuredCitationExcerpt } from "./useMeasuredCitationExcerpt";
import { useSourcePassageCopyPresentation } from "./useSourcePassageCopyPresentation";
import type { PeelbackSchedule } from "../getPeelbackScheduleFromMotion";
import type { Input } from "../ProvenancePeelback.schema";
import type { SourceCopySheet } from "../ProvenanceSource/getSourceCopyBounds";
import type { ReactNode } from "react";

type Props = {
  source: Input["sources"][number];
  selected: boolean;
  showLocators: boolean;
  accent: string;
  index: number;
  frame: number;
  sheet: SourceCopySheet;
  schedule: PeelbackSchedule;
};

/**
 * The words of one source, upright even on a tilted sheet. The selected one
 * shows its heading, locator and excerpt in turn, the others all at once.
 */
export function SourcePassageCopy(props: Readonly<Props>): ReactNode {
  const { source, selected, frame, accent, sheet } = props;
  const { title, locator, excerpt } = useSourcePassageCopyPresentation(props);
  const fitted = useMeasuredCitationExcerpt(excerpt, selected);
  const { getOpacity, isDrawn } = usePeelbackOpacity(frame);
  const { schedule } = props;
  const words = [
    { name: "title", copy: <LabelInRoom {...title} /> },
    { name: "locator", copy: locator && <FitText {...locator} /> },
    {
      name: "excerpt",
      copy: selected ? (
        <PaintedFitText fitted={fitted} />
      ) : (
        <FitText {...excerpt} />
      ),
    },
  ] as const;
  return (
    <>
      <g data-copy-block={source.id} data-bottom={sheet.height - 8}>
        {words.map(({ name, copy }) => {
          const span = selected ? schedule[name] : schedule.others;
          return isDrawn(span) ? (
            <g key={name} opacity={getOpacity(span)}>
              {copy}
            </g>
          ) : undefined;
        })}
      </g>
      {selected ? (
        <PassageMark source={source} frame={frame} accent={accent} />
      ) : undefined}
      {fitted ? (
        <CitationUnderline
          source={source}
          fitted={fitted}
          frame={frame}
          accent={accent}
        />
      ) : undefined}
    </>
  );
}
