import { uuidType } from "$/lib/zodHelpers";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { DataVizFilters } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import { DEFAULT_MAP_PBLOCK_SETTINGS } from "@/views/DashboardApp/AvaPage/pblocks/MapPBlock/parseMapPBlockSettings/parseMapPBlockSettings";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

type PuckContentItem = AvaPageData["content"][number];

const CARD_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function createBlockId(type: string): string {
  return `${type}-${crypto.randomUUID()}`;
}

/**
 * Derives a deterministic, collision-safe Puck block ID for a confirmed Map
 * card so retries and concurrent confirmations do not duplicate blocks.
 * Returns undefined when `cardId` is empty or malformed.
 */
export function makeMapBlockIdFromCardId(cardId: string): string | undefined {
  const trimmed = cardId.trim();
  if (!CARD_ID_PATTERN.test(trimmed)) {
    return undefined;
  }
  return `Map-card-${trimmed}`;
}

/**
 * Builds one Map Puck item with a caller-supplied stable block ID, used by
 * confirmed dashboard cards so retries stay idempotent.
 */
export function buildPendingMapBlock(
  options: Readonly<{ mapId: string; blockId: string }>,
): PuckContentItem {
  return {
    type: "Map",
    props: {
      ...DEFAULT_MAP_PBLOCK_SETTINGS,
      id: options.blockId,
      mapId: uuidType<AvaMap.Id>().parse(options.mapId),
    },
  };
}

function buildDataVizItem(
  block: Extract<ChatGeneratedDashboardBlock, { kind: "DataViz" }>,
): PuckContentItem {
  const id = createBlockId("DataViz");
  return {
    type: "DataViz",
    props: {
      id,
      columnBindingVersion: 1,
      columnBindings: { version: 1, scopeKey: id, sqlKey: "", columns: [] },
      globalFilterTargets: {},
      nlQuery: {
        prompt: block.prompt,
        rawSql: block.sql,
        generations: [
          {
            prompt: block.prompt,
            rawSql: block.sql,
          },
        ],
      },
      vizType: block.vizType,
      vizConfig: AvaVizConfigs.makeEmptyConfig(block.vizType),
      globalFilterSubscription: DataVizFilters.defaultGlobalFilterSubscription,
      localFilters: [],
    },
  };
}

function _buildTypographyBlock(
  block: Extract<
    ChatGeneratedDashboardBlock,
    { kind: "HeadingBlock" | "ParagraphBlock" | "QuoteBlock" | "DividerBlock" }
  >,
): PuckContentItem {
  switch (block.kind) {
    case "HeadingBlock":
      return {
        type: "HeadingBlock",
        props: {
          id: createBlockId("HeadingBlock"),
          text: block.text,
          level: block.level ?? 2,
          align: block.align ?? "left",
        },
      };
    case "ParagraphBlock":
      return {
        type: "ParagraphBlock",
        props: {
          id: createBlockId("ParagraphBlock"),
          text: block.text,
          align: block.align ?? "left",
        },
      };
    case "QuoteBlock":
      return {
        type: "QuoteBlock",
        props: {
          id: createBlockId("QuoteBlock"),
          quote: block.quote,
          cite: block.cite ?? "",
        },
      };
    case "DividerBlock":
      return {
        type: "DividerBlock",
        props: { id: createBlockId("DividerBlock") },
      };
  }
}

function _buildContentBlock(
  block: Extract<
    ChatGeneratedDashboardBlock,
    { kind: "CalloutBlock" | "ListBlock" | "CodeBlock" }
  >,
): PuckContentItem {
  switch (block.kind) {
    case "CalloutBlock":
      return {
        type: "CalloutBlock",
        props: {
          id: createBlockId("CalloutBlock"),
          title: block.title,
          body: block.body,
          tone: block.tone ?? "neutral",
        },
      };
    case "ListBlock":
      return {
        type: "ListBlock",
        props: {
          id: createBlockId("ListBlock"),
          type: block.listType ?? "unordered",
          items: block.items.map((text) => {
            return { text };
          }),
        },
      };
    case "CodeBlock":
      return {
        type: "CodeBlock",
        props: {
          id: createBlockId("CodeBlock"),
          code: block.code,
          language: block.language ?? "",
        },
      };
  }
}

function _buildTableOrCardBlock(
  block: Extract<ChatGeneratedDashboardBlock, { kind: "TableBlock" | "Card" }>,
): PuckContentItem {
  if (block.kind === "TableBlock") {
    return {
      type: "TableBlock",
      props: {
        id: createBlockId("TableBlock"),
        data: block.data,
        delimiter: block.delimiter ?? "comma",
        hasHeader: block.hasHeader ?? true,
      },
    };
  }
  return {
    type: "Card",
    props: { id: createBlockId("Card"), title: block.title, content: [] },
  };
}

/**
 * Convert a chat-generated dashboard block into a Puck content item ready to
 * append to `AvaPageData.content`.
 */
export function buildPendingDashboardBlock(
  block: ChatGeneratedDashboardBlock,
): PuckContentItem {
  switch (block.kind) {
    case "DataViz":
      return buildDataVizItem(block);
    case "HeadingBlock":
    case "ParagraphBlock":
    case "QuoteBlock":
    case "DividerBlock":
      return _buildTypographyBlock(block);
    case "CalloutBlock":
    case "ListBlock":
    case "CodeBlock":
      return _buildContentBlock(block);
    case "TableBlock":
    case "Card":
      return _buildTableOrCardBlock(block);
    case "Map":
      return buildPendingMapBlock({
        mapId: block.mapId,
        blockId: createBlockId("Map"),
      });
    default: {
      const _exhaustive: never = block;
      return _exhaustive;
    }
  }
}
