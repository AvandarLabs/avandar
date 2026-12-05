import { makeMap } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Alert, Stack, Text } from "@mantine/core";
import { PdfRegionCardItem } from "./PdfRegionCardItem";
import type { AssistStatus } from "../PdfRegionCard";
import type { usePdfAxisCalibration } from "../usePdfAxisCalibration";
import type { RegionClassification } from "@/workers/pdfSniff/classifyRegion/classifyRegion";
import type {
  ExtractedTable,
  PdfRegion,
} from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode } from "react";

type Props = {
  regions: readonly PdfRegion[];
  tables: readonly ExtractedTable[];
  classifications: Readonly<Record<string, RegionClassification>>;
  activeRegionId: string | undefined;
  assistStatuses: Readonly<Record<string, AssistStatus>>;
  isOnline: boolean;
  calibration: ReturnType<typeof usePdfAxisCalibration>;
  onActiveRegionChange: (regionId: string) => void;
  onUpdateRegion: (id: string, patch: Partial<PdfRegion>) => void;
  onRemoveRegion: (id: string) => void;
  onAssist: (region: PdfRegion, table: ExtractedTable) => void;
};

/** Right column of PdfRegionPicker: empty hint or selectable region cards. */
export function PdfRegionListPanel(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const tablesByRegionId = makeMap(props.tables, { key: "regionId" });

  return (
    <Stack gap="sm" flex={1}>
      {props.regions.length === 0 ? (
        <Alert variant="light" color="blue" title={t`Nothing selected yet`}>
          <Text size="sm">
            {t`Draw a box around a table, chart, map or block of text to extract it.`}
          </Text>
        </Alert>
      ) : null}

      {props.regions.map((region) => {
        return (
          <PdfRegionCardItem
            key={region.id}
            region={region}
            table={tablesByRegionId.get(region.id)}
            classification={props.classifications[region.id]}
            isActive={region.id === props.activeRegionId}
            assistStatus={props.assistStatuses[region.id]}
            isOnline={props.isOnline}
            calibration={props.calibration}
            onActiveRegionChange={props.onActiveRegionChange}
            onUpdateRegion={props.onUpdateRegion}
            onRemoveRegion={props.onRemoveRegion}
            onAssist={props.onAssist}
          />
        );
      })}
    </Stack>
  );
}
