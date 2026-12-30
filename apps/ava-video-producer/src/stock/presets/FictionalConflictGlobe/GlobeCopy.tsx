import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useThemedType } from "./useThemedType";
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
  maxLines: 3,
} as const;
const COUNT = {
  ...TITLE,
  fit: { slotId: "incidents.count", fieldPath: ["incidents"] },
  x: 616,
  width: 30,
  maxLines: 1,
} as const;
const SCOPE = {
  ...TITLE,
  text: "Fictional situations",
  fit: { slotId: "incidents.scope", fieldPath: ["incidents"] },
  x: 650,
  width: 260,
  maxLines: 2,
} as const;
const KEY = {
  fit: { slotId: "markerMeaning", fieldPath: ["markerMeaning"] },
  x: 50,
  y: 550,
  bottom: 594,
  width: 720,
  maxLines: 2,
} as const;

/**
 * The caption with the number of all supplied cases beside it, and the key to
 * the marks. All three stay through the whole graphic, so the number never
 * reads as a count of the marks in view.
 */
export function GlobeCopy({ input }: Readonly<Props>): ReactNode {
  const caption = { ...CAPTION, text: input.scenarioCaption };
  const count = { ...COUNT, text: String(input.incidents.length) };
  const key = { ...KEY, text: input.markerMeaning };
  const captionType = useThemedType({ step: "md", rooms: [caption] });
  const countType = useThemedType({ step: "6xl", rooms: [count] });
  const scopeType = useThemedType({ step: "xs", rooms: [SCOPE] });
  const keyType = useThemedType({ step: "md", rooms: [key] });
  const labels = [
    { label: caption, type: captionType },
    { label: count, type: countType },
    { label: SCOPE, type: scopeType },
    { label: key, type: keyType },
  ];
  return (
    <g>
      {labels.map(({ label, type: { fontSize, drop } }) => {
        return (
          <LabelInRoom
            key={label.fit.slotId}
            {...{ ...label, fontSize }}
            y={label.y + drop}
          />
        );
      })}
    </g>
  );
}
