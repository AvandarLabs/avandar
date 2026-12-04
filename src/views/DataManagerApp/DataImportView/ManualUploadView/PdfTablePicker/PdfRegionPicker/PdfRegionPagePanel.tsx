import { Box, Pagination, Stack } from "@mantine/core";
import { PdfPagePreview } from "../PdfPagePreview/PdfPagePreview";
import { PdfRegionOverlay } from "../PdfRegionOverlay/PdfRegionOverlay";
import type { Highlight } from "../PdfPagePreview/PdfPagePreview";
import type { usePdfAxisCalibration } from "../usePdfAxisCalibration";
import type { BBox } from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode } from "react";

type Props = {
  file: File;
  pageIndex: number;
  pageCount: number;
  previewWidth: number;
  scale: number;
  pageSize: { widthPt: number; heightPt: number };
  highlights: readonly Highlight[];
  calibration: ReturnType<typeof usePdfAxisCalibration>;
  onScaleChange: (scale: number) => void;
  onPageSizeChange: (size: { widthPt: number; heightPt: number }) => void;
  onRegionDrawn: (bbox: BBox) => void;
  onPageIndexChange: (pageIndex: number) => void;
};

/** Left column of PdfRegionPicker: rendered page canvas, overlay, pager. */
export function PdfRegionPagePanel(props: Readonly<Props>): ReactNode {
  return (
    <Stack gap="xs">
      <Box pos="relative" w={props.previewWidth}>
        <PdfPagePreview
          file={props.file}
          pageIndex={props.pageIndex}
          width={props.previewWidth}
          highlights={props.highlights}
          onScaleChange={props.onScaleChange}
          onPageSizeChange={props.onPageSizeChange}
        />
        <PdfRegionOverlay
          width={props.pageSize.widthPt * props.scale}
          height={props.pageSize.heightPt * props.scale}
          scale={props.scale}
          pageHeight={props.pageSize.heightPt}
          interaction={props.calibration.regionId === null ? "draw" : "pick"}
          markers={props.calibration.points}
          onRegionDrawn={props.onRegionDrawn}
          onPointPicked={props.calibration.pick}
        />
      </Box>
      {props.pageCount > 1 ? (
        <Pagination
          total={props.pageCount}
          value={props.pageIndex + 1}
          onChange={(page) => {
            props.onPageIndexChange(page - 1);
          }}
          size="sm"
        />
      ) : null}
    </Stack>
  );
}
