import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { DataVizFilters } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

type PuckContentItem = AvaPageData["content"][number];

function createBlockId(options: { type: string; overrideId?: string }): string {
  return options.overrideId ?? `${options.type}-${crypto.randomUUID()}`;
}

function buildDataVizItem(options: {
  block: Extract<ChatGeneratedDashboardBlock, { kind: "DataViz" }>;
  overrideId?: string;
}): PuckContentItem {
  const { block, overrideId } = options;
  const id = createBlockId({ type: "DataViz", overrideId });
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

function _buildTypographyBlock(options: {
  block: Extract<
    ChatGeneratedDashboardBlock,
    { kind: "HeadingBlock" | "ParagraphBlock" | "QuoteBlock" | "DividerBlock" }
  >;
  overrideId?: string;
}): PuckContentItem {
  const { block, overrideId } = options;
  switch (block.kind) {
    case "HeadingBlock":
      return {
        type: "HeadingBlock",
        props: {
          id: createBlockId({ type: "HeadingBlock", overrideId }),
          text: block.text,
          level: block.level ?? 2,
          align: block.align ?? "left",
        },
      };
    case "ParagraphBlock":
      return {
        type: "ParagraphBlock",
        props: {
          id: createBlockId({ type: "ParagraphBlock", overrideId }),
          text: block.text,
          align: block.align ?? "left",
        },
      };
    case "QuoteBlock":
      return {
        type: "QuoteBlock",
        props: {
          id: createBlockId({ type: "QuoteBlock", overrideId }),
          quote: block.quote,
          cite: block.cite ?? "",
        },
      };
    case "DividerBlock":
      return {
        type: "DividerBlock",
        props: { id: createBlockId({ type: "DividerBlock", overrideId }) },
      };
  }
}

function _buildContentBlock(options: {
  block: Extract<
    ChatGeneratedDashboardBlock,
    { kind: "CalloutBlock" | "ListBlock" | "CodeBlock" }
  >;
  overrideId?: string;
}): PuckContentItem {
  const { block, overrideId } = options;
  switch (block.kind) {
    case "CalloutBlock":
      return {
        type: "CalloutBlock",
        props: {
          id: createBlockId({ type: "CalloutBlock", overrideId }),
          title: block.title,
          body: block.body,
          tone: block.tone ?? "neutral",
        },
      };
    case "ListBlock":
      return {
        type: "ListBlock",
        props: {
          id: createBlockId({ type: "ListBlock", overrideId }),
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
          id: createBlockId({ type: "CodeBlock", overrideId }),
          code: block.code,
          language: block.language ?? "",
        },
      };
  }
}

function _buildTableOrCardBlock(options: {
  block: Extract<ChatGeneratedDashboardBlock, { kind: "TableBlock" | "Card" }>;
  overrideId?: string;
}): PuckContentItem {
  const { block, overrideId } = options;
  if (block.kind === "TableBlock") {
    return {
      type: "TableBlock",
      props: {
        id: createBlockId({ type: "TableBlock", overrideId }),
        data: block.data,
        delimiter: block.delimiter ?? "comma",
        hasHeader: block.hasHeader ?? true,
      },
    };
  }
  return {
    type: "Card",
    props: {
      id: createBlockId({ type: "Card", overrideId }),
      title: block.title,
      content: [],
    },
  };
}

/**
 * Convert a chat-generated dashboard block into a Puck content item ready to
 * append to `AvaPageData.content`.
 */
export function buildPendingDashboardBlock(
  block: ChatGeneratedDashboardBlock,
  options?: Readonly<{ id?: string }>,
): PuckContentItem {
  const overrideId = options?.id;
  switch (block.kind) {
    case "DataViz":
      return buildDataVizItem({ block, overrideId });
    case "HeadingBlock":
    case "ParagraphBlock":
    case "QuoteBlock":
    case "DividerBlock":
      return _buildTypographyBlock({ block, overrideId });
    case "CalloutBlock":
    case "ListBlock":
    case "CodeBlock":
      return _buildContentBlock({ block, overrideId });
    case "TableBlock":
    case "Card":
      return _buildTableOrCardBlock({ block, overrideId });
    default: {
      const _exhaustive: never = block;
      return _exhaustive;
    }
  }
}
