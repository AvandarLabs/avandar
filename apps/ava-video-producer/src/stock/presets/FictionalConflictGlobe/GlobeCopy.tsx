import { FitText } from "../../primitives/FitText/FitText";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { Input } from "./FictionalConflictGlobe.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** The title line ends over the highest mark's chip. */
const TITLE = { y: 45, bottom: 82 };
const CAPTION = {
  ...TITLE,
  fit: { slotId: "scenarioCaption", fieldPath: ["scenarioCaption"] },
  x: 50,
  width: 540,
  fontSize: 16,
  maxLines: 3,
} as const;
const COUNT = {
  fit: { slotId: "incidents.count", fieldPath: ["incidents"] },
  x: 616,
  y: TITLE.y,
  width: 30,
  fontSize: 24,
  maxLines: 1,
} as const;
const SCOPE = {
  ...TITLE,
  fit: { slotId: "incidents.scope", fieldPath: ["incidents"] },
  x: 650,
  width: 260,
  fontSize: 14,
  maxLines: 2,
} as const;
const KEY = {
  fit: { slotId: "markerMeaning", fieldPath: ["markerMeaning"] },
  x: 50,
  y: 550,
  width: 720,
  fontSize: 16,
  maxLines: 2,
} as const;

/**
 * The caption with the number of all supplied cases beside it, and the key to
 * the marks. All three stay through the whole graphic, so the number never
 * reads as a count of the marks in view.
 */
export function GlobeCopy({ input }: Readonly<Props>): ReactNode {
  return (
    <g>
      <LabelInRoom {...CAPTION} text={input.scenarioCaption} />
      <FitText
        {...COUNT}
        text={String(input.incidents.length)}
        normalizeWhitespace
      />
      <LabelInRoom {...SCOPE} text="Fictional situations" />
      <FitText
        {...KEY}
        text={input.markerMeaning}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
