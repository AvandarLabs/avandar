import {
  buildAgentContextBlocks,
  buildAgentGadgetModelName,
} from "$/agent/mentions/buildAgentContextBlocks";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { isPersonalDataText } from "@/components/privacy/privacy-helpers/detectPii/detectPii";
import { isPersonalColumnName } from "@/lib/agent/dataAgent/pagePrivacy/isPersonalColumnName";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext";
import type { AgentPageContext } from "$/agent/pageContext/AgentPageContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";

/** Personal SQL available to page privacy tests. */
export const PERSONAL_SQL = `SELECT count(*) FROM t WHERE "patient_name" = 'Jane Doe'`;

/** The turn's blocks and every mention's model name, as the turn sends. */
export function buildTurn(
  options: Readonly<{
    page?: AgentPageContext;
    attached?: readonly AgentGadgetContext[];
    mentioned?: readonly AgentGadgetContext[];
  }>,
): string {
  const vault = createSqlPlaceholderVault();
  const blocks = buildAgentContextBlocks({
    page: options.page,
    attached: options.attached ?? [],
    mentioned: options.mentioned ?? [],
    aliases: [],
    isSensitive: isPersonalDataText,
    redactSql: (sql) => {
      return vault.redact(sql, {
        isSensitiveColumn: isPersonalColumnName,
        isSensitiveValue: isPersonalDataText,
      });
    },
    maskText: vault.maskText,
  });
  // The message's `@"Name"` text, named after every block is built, as
  // `_buildTurnInputs` does.
  const messageNames = (options.mentioned ?? []).map((context) => {
    return ChatMentionToken.toModelText(
      ChatMentionToken.buildToken(context.ref),
      () => {
        return buildAgentGadgetModelName(context, {
          isSensitive: isPersonalDataText,
          mask: vault.maskText,
        });
      },
    );
  });
  return [
    blocks.pageBlock,
    blocks.attachedBlock,
    blocks.mentionedBlock,
    ...messageNames,
  ]
    .filter(Boolean)
    .join("\n\n");
}

let refCounter = 0;

function _uuid(): string {
  refCounter += 1;
  const tail = refCounter.toString(16).padStart(12, "0");
  return `aaaaaaaa-1111-4111-8111-${tail}`;
}

/** Makes ref. */
export function makeRef(
  gadgetType: Gadget.Type,
  subId: string | null = null,
): Gadget.Ref {
  return { gadgetType, gadgetId: _uuid(), subId };
}

/** Makes dataset. */
export function makeDataset(name: string): AgentGadgetContext {
  return { kind: "dataset", ref: makeRef("dataset"), name };
}

/** Makes tile. */
export function makeTile(
  title: string,
  sql: string,
  dashboardName = "Clinic",
): AgentGadgetContext {
  return {
    kind: "dashboard_tile",
    ref: makeRef("dashboard_tile", "block-1"),
    dashboardName,
    tile: { title, chartType: "bar", sql },
  };
}

/** A dashboard of `count` ordinary charts, each with SQL. */
export function makeFullDashboard(
  name: string,
  count = 12,
): AgentGadgetContext {
  return {
    kind: "dashboard",
    ref: makeRef("dashboard"),
    name,
    tiles: Array.from({ length: count }, (_, index) => {
      return {
        title: `Cases ${index + 1}`,
        chartType: "bar",
        sql: `SELECT count(*) FROM t WHERE "state" = 'S${index}'`,
      };
    }),
  };
}
