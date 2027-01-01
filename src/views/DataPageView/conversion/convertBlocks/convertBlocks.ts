import { convertGadgetBlock } from "../convertGadgetBlock/convertGadgetBlock";
import {
  convertLayoutBlock,
  getBlockLayout,
  getVisibleLayoutChildren,
} from "./convertLayoutBlock";
import { convertTextBlock } from "./convertTextBlock";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ConversionChange } from "../ConversionChange.types";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";

export type BlockContext = { isInsideColumn: boolean; ids: Set<string> };

function _collectSavedIds(
  content: readonly GenericBlock[],
  savedIds: Set<string>,
): void {
  content.forEach((block) => {
    if (block.type !== "Filter") {
      savedIds.add(block.props.id);
    }
    const layout = getBlockLayout(block);
    if (layout) {
      _collectSavedIds(getVisibleLayoutChildren(layout), savedIds);
    }
  });
}

/**
 * Converts visible Puck blocks in order and reports losses and layout changes.
 * The caller's id set is shared with every nested block and generated column.
 * The conversion visits page filters and charts where they occur in that order.
 */
export function convertBlocks(
  options: Readonly<{
    content: readonly GenericBlock[];
    context: BlockContext;
    onFilterFound?: (block: GenericBlock) => void;
    onChartConverted?: (source: GenericBlock, block: DataPageDocument.GadgetBlock) => void;
  }>,
): { blocks: DataPageDocument.Block[]; changes: ConversionChange[] } {
  const { content, context, onFilterFound, onChartConverted } = options;
  const { ids, isInsideColumn } = context;
  const changes: ConversionChange[] = [];
  const savedIds = new Set<string>();
  _collectSavedIds(content, savedIds);

  const getUniqueSuffix = (base: string, suffix = 2): string => {
    const id = `${base}--${suffix}`;
    return ids.has(id) || savedIds.has(id)
      ? getUniqueSuffix(base, suffix + 1)
      : id;
  };
  const claimId = (options: {
    preferred: string;
    previousBlockType?: string;
    isGenerated?: true;
  }): string => {
    const { preferred, previousBlockType, isGenerated } = options;
    const base = preferred || "block";
    const canUseBase =
      !ids.has(base) &&
      (!(isGenerated || preferred === "") || !savedIds.has(base));
    const id = canUseBase ? base : getUniqueSuffix(base);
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

  const convertChildren = (options: {
    content: readonly GenericBlock[];
    isInsideColumn: boolean;
  }): DataPageDocument.Block[] => {
    return options.content.flatMap((block): DataPageDocument.Block[] => {
      const layout = getBlockLayout(block);
      const getId = () => claimId({
        preferred: block.props.id,
        previousBlockType: block.type,
      });
      if (layout) {
        return convertLayoutBlock({
          block,
          layout,
          isInsideColumn: options.isInsideColumn,
          getId,
          makeId: (id) => claimId({ preferred: id, isGenerated: true }),
          convertChildren,
          changes,
        });
      }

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
          const converted = convertGadgetBlock({ block, getId });
          changes.push(...converted.changes);
          if (converted.block?.kind === "chart") {
            onChartConverted?.(block, converted.block);
          }
          return converted.block === undefined ? [] : [converted.block];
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
    });
  };

  return { blocks: convertChildren({ content, isInsideColumn }), changes };
}
