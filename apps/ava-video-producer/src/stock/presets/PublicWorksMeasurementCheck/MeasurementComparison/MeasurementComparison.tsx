import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { STRUCTURE_TOP, PROMISE_TOP } from "../measurementLayout.constants";
import { DifferenceBracket } from "./DifferenceBracket";
import { EndMark } from "./EndMark";
import { getComparisonPlaces } from "./getComparisonPlaces";
import { useEndNumbers } from "./useEndNumbers";
import type { Input } from "../PublicWorksMeasurementCheck.schema";
import type { Measurement } from "../useMeasurement";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  measurement: Measurement;
  accent: string;
};

/** The frames in which the result appears, once the tape has arrived. */
const RESULT_FRAMES = 14;

/**
 * The two lengths at the two ends, and the signed gap between them. The
 * promised one is there from the start, everything measured only once the tape
 * has reached the end.
 */
export function MeasurementComparison({
  frame,
  input,
  measurement,
  accent,
}: Readonly<Props>): ReactNode {
  const { observedX, promisedX, arrival } = measurement;
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const places = getComparisonPlaces(measurement);
  const { observed, promised } = useEndNumbers({ input, places });
  return (
    <g>
      <EndMark
        x={promisedX}
        bottom={PROMISE_TOP}
        color={quiet}
        data-promised-mark=""
      />
      <RoomyLabel {...promised} />
      <CueFadeIn
        frame={frame}
        cue={arrival}
        last={arrival + RESULT_FRAMES}
        step="reveal"
      >
        <EndMark
          x={observedX}
          bottom={STRUCTURE_TOP}
          color={accent}
          data-observed-mark=""
        />
        <RoomyLabel {...observed} />
        {input.showDifference ? (
          <DifferenceBracket {...{ input, measurement, places }} />
        ) : undefined}
      </CueFadeIn>
    </g>
  );
}
