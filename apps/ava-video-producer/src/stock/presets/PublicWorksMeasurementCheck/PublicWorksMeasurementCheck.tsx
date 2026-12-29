import { MeasuredStructure } from "./MeasuredStructure/MeasuredStructure";
import { MeasurementCaptions } from "./MeasurementCaptions/MeasurementCaptions";
import { MeasurementComparison } from "./MeasurementComparison/MeasurementComparison";
import { MeasurementRuler } from "./MeasurementRuler/MeasurementRuler";
import { TapeObservers } from "./TapeObservers/TapeObservers";
import { useMeasurement } from "./useMeasurement";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PublicWorksMeasurementCheck.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * Two observers pull a tape along what was built. When it reaches the end, the
 * measured length appears there, and the gap to the promised one between them.
 */
export function PublicWorksMeasurementCheck({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const measurement = useMeasurement({ frame, input });
  return (
    <g>
      <MeasuredStructure {...{ input, measurement, accent }} />
      <MeasurementRuler input={input} />
      <MeasurementCaptions input={input} accent={accent} />
      <MeasurementComparison {...{ frame, input, measurement, accent }} />
      <TapeObservers {...{ input, accent }} endX={measurement.tapeX} />
    </g>
  );
}
