import { useLingui } from "@lingui/react/macro";
import { Paper, Stack } from "@mantine/core";
import { clsx } from "clsx";
import css from "./PdfRegionCard.module.css";
import { PdfRegionCardDetails } from "./PdfRegionCardDetails";
import { PdfRegionCardHeader } from "./PdfRegionCardHeader";
import { PdfRegionShapeSelect } from "./PdfRegionShapeSelect";
import type { AxisTick } from "@/workers/pdfSniff/calibrateAxis/calibrateAxis";
import type { RegionClassification } from "@/workers/pdfSniff/classifyRegion/classifyRegion";
import type {
  ExtractedTable,
  PdfRegion,
} from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode } from "react";

/** Per-region state of the assistant offer. */
export type AssistStatus = {
  isRunning: boolean;
  message?: string;
};

type Props = {
  region: PdfRegion;
  /** What extraction produced for this region, if it has run. */
  table: ExtractedTable | undefined;
  classification: RegionClassification | undefined;
  isActive: boolean;
  assistStatus: AssistStatus | undefined;
  /** False hides the send path entirely rather than letting it fail. */
  isOnline: boolean;
  onSelect: () => void;
  onPatch: (patch: Partial<PdfRegion>) => void;
  onRemove: () => void;
  onAssist: () => void;
  isCalibrating: boolean;
  calibrationPoints: ReadonlyArray<{ x: number; y: number }>;
  onStartCalibration: () => void;
  onApplyCalibration: (hints: readonly AxisTick[]) => void;
  onCancelCalibration: () => void;
};

/**
 * One region in the picker's list: its name, the shape it is read as, why the
 * classifier chose that shape, and the assistant offer when the rules say
 * they probably missed figures.
 */
export function PdfRegionCard(props: Readonly<Props>): ReactNode {
  const { region, onSelect, onPatch } = props;
  const { t } = useLingui();

  return (
    <Paper
      withBorder
      p="sm"
      role="button"
      tabIndex={0}
      aria-label={t`Select ${region.label}`}
      className={clsx(css.card, props.isActive && css.cardActive)}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
    >
      <Stack gap="xs">
        <PdfRegionCardHeader
          label={region.label}
          onRename={(label) => {
            onPatch({ label });
          }}
          onRemove={props.onRemove}
        />
        <PdfRegionShapeSelect
          shape={region.shape}
          onChange={(shape) => {
            onPatch({ shape, isShapeUserChosen: true });
          }}
        />
        <PdfRegionCardDetails {...props} />
      </Stack>
    </Paper>
  );
}
