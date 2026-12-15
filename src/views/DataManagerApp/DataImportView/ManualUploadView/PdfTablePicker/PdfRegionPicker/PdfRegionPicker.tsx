import { useLingui } from "@lingui/react/macro";
import { Group } from "@mantine/core";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import { usePdfAxisCalibration } from "../usePdfAxisCalibration";
import { PdfRegionListPanel } from "./PdfRegionListPanel";
import { PdfRegionPagePanel } from "./PdfRegionPagePanel";
import { usePdfRegionAssist } from "./usePdfRegionAssist";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Highlight } from "../PdfPagePreview/PdfPagePreview";
import type { RegionClassification } from "@/workers/pdfSniff/classifyRegion/classifyRegion";
import type {
  BBox,
  ExtractedTable,
  PageGeometry,
  PdfRegion,
} from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode } from "react";

const PREVIEW_WIDTH = 420;

/** A4 portrait, used only until the first page has actually rendered. */
const FALLBACK_PAGE_SIZE = { widthPt: 595, heightPt: 842 };

type Props = {
  file: File;
  pageCount: number;
  /** Page geometry, so a region's own text can be read for the assist. */
  pages: readonly PageGeometry[];
  regions: readonly PdfRegion[];
  /** What extraction produced, one per region. */
  tables: readonly ExtractedTable[];
  classifications: Readonly<Record<string, RegionClassification>>;
  activeRegionId: string | undefined;
  focusedProvenance?: { page: number; bbox: BBox } | undefined;
  workspaceId: Workspace.Id;
  userId: string | undefined;
  onRegionsChange: (regions: readonly PdfRegion[]) => void;
  onActiveRegionChange: (regionId: string) => void;
  onAssistApplied: (result: {
    table: ExtractedTable;
    llmModel: string;
  }) => void;
};

type UsePdfPageDisplayStateResult = {
  pageIndex: number;
  setPageIndex: (pageIndex: number) => void;
  scale: number;
  pageSize: { widthPt: number; heightPt: number };
  onScaleChange: (nextScale: number) => void;
  onPageSizeChange: (size: { widthPt: number; heightPt: number }) => void;
};

function usePdfPageDisplayState(
  focusedProvenance: { page: number; bbox: BBox } | undefined,
): UsePdfPageDisplayStateResult {
  const [pageIndex, setPageIndex] = useState(0);
  const [scale, setScale] = useState(
    PREVIEW_WIDTH / FALLBACK_PAGE_SIZE.widthPt,
  );
  const [pageSize, setPageSize] = useState(FALLBACK_PAGE_SIZE);

  useEffect(
    function followFocusedProvenanceToItsPage() {
      if (focusedProvenance !== undefined) {
        setPageIndex(focusedProvenance.page);
      }
    },
    [focusedProvenance],
  );
  const onScaleChange = useCallback((nextScale: number): void => {
    setScale(nextScale);
  }, []);
  const onPageSizeChange = useCallback(
    (size: { widthPt: number; heightPt: number }): void => {
      setPageSize(size);
    },
    [],
  );

  return {
    pageIndex,
    setPageIndex,
    scale,
    pageSize,
    onScaleChange,
    onPageSizeChange,
  };
}

type UsePdfPageHighlightsOptions = {
  regions: readonly PdfRegion[];
  pageIndex: number;
  activeRegionId: string | undefined;
  focusedProvenance?: { page: number; bbox: BBox };
};

function usePdfPageHighlights(
  options: UsePdfPageHighlightsOptions,
): readonly Highlight[] {
  const { regions, pageIndex, activeRegionId, focusedProvenance } = options;
  return useMemo((): readonly Highlight[] => {
    const regionHighlights = regions.flatMap((region) => {
      return region.fragments
        .filter((fragment) => {
          return fragment.page === pageIndex;
        })
        .map((fragment) => {
          return {
            bbox: fragment.bbox,
            isActive: region.id === activeRegionId,
          };
        });
    });
    return focusedProvenance !== undefined &&
      focusedProvenance.page === pageIndex
      ? [...regionHighlights, { bbox: focusedProvenance.bbox, isActive: true }]
      : regionHighlights;
  }, [regions, pageIndex, activeRegionId, focusedProvenance]);
}

type UsePdfRegionMutationsOptions = {
  regions: readonly PdfRegion[];
  pageIndex: number;
  onRegionsChange: (regions: readonly PdfRegion[]) => void;
  onActiveRegionChange: (regionId: string) => void;
};

type UsePdfRegionMutationsResult = {
  addRegion: (bbox: BBox) => void;
  updateRegion: (id: string, patch: Partial<PdfRegion>) => void;
  removeRegion: (id: string) => void;
};

function usePdfRegionMutations(
  options: UsePdfRegionMutationsOptions,
): UsePdfRegionMutationsResult {
  const { t } = useLingui();
  const { regions, pageIndex, onRegionsChange, onActiveRegionChange } = options;

  return {
    addRegion: (bbox) => {
      const id = `r-${crypto.randomUUID()}`;
      onRegionsChange([
        ...regions,
        {
          id,
          label: t`Region ${regions.length + 1}`,
          shape: "prose_measures",
          detectionMode: "manual",
          fragments: [{ page: pageIndex, bbox }],
          options: {},
        },
      ]);
      onActiveRegionChange(id);
    },
    updateRegion: (id, patch) => {
      onRegionsChange(
        regions.map((region) => {
          return region.id === id ? { ...region, ...patch } : region;
        }),
      );
    },
    removeRegion: (id) => {
      onRegionsChange(
        regions.filter((other) => {
          return other.id !== id;
        }),
      );
    },
  };
}

/**
 * The working surface: a rendered page you can draw on, and the list of what
 * you have drawn.
 */
export function PdfRegionPicker(props: Readonly<Props>): ReactNode {
  const display = usePdfPageDisplayState(props.focusedProvenance);
  const isOnline = useIsOnline();
  const calibration = usePdfAxisCalibration();
  const { assistStatuses, onAssist } = usePdfRegionAssist(props);
  const highlights = usePdfPageHighlights({
    ...props,
    pageIndex: display.pageIndex,
  });
  const regionActions = usePdfRegionMutations({
    ...props,
    pageIndex: display.pageIndex,
  });

  return (
    <Group align="flex-start" gap="lg" wrap="nowrap">
      <PdfRegionPagePanel
        {...display}
        file={props.file}
        pageCount={props.pageCount}
        previewWidth={PREVIEW_WIDTH}
        highlights={highlights}
        calibration={calibration}
        onRegionDrawn={regionActions.addRegion}
        onPageIndexChange={display.setPageIndex}
      />
      <PdfRegionListPanel
        regions={props.regions}
        tables={props.tables}
        classifications={props.classifications}
        activeRegionId={props.activeRegionId}
        assistStatuses={assistStatuses}
        isOnline={isOnline}
        calibration={calibration}
        onActiveRegionChange={props.onActiveRegionChange}
        onUpdateRegion={regionActions.updateRegion}
        onRemoveRegion={regionActions.removeRegion}
        onAssist={(region, table) => {
          void onAssist(region, table);
        }}
      />
    </Group>
  );
}
