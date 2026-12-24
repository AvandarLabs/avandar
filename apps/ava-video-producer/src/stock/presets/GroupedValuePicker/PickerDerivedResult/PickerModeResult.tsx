import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PICKER_CUES } from "../pickerCues.constants";
import { PICKER_RESULT_BOX } from "./PickerDerivedResult.constants";
import { PickerModeResultValue } from "./PickerModeResultValue";
import { usePickerModeResultLayout } from "./usePickerModeResultLayout";
import type { PickerModeWords } from "./usePickerModeResultLayout";
import type { ReactNode } from "react";

type Props = PickerModeWords & {
  frame: number;
  accent: string;
};

/** Copies of later records pass through the field on their way. */
const MOST_CLEAR_RECORDS = 4;
const TITLE_FIT = {
  slotId: "derivedResult.label",
  fieldPath: ["labels", "result"],
};
/** When the field stands empty, with and without copies in its place. */
const FIELD_CUES = {
  crossed: { cue: PICKER_CUES.tie, last: PICKER_CUES.tieEnd },
  clear: { cue: PICKER_CUES.board, last: PICKER_CUES.openingEnd },
};

/**
 * The field that takes the most frequent value. It stands empty from the
 * opening, or from the last contact when copies have to pass its place. Its
 * value, named as the mode, and its unit follow the count.
 */
export function PickerModeResult(props: Readonly<Props>): ReactNode {
  const { input, frame, accent, value, unit } = props;
  const { elevated } = GraphicThemeHooks.useGraphicTokens().color;
  const strokeWidth = useCappedStroke("hairline");
  const layout = usePickerModeResultLayout(props);
  const { left, top, width, height } = PICKER_RESULT_BOX;
  const isCrossed =
    input.showCalculation && input.observations.length > MOST_CLEAR_RECORDS;
  return (
    <>
      <CueFadeIn
        {...(isCrossed ? FIELD_CUES.crossed : FIELD_CUES.clear)}
        frame={frame}
        step="reveal"
      >
        <SteadyRect
          data-derived-result="true"
          {...{ width, height, strokeWidth }}
          x={left}
          y={top}
          rx={layout.container.radius}
          fill={elevated}
          stroke={accent}
        />
        <RoomyLabel
          {...layout.rooms.title}
          card="elevated"
          x={layout.left}
          type={layout.nameType}
          fit={{ ...TITLE_FIT, container: layout.container }}
        />
      </CueFadeIn>
      <CueFadeIn
        data-exact-result={value === null ? "null" : value}
        data-result-unit={value === null ? "" : unit}
        cue={PICKER_CUES.value}
        last={PICKER_CUES.valueEnd}
        frame={frame}
        step="exit"
      >
        <PickerModeResultValue layout={layout} isMissing={value === null} />
      </CueFadeIn>
    </>
  );
}
