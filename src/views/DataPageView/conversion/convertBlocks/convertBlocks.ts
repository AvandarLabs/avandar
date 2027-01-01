import { convertGadgetBlock } from "../convertGadgetBlock/convertGadgetBlock";
import { convertLayoutBlock } from "./convertLayoutBlock";
import { convertTextBlock } from "./convertTextBlock";
import { LegacyBlockLayout } from "./LegacyBlockLayout";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { ConversionChange } from "../ConversionChange.types";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";

/** Shared state for converting a page’s saved blocks. */
export type BlockContext = { isInsideColumn: boolean; ids: Set<string> };

function _collectSavedIds({
  content,
  savedIds,
}: Readonly<{
  content: readonly GenericBlock[];
  savedIds: Set<string>;
}>): void {
  content.forEach((block) => {
    if (block.type !== "Filter") {
      savedIds.add(block.props.id);
    }
    const layout = LegacyBlockLayout.getBlockLayout(block);
    if (layout) {
      _collectSavedIds({
        content: LegacyBlockLayout.getVisibleLayoutChildren(layout),
        savedIds,
      });
    }
  });
}

type ConvertBlocksOptions = {
  content: readonly GenericBlock[];
  context: BlockContext;
  fields?: SourceFields;
  onFilterFound?: (block: GenericBlock) => void;
  onChartConverted?: (
    source: GenericBlock,
    block: DataPageDocument.GadgetBlock,
  ) => void;
};

function _makeIdAllocator({
  ids,
  savedIds,
  changes,
}: Readonly<{
  ids: Set<string>;
  savedIds: ReadonlySet<string>;
  changes: ConversionChange[];
}>) {
  const getUniqueSuffix = ({
    base,
    suffix = 2,
  }: Readonly<{ base: string; suffix?: number }>): string => {
    const id = `${base}--${suffix}`;
    return ids.has(id) || savedIds.has(id)
      ? getUniqueSuffix({ base, suffix: suffix + 1 })
      : id;
  };
  return ({
    preferred,
    previousBlockType,
    isGenerated,
  }: Readonly<{
    preferred: string;
    previousBlockType?: string;
    isGenerated?: true;
  }>): string => {
    const base = preferred || "block";
    const canUseBase =
      !ids.has(base) &&
      (!(isGenerated || preferred === "") || !savedIds.has(base));
    const id = canUseBase ? base : getUniqueSuffix({ base });
    ids.add(id);
    if (id !== preferred) {
      changes.push({
        blockId: id,
        previousBlockId: preferred,
        ...(previousBlockType === undefined ? {} : { previousBlockType }),
        kind: "id_changed",
        detail: `The id ${JSON.stringify(preferred)} was changed to ${JSON.stringify(id)}.`,
      });
    }
    return id;
  };
}

function _makeChildConverter({
  options,
  claimId,
  changes,
}: Readonly<{
  options: Readonly<ConvertBlocksOptions>;
  claimId: ReturnType<typeof _makeIdAllocator>;
  changes: ConversionChange[];
}>) {
  function convertChildren({
    content: children,
    isInsideColumn: isNested,
  }: Readonly<{
    content: readonly GenericBlock[];
    isInsideColumn: boolean;
  }>): DataPageDocument.Block[] {
    return children.flatMap((block): DataPageDocument.Block[] => {
      const layout = LegacyBlockLayout.getBlockLayout(block);
      const getId = () => {
        return claimId({
          preferred: block.props.id,
          previousBlockType: block.type,
        });
      };
      if (layout) {
        return convertLayoutBlock({
          block,
          layout,
          isInsideColumn: isNested,
          getId,
          makeId: (id) => {
            return claimId({ preferred: id, isGenerated: true });
          },
          convertChildren,
          changes,
        });
      }

      return _convertLeaf({ block, getId, changes, options });
    });
  }
  return convertChildren;
}

function _convertLeafGadget({
  block,
  getId,
  changes,
  options,
}: Readonly<{
  block: GenericBlock;
  getId: () => string;
  changes: ConversionChange[];
  options: Readonly<ConvertBlocksOptions>;
}>): DataPageDocument.Block[] {
  const converted = convertGadgetBlock({
    block,
    getId,
    fields: options.fields,
  });
  changes.push(...converted.changes);
  // Filters must not reach a chart whose saved query was removed.
  const queryRemoved = converted.changes.some(({ kind }) => {
    return kind === "chart_query_removed";
  });
  if (converted.block?.kind === "chart" && !queryRemoved) {
    options.onChartConverted?.(block, converted.block);
  }
  return converted.block === undefined ? [] : [converted.block];
}

function _convertLeaf({
  block,
  getId,
  changes,
  options,
}: Readonly<{
  block: GenericBlock;
  getId: () => string;
  changes: ConversionChange[];
  options: Readonly<ConvertBlocksOptions>;
}>): DataPageDocument.Block[] {
  const { onFilterFound } = options;
  switch (block.type) {
    case "HeadingBlock":
    case "ParagraphBlock":
    case "QuoteBlock":
    case "ListBlock":
    case "CodeBlock":
    case "DividerBlock":
    case "FigureBlock": {
      const converted = convertTextBlock({ block, getId, changes });
      return converted === undefined ? [] : [converted];
    }
    case "DataViz":
    case "Map":
    case "EmbedBlock":
    case "TableBlock": {
      return _convertLeafGadget({ block, getId, changes, options });
    }
    case "Filter":
      onFilterFound?.(block);
      return [];
    default:
      changes.push({
        blockId: block.props.id,
        kind: "block_unknown",
        detail: `A block of type ${block.type} could not be converted.`,
      });
      return [];
  }
}

/**
 * Converts visible Puck blocks in order and reports losses and layout changes.
 * The caller's id set is shared with every nested block and generated column.
 * The conversion visits page filters and charts where they occur in that order.
 */
export function convertBlocks(options: Readonly<ConvertBlocksOptions>): {
  blocks: DataPageDocument.Block[];
  changes: ConversionChange[];
} {
  const { content, context } = options;
  const { ids, isInsideColumn } = context;
  const changes: ConversionChange[] = [];
  const savedIds = new Set<string>();
  _collectSavedIds({ content, savedIds });

  const claimId = _makeIdAllocator({ ids, savedIds, changes });
  const convertChildren = _makeChildConverter({ options, claimId, changes });
  return { blocks: convertChildren({ content, isInsideColumn }), changes };
}
