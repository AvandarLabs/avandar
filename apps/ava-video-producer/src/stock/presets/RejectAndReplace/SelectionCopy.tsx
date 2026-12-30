import { getCueOpacity } from "../../primitives/getCueOpacity";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SelectionOptionLabel } from "./SelectionOptionLabel";
import {
  CONTACT_CUE,
  REJECTION_CUE,
  REJECTION_READ_BY,
  REJECTION_REASON_CUE,
  SELECTION_READ_BY,
} from "./selectionSchedule";
import { useQuietColor } from "./useQuietColor";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./RejectAndReplace.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  isReplacement: boolean;
  container: TextFitContainer;
};

/** The same three places on both cards, so the options read side by side. */
const STATUS_ROOM = {
  y: 239,
  bottom: 270,
  width: 216,
  maxLines: 2,
  fontSize: 14,
} as const;
const NAME_ROOM = {
  y: 325,
  bottom: 400,
  width: 216,
  maxLines: 3,
  fontSize: 18,
} as const;
const REASON_ROOM = {
  y: 420,
  bottom: 508,
  width: 272,
  maxLines: 4,
  fontSize: 16,
} as const;

/** The cues of the words that say how an option was decided. */
const REJECTION = {
  status: REJECTION_CUE,
  reason: REJECTION_REASON_CUE,
  fullBy: REJECTION_READ_BY,
};
const SELECTION = {
  status: CONTACT_CUE,
  reason: CONTACT_CUE,
  fullBy: SELECTION_READ_BY,
};

type CopyLine = {
  room: typeof STATUS_ROOM | typeof NAME_ROOM | typeof REASON_ROOM;
  text: string;
  color: string;
  fieldPath: string[];
  /** The frame it shows on. The name comes with the card and has none. */
  cue?: number;
};

/** The three texts of an option, each in its own place on the card. */
function useCopyLines({
  input,
  isReplacement,
}: Readonly<Pick<Props, "input" | "isReplacement">>): CopyLine[] {
  const { text } = GraphicThemeHooks.useGraphicTokens().color;
  const quiet = useQuietColor();
  const optionKey = isReplacement ? "replacement" : "rejected";
  const decisionKey = isReplacement ? "selected" : "rejected";
  const cues = isReplacement ? SELECTION : REJECTION;
  const { label, reason } = input[optionKey];
  return [
    {
      room: STATUS_ROOM,
      text: input.decisionLabels[decisionKey],
      color: quiet,
      cue: cues.status,
      fieldPath: ["decisionLabels", decisionKey],
    },
    {
      room: NAME_ROOM,
      text: label,
      color: text,
      fieldPath: [optionKey, "label"],
    },
    {
      room: REASON_ROOM,
      text: reason,
      color: quiet,
      cue: cues.reason,
      fieldPath: [optionKey, "reason"],
    },
  ];
}

/** An option's name, how it was decided, and why, in full. */
export function SelectionCopy({
  frame,
  input,
  isReplacement,
  container,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const { fullBy } = isReplacement ? SELECTION : REJECTION;
  const lines = useCopyLines({ input, isReplacement });
  return (
    <g>
      {lines.map(({ room, cue, ...line }) => {
        const opacity =
          cue === undefined
            ? undefined
            : getCueOpacity({ frame, cue, fullBy, step: reveal });
        return (
          <g
            key={line.fieldPath.join(".")}
            aria-label={line.text}
            opacity={opacity}
          >
            <SelectionOptionLabel {...room} {...line} container={container} />
          </g>
        );
      })}
    </g>
  );
}
