import {
  MAX_ATTACHED_GADGETS,
  MAX_DESCRIBED_MENTIONS,
  MAX_GADGET_BLOCK_TILES,
} from "$/agent/mentions/AgentGadgetContext.ts";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken.ts";
import { redactBlockSql } from "$/agent/pageContext/agentBlockText.ts";
import { MAX_PAGE_TILES } from "$/agent/pageContext/AgentPageContext.ts";
import { redactAgentPageContext } from "$/agent/pageContext/buildAgentPageContextBlock.ts";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext.ts";
import type {
  AgentPageContext,
  AgentPageTile,
} from "$/agent/pageContext/AgentPageContext.ts";
import type { RedactedPageContext } from "$/agent/pageContext/buildAgentPageContextBlock.ts";

/** Redacts or masks sensitive text while building turn context blocks. */
export type HideText = (text: string) => string;

/**
 * A gadget with only the charts a block lists. A chart left out by the
 * tile budget has empty SQL; charts past 12 on a dashboard are counted.
 */
export type ListedGadget = AgentGadgetContext & { hiddenTileCount?: number };

/** Why a mention is one short line instead of a description. */
export type MentionPointer = "attached" | "page" | "not_described";

/** A mention as it will be drawn in the mentioned block. */
export type PlannedMention =
  | { kind: "described"; context: ListedGadget }
  | { kind: "pointer"; context: AgentGadgetContext; pointer: MentionPointer };

/** What each block holds before rendering. */
export type PlannedBlocks = {
  page?: RedactedPageContext;
  attached: readonly ListedGadget[];
  mentioned: readonly PlannedMention[];
};

/** The turn's gadgets and page with every piece of their SQL redacted. */
export type RedactedInputs = {
  page?: RedactedPageContext;
  attached: readonly AgentGadgetContext[];
  mentioned: readonly AgentGadgetContext[];
};

type BudgetedItem<Item> = { item: Item; sqlTileCount: number };

/**
 * One dashboard chart, keeping its SQL while the budget lasts. A chart with
 * no SQL costs nothing.
 */
function _listAgentPageTile(
  tile: AgentPageTile,
  remaining: number,
): BudgetedItem<AgentPageTile> {
  if (tile.sql === "") {
    return { item: tile, sqlTileCount: 0 };
  }
  return remaining > 0
    ? { item: tile, sqlTileCount: 1 }
    : { item: { ...tile, sql: "" }, sqlTileCount: 0 };
}

/** Lists each item's charts in order, spending one shared tile budget. */
function _spendTileBudget<Item, Listed>({
  items,
  remaining,
  list,
}: {
  items: readonly Item[];
  remaining: number;
  list: (item: Item, remaining: number) => BudgetedItem<Listed>;
}): { items: Listed[]; remaining: number } {
  return items.reduce<{ items: Listed[]; remaining: number }>(
    (spent, item) => {
      const budgeted = list(item, spent.remaining);
      return {
        items: [...spent.items, budgeted.item],
        remaining: spent.remaining - budgeted.sqlTileCount,
      };
    },
    { items: [], remaining },
  );
}

/**
 * A gadget cut to the charts a block lists: 12 per dashboard, and the
 * first `remaining` of those with SQL keep it. The rest keep their titles.
 * Charts with no SQL never spend the budget.
 */
function _listTiles(
  context: AgentGadgetContext,
  remaining: number,
): BudgetedItem<ListedGadget> {
  if (context.kind === "dashboard_tile") {
    if (context.tile.sql === "") {
      return { item: context, sqlTileCount: 0 };
    }
    const hasSql = remaining > 0;
    return {
      item: hasSql
        ? context
        : { ...context, tile: { ...context.tile, sql: "" } },
      sqlTileCount: hasSql ? 1 : 0,
    };
  }
  if (context.kind !== "dashboard") {
    return { item: context, sqlTileCount: 0 };
  }
  const listed = _spendTileBudget({
    items: context.tiles.slice(0, MAX_PAGE_TILES),
    remaining,
    list: _listAgentPageTile,
  });
  return {
    item: {
      ...context,
      tiles: listed.items,
      hiddenTileCount: Math.max(context.tiles.length - MAX_PAGE_TILES, 0),
    },
    sqlTileCount: remaining - listed.remaining,
  };
}

/**
 * Each mention as a description or a pointer: to the tray when it is
 * attached, to the page when it is the page's dashboard, and "not
 * described" once five mentions are described. Pointers to the tray or the
 * page do not count toward the five.
 */
