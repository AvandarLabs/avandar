import { ChartAxisNote } from "./ChartAxisNote";
import { PdfAxisCalibration } from "./PdfAxisCalibration/PdfAxisCalibration";
import { PdfRegionAssistSection } from "./PdfRegionAssistSection";
import { PdfRegionClassificationRow } from "./PdfRegionClassificationRow";
import { getCoverageFlagFromTable } from "./runRegionModelAssist/runRegionModelAssist";
import type { AssistStatus } from "./PdfRegionCard";
import type { AxisTick } from "@/workers/pdfSniff/calibrateAxis/calibrateAxis";
import type { RegionClassification } from "@/workers/pdfSniff/classifyRegion/classifyRegion";
import type {
  ExtractedTable,
  PdfRegion,
} from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode } from "react";

type Props = {
  region: PdfRegion;
  table: ExtractedTable | undefined;
  classification: RegionClassification | undefined;
  assistStatus: AssistStatus | undefined;
  isOnline: boolean;
  onAssist: () => void;
  isCalibrating: boolean;
  calibrationPoints: ReadonlyArray<{ x: number; y: number }>;
  onStartCalibration: () => void;
  onApplyCalibration: (hints: readonly AxisTick[]) => void;
  onCancelCalibration: () => void;
};

/** Optional classification, assistant offer, calibration, and axis summary. */
export function PdfRegionCardDetails(props: Readonly<Props>): ReactNode {
  const { region, table, classification } = props;
  const coverageFlag = getCoverageFlagFromTable(table);

  return (
    <>
      {classification ? (
        <PdfRegionClassificationRow classification={classification} />
      ) : null}
      {coverageFlag ? (
        <PdfRegionAssistSection
          coverageFlag={coverageFlag}
          assistStatus={props.assistStatus}
          isOnline={props.isOnline}
          onAssist={props.onAssist}
        />
      ) : null}
      {region.shape === "labelled_graphic" ? (
        <PdfAxisCalibration
          isPicking={props.isCalibrating}
          points={props.calibrationPoints}
          onStart={props.onStartCalibration}
          onApply={props.onApplyCalibration}
          onCancel={props.onCancelCalibration}
        />
      ) : null}
      {table?.chartAxis ? <ChartAxisNote axis={table.chartAxis} /> : null}
    </>
  );
}
