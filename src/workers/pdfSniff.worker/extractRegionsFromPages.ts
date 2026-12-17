import { match } from "ts-pattern";
import { classifyRegion } from "../pdfSniff/classifyRegion/classifyRegion";
import { clipToRegion } from "../pdfSniff/clipToRegion/clipToRegion";
import { combineRegions } from "../pdfSniff/combineRegions/combineRegions";
import { extractGridTable } from "../pdfSniff/extractors/extractGridTable/extractGridTable";
import { extractLabelledGraphic } from "../pdfSniff/extractors/extractLabelledGraphic/extractLabelledGraphic";
import { extractProseMeasures } from "../pdfSniff/extractors/extractProseMeasures/extractProseMeasures";
import { extractRepeatingBlocks } from "../pdfSniff/extractors/extractRepeatingBlocks/extractRepeatingBlocks";
import { resolveOutputMode } from "../pdfSniff/resolveOutputMode/resolveOutputMode";
import type { RegionClassification } from "../pdfSniff/classifyRegion/classifyRegion";
import type { CombinedTable } from "../pdfSniff/combineRegions/combineRegions";
import type {
  DocumentMetadata,
  ExtractedTable,
  PageGeometry,
  PdfRegion,
  PdfRegionShape,
  RegionGeometry,
} from "../pdfSniff/pdfSniff.types";

/** Input payload for running extraction on already-sniffed PDF geometry. */
export type ExtractRegionsParams = {
  pages: readonly PageGeometry[];
  regions: readonly PdfRegion[];
  documentMetadata: DocumentMetadata;
  outputMode?: "natural" | "observations";
};

/** Output payload for the worker's `extract_result` message. */
export type ExtractRegionsOutcome = {
  tables: readonly ExtractedTable[];
  classifications: Readonly<Record<string, RegionClassification>>;
  resolvedShapes: Readonly<Record<string, PdfRegionShape>>;
  combined: CombinedTable;
};

function _mergeRegionClips({
  region,
  pagesByIndex,
}: {
  region: PdfRegion;
  pagesByIndex: ReadonlyMap<number, PageGeometry>;
}): RegionGeometry | null {
  // A region spanning pages is clipped per fragment and concatenated, so
  // a table continuing across a page break arrives as one table.
  const clipped = region.fragments.flatMap((fragment) => {
    const page = pagesByIndex.get(fragment.page);
    return page ? [clipToRegion({ page: page, bbox: fragment.bbox })] : [];
  });
  const firstClip = clipped[0];
  if (!firstClip) {
    return null;
  }
  return {
    pageIndex: firstClip.pageIndex,
    bbox: firstClip.bbox,
    textItems: clipped.flatMap((clip) => {
      return clip.textItems;
    }),
    rules: clipped.flatMap((clip) => {
      return clip.rules;
    }),
    marks: clipped.flatMap((clip) => {
      return clip.marks;
    }),
  };
}

function _extractTableByShape({
  merged,
  shape,
  region,
}: {
  merged: RegionGeometry;
  shape: PdfRegionShape;
  region: PdfRegion;
}): ExtractedTable {
  // `regionId` is written last so a stored option cannot rename the
  // region the extracted table claims to come from.
  const options = { ...region.options, regionId: region.id };
  return match(shape)
    .with("grid_table", () => {
      return extractGridTable(merged, options);
    })
    .with("labelled_graphic", () => {
      return extractLabelledGraphic(merged, options);
    })
    .with("repeating_blocks", () => {
      return extractRepeatingBlocks(merged, options);
    })
    .with("prose_measures", () => {
      return extractProseMeasures(merged, options);
    })
    .exhaustive();
}

/** Classifies, extracts, and combines all selected regions on sniffed pages. */
export function extractRegionsFromPages(
  params: ExtractRegionsParams,
): ExtractRegionsOutcome {
  const pagesByIndex = new Map(
    params.pages.map((page) => {
      return [page.pageIndex, page];
    }),
  );
  const tables: ExtractedTable[] = [];
  const classifications: Record<string, RegionClassification> = {};
  const resolvedShapes: Record<string, PdfRegionShape> = {};

  params.regions.forEach((region) => {
    const merged = _mergeRegionClips({ region, pagesByIndex });
    if (!merged) {
      return;
    }
    const classification = classifyRegion(merged);
    classifications[region.id] = classification;
    // The user's own choice always wins; anything else is ours to revise.
    // A region carries a shape from the moment it is drawn, so testing
    // `region.shape` alone can never let the classifier through: that is
    // what made the drawn region's placeholder outlive every extraction.
    const shape =
      region.isShapeUserChosen === true ? region.shape : classification.shape;
    resolvedShapes[region.id] = shape;
    tables.push(_extractTableByShape({ merged, shape, region }));
  });

  const regionLabels = Object.fromEntries(
    params.regions.map((region) => {
      return [region.id, region.label];
    }),
  );
  // A request that carries no mode has not been given one by the user, so
  // the shape is ours to derive from what the regions were read as.
  const outputMode = resolveOutputMode({
    tables,
    shapesByRegionId: resolvedShapes,
    chosenMode: params.outputMode,
  }).mode;

  return {
    tables,
    classifications,
    resolvedShapes,
    combined: combineRegions({
      tables,
      regionLabels,
      documentMetadata: params.documentMetadata,
      outputMode,
    }),
  };
}
