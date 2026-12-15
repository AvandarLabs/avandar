import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { getOutputModeCopy } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/PdfParseControls/getOutputModeCopy/getOutputModeCopy";
import {
  combineRegions,
  OBSERVATION_HEADER,
} from "@/workers/pdfSniff/combineRegions/combineRegions";
import { resolveOutputMode } from "@/workers/pdfSniff/resolveOutputMode/resolveOutputMode";
import type { PdfFileDataset } from "$/models/datasets/PdfFileDataset/PdfFileDataset";
import type {
  DataSourceMetadata,
  PdfDataSourceMetadata,
} from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { FileParseOptions } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/useSaveDataset/useSaveDataset";
import type {
  BBox,
  ExtractedTable,
  PdfRegion,
} from "@/workers/pdfSniff/pdfSniff.types";
import type { I18n } from "@lingui/core";
import type { Dispatch, SetStateAction } from "react";

type UsePdfParseControlsInput = {
  metadata: PdfDataSourceMetadata;
  onDataSourceMetadataChange: (options: DataSourceMetadata) => void;
  onRequestDataReparse: (parseOptions: FileParseOptions) => void;
};

type PdfParseControlsState = {
  regions: readonly PdfRegion[];
  activeRegionId: string | undefined;
  setActiveRegionId: Dispatch<SetStateAction<string | undefined>>;
  focusedProvenance: { page: number; bbox: BBox } | undefined;
  setFocusedProvenance: Dispatch<
    SetStateAction<{ page: number; bbox: BBox } | undefined>
  >;
  activeTable: ExtractedTable | undefined;
  resolution: ReturnType<typeof resolveOutputMode>;
  copy: ReturnType<typeof getOutputModeCopy>;
  onRegionsChange: (nextRegions: readonly PdfRegion[]) => void;
  onOutputModeChange: (mode: PdfFileDataset.T["outputMode"]) => void;
  applyReviewedTable: (
    table: ExtractedTable,
    parseOptionsPatch?: Partial<PdfDataSourceMetadata["parseOptions"]>,
  ) => void;
};

type MergeReviewedTableOptions = {
  metadata: PdfDataSourceMetadata;
  regions: readonly PdfRegion[];
  table: ExtractedTable;
  parseOptionsPatch: Partial<PdfDataSourceMetadata["parseOptions"]>;
};

/**
 * Folds one region's reviewed table back into the combined result and merges
 * any accompanying parse-option patch in a single metadata update.
 */
function _mergeReviewedTable(
  options: MergeReviewedTableOptions,
): PdfDataSourceMetadata {
  const { metadata, regions, table, parseOptionsPatch } = options;
  const loadResult = metadata.datasetLoadResult;
  const tables = loadResult.tables.map((currentTable) => {
    return currentTable.regionId === table.regionId ? table : currentTable;
  });
  const combined = combineRegions({
    tables,
    regionLabels: Object.fromEntries(
      regions.map((region) => {
        return [region.id, region.label];
      }),
    ),
    documentMetadata: loadResult.documentMetadata,
    outputMode: metadata.parseOptions.outputMode,
  });
  return {
    ...metadata,
    parseOptions: { ...metadata.parseOptions, ...parseOptionsPatch },
    datasetLoadResult: {
      ...loadResult,
      tables,
      combinedCells: combined.cells,
      combinedHeaderRows: combined.headerRows,
      numRows: Math.max(0, combined.cells.length - combined.headerRows),
    },
  };
}

function _buildOutputModeState(options: {
  metadata: PdfDataSourceMetadata;
  regions: readonly PdfRegion[];
  i18n: I18n;
}): {
  resolution: ReturnType<typeof resolveOutputMode>;
  copy: ReturnType<typeof getOutputModeCopy>;
} {
  const { metadata, regions, i18n } = options;
  const loadResult = metadata.datasetLoadResult;
  const isUserChosen = metadata.parseOptions.isOutputModeUserChosen === true;
  const resolution = resolveOutputMode({
    tables: loadResult.tables,
    shapesByRegionId: Object.fromEntries(
      regions.map((region) => {
        return [region.id, region.shape];
      }),
    ),
    chosenMode: isUserChosen ? metadata.parseOptions.outputMode : undefined,
  });
  const graphicKind = regions
    .map((region) => {
      return loadResult.classifications[region.id]?.graphicKind;
    })
    .find((kind) => {
      return kind !== undefined;
    });
  const copy = getOutputModeCopy({
    i18n,
    resolution,
    observationColumns: OBSERVATION_HEADER,
    graphicKind,
    isUserChosen,
    regionNames: regions.map((region) => {
      return region.label;
    }),
  });
  return { resolution, copy };
}

/** Owns PDF region focus, output-mode resolution, and review-grid syncing. */
export function usePdfParseControls(
  input: UsePdfParseControlsInput,
): PdfParseControlsState {
  const { metadata, onDataSourceMetadataChange, onRequestDataReparse } = input;
  const { i18n } = useLingui();
  const loadResult = metadata.datasetLoadResult;
  const regions = metadata.parseOptions.regions ?? [];
  const [activeRegionId, setActiveRegionId] = useState<string | undefined>(
    loadResult.tables[0]?.regionId,
  );
  const [focusedProvenance, setFocusedProvenance] = useState<{
    page: number;
    bbox: BBox;
  }>();
  const modeState = _buildOutputModeState({ metadata, regions, i18n });
  const reparseWithPatch = (
    patch: Partial<PdfDataSourceMetadata["parseOptions"]>,
  ): void => {
    const parseOptions = { ...metadata.parseOptions, ...patch };
    onDataSourceMetadataChange({ ...metadata, parseOptions });
    onRequestDataReparse(parseOptions);
  };

  return {
    regions,
    activeRegionId,
    setActiveRegionId,
    focusedProvenance,
    setFocusedProvenance,
    activeTable: loadResult.tables.find((table) => {
      return table.regionId === activeRegionId;
    }),
    ...modeState,
    onRegionsChange: (nextRegions) => {
      reparseWithPatch({ regions: nextRegions });
    },
    onOutputModeChange: (mode) => {
      reparseWithPatch({ outputMode: mode, isOutputModeUserChosen: true });
    },
    applyReviewedTable: (table, parseOptionsPatch = {}) => {
      onDataSourceMetadataChange(
        _mergeReviewedTable({ metadata, regions, table, parseOptionsPatch }),
      );
    },
  };
}
