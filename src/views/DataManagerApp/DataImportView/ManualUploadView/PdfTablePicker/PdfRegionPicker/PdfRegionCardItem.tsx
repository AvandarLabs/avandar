import { PdfRegionCard } from "../PdfRegionCard";
import type { AssistStatus } from "../PdfRegionCard";
import type { usePdfAxisCalibration } from "../usePdfAxisCalibration";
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
  isActive: boolean;
  assistStatus: AssistStatus | undefined;
  isOnline: boolean;
  calibration: ReturnType<typeof usePdfAxisCalibration>;
  onActiveRegionChange: (regionId: string) => void;
  onUpdateRegion: (id: string, patch: Partial<PdfRegion>) => void;
  onRemoveRegion: (id: string) => void;
  onAssist: (region: PdfRegion, table: ExtractedTable) => void;
};

/** Connects one PdfRegionCard to picker selection and calibration state. */
export function PdfRegionCardItem(props: Readonly<Props>): ReactNode {
  const { region, table, calibration } = props;
  const isCalibrating = calibration.regionId === region.id;

  return (
    <PdfRegionCard
      region={region}
      table={table}
      classification={props.classification}
      isActive={props.isActive}
      assistStatus={props.assistStatus}
      isOnline={props.isOnline}
      onSelect={() => {
        props.onActiveRegionChange(region.id);
      }}
      onPatch={(patch) => {
        props.onUpdateRegion(region.id, patch);
      }}
      onRemove={() => {
        props.onRemoveRegion(region.id);
      }}
      onAssist={() => {
        if (table) {
          props.onAssist(region, table);
        }
      }}
      isCalibrating={isCalibrating}
      calibrationPoints={isCalibrating ? calibration.points : []}
      onStartCalibration={() => {
        calibration.start(region.id);
      }}
      onApplyCalibration={(hints: readonly AxisTick[]) => {
        props.onUpdateRegion(region.id, {
          options: { ...region.options, yAxisHints: hints },
        });
        calibration.cancel();
      }}
      onCancelCalibration={calibration.cancel}
    />
  );
}