function _planMentions({
  mentioned,
  attached,
  page,
}: {
  mentioned: readonly AgentGadgetContext[];
  attached: readonly AgentGadgetContext[];
  page: RedactedPageContext | undefined;
}): PlannedMention[] {
  const attachedKeys = new Set(
    attached.map((context) => {
      return ChatMentionToken.buildRefKey(context.ref);
    }),
  );
  const planned = mentioned.map((context): PlannedMention => {
    if (attachedKeys.has(ChatMentionToken.buildRefKey(context.ref))) {
      return { kind: "pointer", context, pointer: "attached" };
    }
    return context.kind === "dashboard" &&
      page?.dashboard?.id === context.ref.gadgetId
      ? { kind: "pointer", context, pointer: "page" }
      : { kind: "described", context };
  });
  return _capDescribedMentions(planned);
}

/** Only described mentions spend the cap; the sixth becomes a pointer. */
function _capDescribedMentions(
  planned: readonly PlannedMention[],
): PlannedMention[] {
  return planned.reduce<{ items: PlannedMention[]; describedCount: number }>(
    (counted, item) => {
      if (item.kind === "pointer") {
        return { ...counted, items: [...counted.items, item] };
      }
      const isDescribed = counted.describedCount < MAX_DESCRIBED_MENTIONS;
      return {
        items: [
          ...counted.items,
          isDescribed
            ? item
            : {
                kind: "pointer",
                context: item.context,
                pointer: "not_described",
              },
        ],
        describedCount: counted.describedCount + (isDescribed ? 1 : 0),
      };
    },
    { items: [], describedCount: 0 },
  ).items;
}

/** The page with SQL kept for only the first `budget` of its charts. */
function _budgetPage({
  page,
  budget,
}: {
  page: RedactedPageContext | undefined;
  budget: number;
}): { page: RedactedPageContext | undefined; remaining: number } {
  if (!page?.dashboard) {
    return { page, remaining: budget };
  }
  const listed = _spendTileBudget({
    items: page.dashboard.tiles,
    remaining: budget,
    list: _listAgentPageTile,
  });
  return {
    page: { ...page, dashboard: { ...page.dashboard, tiles: listed.items } },
    remaining: listed.remaining,
  };
}

/** The gadget with every chart's SQL redacted. Empty SQL is skipped. */
function _redactGadgetSql({
  context,
  redactSql,
}: {
  context: AgentGadgetContext;
  redactSql: HideText | undefined;
}): AgentGadgetContext {
  const redact = (sql: string): string => {
    return sql === "" ? "" : redactBlockSql(sql, redactSql);
  };
  if (context.kind === "dashboard") {
    return {
      ...context,
      tiles: context.tiles.map((tile) => {
        return { ...tile, sql: redact(tile.sql) };
      }),
    };
  }
  return context.kind === "dashboard_tile"
    ? { ...context, tile: { ...context.tile, sql: redact(context.tile.sql) } }
    : context;
}

/**
 * Every piece of SQL of every gadget whose name or title the blocks may
 * send, redacted: the page's charts past 12, every attached and mentioned
 * gadget's charts, and the SQL of mentions that become pointers or charts a
 * cap leaves out. Called by `buildAgentContextBlocks` before masking names.
 */
export function redactAgentContextInputs(
  options: Readonly<{
    page?: AgentPageContext;
    attached: readonly AgentGadgetContext[];
    mentioned: readonly AgentGadgetContext[];
    redactSql?: HideText;
  }>,
): RedactedInputs {
  const redact = (context: AgentGadgetContext): AgentGadgetContext => {
    return _redactGadgetSql({ context, redactSql: options.redactSql });
  };
  return {
    page: options.page
      ? redactAgentPageContext(options.page, options.redactSql)
      : undefined,
    attached: options.attached.slice(0, MAX_ATTACHED_GADGETS).map(redact),
    mentioned: options.mentioned.map(redact),
  };
}

/**
 * The turn's redacted gadgets cut to the caps: 5 described mentions and 24
 * charts with SQL across the attached and described mentions, or
 * `maxSqlTiles` charts across the page too when set. Called by
 * `buildAgentContextBlocks`.
 */
export function planAgentContextBlocks(
  inputs: Readonly<RedactedInputs>,
  maxSqlTiles?: number,
): PlannedBlocks {
  const budgeted =
    maxSqlTiles === undefined
      ? { page: inputs.page, remaining: MAX_GADGET_BLOCK_TILES }
      : _budgetPage({ page: inputs.page, budget: maxSqlTiles });
  const attached = _spendTileBudget({
    items: inputs.attached,
    remaining: budgeted.remaining,
    list: _listTiles,
  });
  const mentioned = _spendTileBudget({
    items: _planMentions({
      mentioned: inputs.mentioned,
      attached: attached.items,
      page: inputs.page,
    }),
    remaining: attached.remaining,
    list: (item, remaining): BudgetedItem<PlannedMention> => {
      if (item.kind === "pointer") {
        return { item, sqlTileCount: 0 };
      }
      const listed = _listTiles(item.context, remaining);
      return { ...listed, item: { ...item, context: listed.item } };
    },
  });
  return {
    page: budgeted.page,
    attached: attached.items,
    mentioned: mentioned.items,
  };
}
