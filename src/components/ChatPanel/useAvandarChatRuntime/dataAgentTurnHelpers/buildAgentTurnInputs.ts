import { getAgentGadgetName } from "$/agent/mentions/AgentGadgetContext";
import {
  buildAgentContextBlocks,
  buildAgentGadgetModelName,
} from "$/agent/mentions/buildAgentContextBlocks";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { omitEmptyPageBlock } from "$/agent/pageContext/omitEmptyPageBlock/omitEmptyPageBlock";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { createAgentPageNameLoader } from "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/agentPageNameLoader";
import * as agentPageContextModule from "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/createAgentPageContext";
import { parseAgentPageRoute } from "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/parseAgentPageRoute";
import {
  buildDashboardCardInputs,
  buildTurnDashboardInventory,
  createHostedDashboardNameMasker,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/attachDashboardInventory";
import { getLastQuestionFromMessages } from "@/components/ChatPanel/useAvandarChatRuntime/getLastQuestionFromMessages/getLastQuestionFromMessages";
import { isPersonalDataText } from "@/components/privacy/privacy-helpers/detectPii/detectPii";
import { OFFLINE_SQL_TILE_BUDGET } from "@/lib/agent/dataAgent/offline/offlineContextBudget";
import { isPersonalColumnName } from "@/lib/agent/dataAgent/pagePrivacy/isPersonalColumnName";
import { hideEarlierDashboardRefs } from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext";
import type { AgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AgentLocalDashboardData } from "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/createAgentPageContext";
import type {
  AgentTurnGadgetContext,
  DataAgentConversation,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { AgentTurnInputs } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import type { SqlLiteralDetectors } from "@/lib/agent/dataAgent/pagePrivacy/findSensitiveSqlLiterals";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

/** The page state the adapter has when a turn starts. */
export type AgentPageInputs = {
  pathname: string;
  chatPageContext: ChatPageContext.T;
  dashboardEditorState: DashboardEditorAppState;
};

/**
 * What counts as personal in page SQL: values that go with a column whose
 * name looks personal or that is none of the datasets' columns (an alias
 * may stand for a personal one), and values that look personal on their
 * own.
 */
function _createPageSqlDetectors(
  datasets: readonly DataAgentDataset[],
): SqlLiteralDetectors {
  return {
    isSensitiveColumn: isPersonalColumnName,
    isSensitiveValue: isPersonalDataText,
    knownColumnNames: new Set(
      datasets.flatMap((dataset) => {
        return dataset.columns.map((column) => {
          return column.name.toLowerCase();
        });
      }),
    ),
  };
}

/**
 * What is on screen for this turn, read for the agent's blocks along with
 * device-local top-level dashboard data for anchor mapping.
 */
export async function readAgentPageContextWithLocalDashboard(
  page: Readonly<AgentPageInputs>,
  datasets: readonly DataAgentDataset[],
  workspaceId: Workspace.Id,
): Promise<{
  pageContext: AgentPageContext;
  localDashboard?: AgentLocalDashboardData;
}> {
  try {
    const loader = createAgentPageNameLoader(workspaceId);
    const readWithLocal =
      "createAgentPageContextWithLocalDashboard" in agentPageContextModule
        ? agentPageContextModule.createAgentPageContextWithLocalDashboard
        : undefined;
    if (typeof readWithLocal === "function") {
      return await readWithLocal({ ...page, datasets, loader });
    }
    return {
      pageContext: await agentPageContextModule.createAgentPageContext({
        ...page,
        datasets,
        loader,
      }),
    };
  } catch {
    return { pageContext: { app: parseAgentPageRoute(page.pathname).app } };
  }
}

/**
 * What is on screen for this turn, read for the agent's blocks. When
 * reading the page fails, the route still names the page, so results keep
 * going where the user is looking.
 */
export async function readAgentPageContext(
  page: Readonly<AgentPageInputs>,
  datasets: readonly DataAgentDataset[],
  workspaceId: Workspace.Id,
): Promise<AgentPageContext> {
  const { pageContext } = await readAgentPageContextWithLocalDashboard(
    page,
    datasets,
    workspaceId,
  );
  return pageContext;
}

/** A ref's loaded context, or `unavailable` when it was not loaded. */
function _contextOf(options: {
  gadgetContext: AgentTurnGadgetContext | undefined;
  ref: Gadget.Ref;
}): AgentGadgetContext {
  const { gadgetContext, ref } = options;
  return (
    gadgetContext?.contexts?.get(ChatMentionToken.buildRefKey(ref)) ?? {
      kind: "unavailable",
      ref,
    }
  );
}

type TurnInputsOptions = {
  conversation: DataAgentConversation;
  datasets: readonly DataAgentDataset[];
  pageContext: AgentPageContext | undefined;
  localDashboard?: AgentLocalDashboardData;
  isNewConversation?: boolean;
  turn: Readonly<DataAgentTurnOptions>;
  /**
   * `hosted` redacts SQL and masks names through the conversation's vault
   * for a model off the device. `device` sends real values and names, as an
   * offline model may read them, with SQL for at most three charts.
   */
  privacy: "hosted" | "device";
};

/** The SQL a gadget's charts filter with, empty strings left out. */
function _gadgetSql(context: AgentGadgetContext | undefined): string[] {
  switch (context?.kind) {
    case "dashboard":
      return context.tiles
        .map((tile) => {
          return tile.sql;
        })
        .filter(Boolean);
    case "dashboard_tile":
      return [context.tile.sql].filter(Boolean);
    default:
      return [];
  }
}

/**
 * Redacts the SQL of gadgets only earlier user messages mention. No block
 * shows it, but the recap names those gadgets, so the vault must hold the
 * values it filters on before any name is masked.
 */
function _redactEarlierMentionSql(options: {
  turn: Readonly<DataAgentTurnOptions>;
  question: string;
  redactSql: (sql: string) => void;
}): void {
  const { turn, question, redactSql } = options;
  const contexts = turn.gadgetContext?.contexts;
  const questionKeys = new Set(
    ChatMentionToken.refsFromText(question).map(ChatMentionToken.buildRefKey),
  );
  turn.apiMessages
    .flatMap((message) => {
      return message.role === "user"
        ? ChatMentionToken.refsFromText(message.content)
        : [];
    })
    .map(ChatMentionToken.buildRefKey)
    .filter((key) => {
      return !questionKeys.has(key);
    })
    .forEach((key) => {
      _gadgetSql(contexts?.get(key)).forEach(redactSql);
    });
}

/**
 * The blocks with the page block left out when it is the empty Data
 * Explorer's and the model has not been told of anything else on screen.
 */
function _leaveOutEmptyPageBlock(options: {
  blocks: AgentContextBlocks;
  previousPageBlock: string | undefined;
}): AgentContextBlocks {
  const { pageBlock, ...otherBlocks } = options.blocks;
  const kept = omitEmptyPageBlock({
    pageBlock,
    previousPageBlock: options.previousPageBlock,
  });
  return kept === undefined ? otherBlocks : { ...otherBlocks, pageBlock: kept };
}

/**
 * The page, attached, and mentioned blocks in one redaction pass through
 * the conversation's vault. Mentions come from the message being answered.
 * Nothing is attached or mentioned when the gadgets failed to load. The SQL
 * of gadgets earlier messages mention is redacted first, so their recap
 * names are masked too. A device turn sends no page block for a Data
 * Explorer that shows nothing, since a small offline model cannot use it.
 */
type BuildBlocksOptions = Readonly<
  TurnInputsOptions & {
    nameOf: (ref: Gadget.Ref) => string;
    formatDashboardName?: (input: {
      dashboardId?: string;
      name: string;
    }) => string;
  }
>;

function _buildBlocks(
  options: BuildBlocksOptions,
): { blocks: AgentContextBlocks; hasFreshInventory: boolean } {
  const { gadgetContext } = options.turn;
  const { sqlVault } = options.conversation;
  const isHosted = options.privacy === "hosted";
  const detectors = _createPageSqlDetectors(options.datasets);
  const isLoaded = gadgetContext?.contexts !== undefined;
  const question = getLastQuestionFromMessages(options.turn.apiMessages);
  const toContext = (ref: Gadget.Ref): AgentGadgetContext => {
    return _contextOf({ gadgetContext, ref });
  };
  const redactSql = (sql: string): string => {
    return sqlVault.redact(sql, detectors);
  };
  if (isHosted) {
    _redactEarlierMentionSql({ turn: options.turn, question, redactSql });
  }
  let hasFreshInventory = false;
  const blocks = buildAgentContextBlocks({
    page: options.pageContext,
    attached: isLoaded ? gadgetContext.attachedRefs.map(toContext) : [],
    mentioned: isLoaded
      ? ChatMentionToken.refsFromText(question).map(toContext)
      : [],
    aliases: SqlTableAlias.fromSchema({ datasets: options.datasets }),
    isSensitive: isHosted ? isPersonalDataText : undefined,
    redactSql: isHosted ? redactSql : undefined,
    maskText: isHosted ? sqlVault.maskText : undefined,
    formatDashboardName: isHosted ? options.formatDashboardName : undefined,
    maxSqlTiles: isHosted ? undefined : OFFLINE_SQL_TILE_BUDGET,
    getPageInventory: () => {
      const inventory = buildTurnDashboardInventory(options);
      hasFreshInventory = inventory !== undefined;
      return inventory;
    },
  });
  const finalBlocks = isHosted
    ? blocks
    : _leaveOutEmptyPageBlock({
        blocks,
        previousPageBlock: options.conversation.lastPageBlock,
      });
  return { blocks: finalBlocks, hasFreshInventory };
}

function _keepText(text: string): string {
  return text;
}

/**
 * The turn's blocks, the mention names, and the lines about dashboard cards
 * the user resolved since the agent last heard. A `hosted` turn masks every
 * name with the conversation's vault after every block's SQL is redacted. A
 * `device` turn keeps real names. When the gadgets failed to load, a
 * non-empty tray's attached block repeats last turn's, so the model reads
 * "unchanged", and every mention is named as unavailable.
 */
function _buildNameOf(options: {
  gadgetContext: AgentTurnGadgetContext | undefined;
  isHosted: boolean;
  mask: (text: string) => string;
  formatDashboardName?: (input: {
    dashboardId?: string;
    name: string;
  }) => string;
}): (ref: Gadget.Ref) => string {
  const { gadgetContext, isHosted, mask, formatDashboardName } = options;
  return (ref) => {
    const context = _contextOf({ gadgetContext, ref });
    return isHosted
      ? buildAgentGadgetModelName(context, {
          isSensitive: isPersonalDataText,
          mask,
          formatDashboardName,
        })
      : getAgentGadgetName(context);
  };
}

function _isTrayUnknown(
  gadgetContext: AgentTurnGadgetContext | undefined,
): boolean {
  return (
    Boolean(gadgetContext && !gadgetContext.contexts) &&
    (gadgetContext?.attachedRefs.length ?? 0) > 0
  );
}

/** Builds turn blocks, mention names, dashboard inventory, and card lines. */
export function buildAgentTurnInputs(
  options: Readonly<TurnInputsOptions>,
): AgentTurnInputs {
  const { conversation, turn } = options;
  const isHosted = options.privacy === "hosted";
  const vaultMask = isHosted ? conversation.sqlVault.maskText : _keepText;
  const hostedMasker = isHosted
    ? createHostedDashboardNameMasker({ conversation, mask: vaultMask })
    : undefined;
  const formatDashboardName = hostedMasker?.formatDashboardName;
  const mask = hostedMasker?.maskTextWithAliases ?? _keepText;
  const nameOf = _buildNameOf({
    gadgetContext: turn.gadgetContext,
    isHosted,
    mask: vaultMask,
    formatDashboardName,
  });
  const historyNameOf = _buildNameOf({
    gadgetContext: turn.gadgetContext,
    isHosted,
    mask: vaultMask,
    formatDashboardName: hostedMasker?.formatDashboardHistoryName,
  });
  const { blocks, hasFreshInventory } = _buildBlocks({
    ...options,
    nameOf,
    formatDashboardName,
  });
  if (isHosted && turn.titleMaskRef) {
    turn.titleMaskRef.current = mask;
  }
  const finalBlocks = _isTrayUnknown(turn.gadgetContext)
    ? { ...blocks, attachedBlock: conversation.lastAttachedBlock }
    : blocks;
  return {
    blocks: finalBlocks,
    hasFreshInventory,
    nameOf,
    historyNameOf,
    maskAssistantText: mask,
    ...(hostedMasker ? {
      unmaskReplyText: (text: string) => {
        const restored = hostedMasker.resolveDashboardAliasText(conversation.sqlVault.unmaskText(text));
        return hideEarlierDashboardRefs(restored.text).replaceAll("[earlier dashboard]", "[dashboard]");
      },
    } : {}),
    ...buildDashboardCardInputs({
      turn,
      isHosted,
      mask: vaultMask,
      formatDashboardName,
    }),
  };
}
