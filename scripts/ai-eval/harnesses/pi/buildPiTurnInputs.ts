import { getAgentGadgetName } from "$/agent/mentions/AgentGadgetContext";
import {
  buildAgentContextBlocks,
  buildAgentGadgetModelName,
} from "$/agent/mentions/buildAgentContextBlocks";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { isPersonalDataText } from "@/components/privacy/privacy-helpers/detectPii/detectPii";
import { OFFLINE_SQL_TILE_BUDGET } from "@/lib/agent/dataAgent/offline/offlineContextBudget";
import { isPersonalColumnName } from "@/lib/agent/dataAgent/pagePrivacy/isPersonalColumnName";
import { COVID_DATASETS } from "../../covid/covidWorkspace";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext";
import type { AgentContextBlocks } from "$/agent/mentions/buildAgentContextBlocks";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { EvalQuestion } from "../../EvalQuestion";
import type { SqlLiteralDetectors } from "@/lib/agent/dataAgent/pagePrivacy/findSensitiveSqlLiterals";
import type { SqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";

/** Every COVID dataset column name, lowercased, for the page SQL check. */
const COVID_COLUMN_NAMES: ReadonlySet<string> = new Set(
  COVID_DATASETS.flatMap((dataset) => {
    return dataset.columns.map((column) => {
      return column.name.toLowerCase();
    });
  }),
);

/**
 * How a conversation's page context reaches the model. `hosted` redacts SQL
 * and masks names. `device` keeps real names and SQL, capped at three charts.
 */
export type PiConversationPrivacy = "hosted" | "device";

/** One turn's context blocks, and how a mention token is named. */
export type TurnInputs = {
  blocks: AgentContextBlocks;
  nameOf: (ref: Gadget.Ref) => string;
};

function _createDetectors(question: EvalQuestion): SqlLiteralDetectors {
  const personalColumns = new Set(question.personalColumns ?? []);
  return {
    isSensitiveColumn: (columnName) => {
      return (
        personalColumns.has(columnName) || isPersonalColumnName(columnName)
      );
    },
    isSensitiveValue: isPersonalDataText,
    knownColumnNames: COVID_COLUMN_NAMES,
  };
}

function _createContextLookup(
  question: EvalQuestion,
): (ref: Gadget.Ref) => AgentGadgetContext {
  const known = new Map(
    [...(question.attached ?? []), ...(question.mentions ?? [])].map(
      (context) => {
        return [ChatMentionToken.buildRefKey(context.ref), context] as const;
      },
    ),
  );
  return (ref) => {
    return (
      known.get(ChatMentionToken.buildRefKey(ref)) ?? {
        kind: "unavailable",
        ref,
      }
    );
  };
}

/**
 * Builds one turn's context blocks and mention names as the browser builds
 * them, applying redaction and masking in `hosted` mode and skipping both in
 * `device` mode.
 */
export function buildPiTurnInputs(
  options: Readonly<{
    question: EvalQuestion;
    vault: SqlPlaceholderVault;
    privacy: PiConversationPrivacy;
  }>,
): TurnInputs {
  const { question, vault, privacy } = options;
  const detectors = _createDetectors(question);
  const toContext = _createContextLookup(question);
  const isHosted = privacy === "hosted";
  const blocks = buildAgentContextBlocks({
    page: question.pageContext,
    attached: question.attached ?? [],
    mentioned: ChatMentionToken.refsFromText(question.prompt).map(toContext),
    aliases: SqlTableAlias.fromDatasets(COVID_DATASETS),
    isSensitive: isPersonalDataText,
    redactSql: isHosted
      ? (sql) => {
          return vault.redact(sql, detectors);
        }
      : undefined,
    maskText: isHosted ? vault.maskText : undefined,
    maxSqlTiles: isHosted ? undefined : OFFLINE_SQL_TILE_BUDGET,
  });
  const nameOf = (ref: Gadget.Ref): string => {
    const context = toContext(ref);
    return isHosted
      ? buildAgentGadgetModelName(context, {
          isSensitive: isPersonalDataText,
          mask: vault.maskText,
        })
      : getAgentGadgetName(context);
  };
  return { blocks, nameOf };
}
