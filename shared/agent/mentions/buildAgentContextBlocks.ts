import { REDACTED_DASHBOARD_NAME } from "$/agent/dashboardBlocks/dashboardCardLine.ts";
import {
  getAgentGadgetName,
  getUnavailableGadgetName,
} from "$/agent/mentions/AgentGadgetContext.ts";
import {
  describeAgentGadget,
  formatMentionPointerText,
} from "$/agent/mentions/buildAgentContextBlocks/describeAgentGadget.ts";
import {
  planAgentContextBlocks,
  redactAgentContextInputs,
} from "$/agent/mentions/buildAgentContextBlocks/planAgentContextBlocks.ts";
import {
  formatTileTitle,
  quoteBlockText,
} from "$/agent/pageContext/agentBlockText.ts";
import { renderAgentPageContextBlock } from "$/agent/pageContext/buildAgentPageContextBlock.ts";
import type { DashboardInventory } from "$/agent/dashboardBlocks/DashboardInventory.ts";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext.ts";
import type {
  HideText,
  ListedGadget,
  PlannedMention,
} from "$/agent/mentions/buildAgentContextBlocks/planAgentContextBlocks.ts";
import type { BlockRenderOptions } from "$/agent/pageContext/agentBlockText.ts";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext.ts";
import type { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias.ts";

/**
 * The blocks that start an agent turn, each left out when empty. Built by
 * `buildAgentContextBlocks` and joined into the turn's text by
 * `buildAgentTurnText`.
 */
export type AgentContextBlocks = {
  pageBlock?: string;
  attachedBlock?: string;
  mentionedBlock?: string;
};

/** The inputs of one turn's blocks. */
type ContextBlockOptions = {
  page?: AgentPageContext;
  attached: readonly AgentGadgetContext[];
  mentioned: readonly AgentGadgetContext[];
  aliases: readonly SqlTableAlias.T[];
  isSensitive?: (text: string) => boolean;
  redactSql?: HideText;
  maskText?: HideText;
  /**
   * Charts that keep their SQL across the page, attached, and mentioned
   * blocks, the page's first. Unset keeps the usual caps: every listed page
   * chart, and 24 across attached and mentioned gadgets. The offline model's
   * small context window sets it.
   */
  maxSqlTiles?: number;
  /**
   * Optional hook invoked once after SQL redaction and before page rendering
   * to attach a per-turn dashboard structural inventory in a single pass.
   */
  getPageInventory?: () => DashboardInventory | undefined;
};

function _attachedBlock({
  attached,
  render,
}: {
  attached: readonly ListedGadget[];
  render: BlockRenderOptions;
}): string | undefined {
  if (attached.length === 0) {
    return undefined;
  }
  const lines = attached.flatMap((context, index) => {
    const [first = "", ...nested] = describeAgentGadget(context, render);
    return [`${index + 1}. ${first}`, ...nested];
  });
  return [
    "<attached>",
    "Pinned by the user for this whole chat:",
    ...lines,
    "</attached>",
  ].join("\n");
}

function _mentionedBlock({
  planned,
  render,
}: {
  planned: readonly PlannedMention[];
  render: BlockRenderOptions;
}): string | undefined {
  if (planned.length === 0) {
    return undefined;
  }
  const lines = planned.flatMap((item) => {
    const modelName = buildAgentGadgetModelName(item.context, render);
    const name = `@${quoteBlockText(modelName)}`;
    if (item.kind === "pointer") {
      return [`${name}: ${formatMentionPointerText(item, render)}`];
    }
    const [first = "", ...nested] = describeAgentGadget(item.context, render);
    return [`${name}: ${first}`, ...nested];
  });
  return [
    "<mentioned>",
    "What each @ in the message refers to:",
    ...lines,
    "</mentioned>",
  ].join("\n");
}

function _withoutUndefined(blocks: AgentContextBlocks): AgentContextBlocks {
  return Object.fromEntries(
    Object.entries(blocks).filter(([, block]) => {
      return block !== undefined;
    }),
  );
}

/**
 * How the agent's model hears a gadget's name, in the blocks and in the
 * message's `@"Name"`: a tile title that looks personal becomes "Untitled
 * chart", an unavailable gadget keeps its fixed type phrase, and every
 * other name is masked with the conversation's vault. Call it only after
 * every piece of SQL in the turn is redacted, for example once
 * `buildAgentContextBlocks` has built the turn's blocks.
 */
export function buildAgentGadgetModelName(
  context: AgentGadgetContext,
  options: Readonly<{
    isSensitive?: (text: string) => boolean;
    mask: HideText;
  }>,
): string {
  switch (context.kind) {
    case "dashboard_tile":
      return formatTileTitle(context.tile.title, { aliases: [], ...options });
    case "dashboard": {
      const name = getAgentGadgetName(context);
      const masked = options.mask(name);
      const spaced = name.replaceAll("_", " ");
      const missedByUnderscore =
        masked === name && options.mask(spaced) !== spaced;
      if (
        missedByUnderscore ||
        options.isSensitive?.(masked) ||
        options.isSensitive?.(masked.replaceAll("_", " "))
      ) {
        return REDACTED_DASHBOARD_NAME;
      }
      return masked;
    }
    case "unavailable":
      // Fixed model-facing text, never masked, so the `@` name matches the
      // entry's description.
      return getUnavailableGadgetName(context.ref);
    default:
      return options.mask(getAgentGadgetName(context));
  }
}

/**
 * The blocks that start an agent turn: the current page, the gadgets the
 * user attached to the chat, and what this message's `@` mentions refer
 * to. Every piece of SQL in all three is redacted with `redactSql` before
 * any name, title, or column is masked with `maskText`, so a value one
 * chart filters on is hidden in every title, wherever that title appears.
 * SQL a cap leaves out is redacted too but never sent, so a value only that
 * SQL filters on is still hidden in its gadget's name and titles.
 */
export function buildAgentContextBlocks(
  options: Readonly<ContextBlockOptions>,
): AgentContextBlocks {
  // Caps: 5 attached, 5 described mentions, 12 charts per dashboard, and 24
  // charts with SQL across the attached and described mentions, and
  // `maxSqlTiles` across all three when set. A mention
  // of the page's dashboard or of an attached gadget is one pointer line
  // and does not count toward the 5 described mentions.
  // Every redaction happens here, before anything below masks a name.
  const redacted = planAgentContextBlocks(
    redactAgentContextInputs(options),
    options.maxSqlTiles,
  );
  const inventory = options.getPageInventory?.();
  const pageWithInventory =
    redacted.page?.dashboard && inventory
      ? {
          ...redacted.page,
          dashboard: { ...redacted.page.dashboard, inventory },
        }
      : redacted.page;
  const render: BlockRenderOptions = {
    aliases: options.aliases,
    isSensitive: options.isSensitive,
    mask:
      options.maskText ??
      ((text) => {
        return text;
      }),
  };
  return _withoutUndefined({
    pageBlock: pageWithInventory
      ? renderAgentPageContextBlock(pageWithInventory, render)
      : undefined,
    attachedBlock: _attachedBlock({ attached: redacted.attached, render }),
    mentionedBlock: _mentionedBlock({ planned: redacted.mentioned, render }),
  });
}
