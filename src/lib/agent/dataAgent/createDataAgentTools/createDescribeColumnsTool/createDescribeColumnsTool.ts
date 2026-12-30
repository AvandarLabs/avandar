import {
  DATA_AGENT_TOOLS_BY_PROMPT_ID,
  DESCRIBE_COLUMNS_TOOL,
} from "$/agent/dataAgent/dataAgentTools";
import { fitLabelListsToBudget } from "@/lib/agent/dataAgent/columnLabels/fitLabelListsToBudget/fitLabelListsToBudget";
import { isLabelListSafe } from "@/lib/agent/dataAgent/columnLabels/isLabelListSafe/isLabelListSafe";
import { makeColumnDescriptionText } from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/makeColumnDescriptionText/makeColumnDescriptionText";
import { createStoppableHost } from "@/lib/agent/dataAgent/createStoppableHost/createStoppableHost";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools";
import type { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import type { ColumnDetails } from "@/lib/agent/dataAgent/columnDetails/ColumnDetails";
import type { DetailedColumn } from "@/lib/agent/dataAgent/columnDetails/ColumnDetailsSql/ColumnDetailsSql";
import type { ColumnLabelList } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelList";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { DataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { AgentTool, AgentToolResult } from "@earendil-works/pi-agent-core";

/** A host that can read columns and ask to share their labels. */
type DescribingHost = DataAgentHost &
  Required<
    Pick<
      DataAgentHost,
      "readColumnDetails" | "approveColumnLabels" | "isColumnShared"
    >
  >;

/** Whether the host can do everything `describe_columns` needs. */
function _isDescribingHost(host: DataAgentHost): host is DescribingHost {
  return (
    host.readColumnDetails !== undefined &&
    host.approveColumnLabels !== undefined &&
    host.isColumnShared !== undefined
  );
}

/** The agent `describe_columns` belongs to. */
type DescribeColumnsToolOptions = {
  host: DataAgentHost;
  aliases: readonly SqlTableAlias.T[];
  datasets: readonly DataAgentDataset[];
  state: DataAgentRunState;
};

type DescribeColumnsParams = Readonly<{
  table: string;
  columns: readonly string[];
  labels: boolean;
}>;

/** The dataset and columns one call names, found among the agent's. */
type DescribedTarget = Readonly<{
  alias: string;
  tableName: string;
  dataset: DataAgentDataset;
  columns: readonly DetailedColumn[];
}>;

const DETAILS_UNAVAILABLE_TEXT =
  "Column details are not available right now. Carry on without them: use lookup_values for a value the user named, or ask_user.";

/**
 * The dataset and columns the model named. Throws for an unknown alias or
 * column, which Pi returns to the model as an error it can fix.
 */
function _findTarget({
  params,
  options,
}: {
  params: DescribeColumnsParams;
  options: Readonly<{
    aliases: readonly SqlTableAlias.T[];
    datasets: readonly DataAgentDataset[];
  }>;
}): DescribedTarget {
  const alias = options.aliases.find((entry) => {
    return entry.alias === params.table;
  });
  const dataset = options.datasets.find((entry) => {
    return alias?.kind === "dataset" && entry.id === alias.datasetId;
  });
  if (!alias || !dataset) {
    throw new Error(
      `Unknown table alias "${params.table}". Use one of the aliases under DATASETS.`,
    );
  }
  const names = [...new Set(params.columns)];
  const columns = names.flatMap((name) => {
    return dataset.columns.filter((column) => {
      return column.name === name;
    });
  });
  const unknownNames = names.filter((name) => {
    return !columns.some((column) => {
      return column.name === name;
    });
  });
  if (unknownNames.length > 0) {
    throw new Error(
      `${params.table} has no column named ${unknownNames
        .map((name) => {
          return JSON.stringify(name);
        })
        .join(", ")}. Use the exact names under DATASETS.`,
    );
  }
  return { alias: alias.alias, tableName: alias.tableName, dataset, columns };
}

/** The lists that hold nothing personal, before anyone is asked. */
function _getSafeLists(details: ColumnDetails): ColumnLabelList[] {
  return details.columns.flatMap(({ name, labels, filledCount }) => {
    return labels && isLabelListSafe({ columnName: name, labels, filledCount })
      ? [{ columnName: name, labels }]
      : [];
  });
}

/** The details without raw labels, which must not outlive the call. */
function _withoutLabels(details: ColumnDetails): ColumnDetails {
  return {
    ...details,
    columns: details.columns.map((column) => {
      return { ...column, labels: undefined };
    }),
  };
}

/** The lists the user agreed to send, out of the ones that may be sent. */
async function _getApprovedLists({
  host,
  dataset,
  lists,
}: {
  host: DescribingHost;
  dataset: DataAgentDataset;
  lists: readonly ColumnLabelList[];
}): Promise<ColumnLabelList[]> {
  if (lists.length === 0) {
    return [];
  }
  const approvedNames = await host.approveColumnLabels({
    datasetId: dataset.id,
    datasetName: dataset.name,
    lists,
  });
  return lists.filter((list) => {
    return approvedNames.includes(list.columnName);
  });
}

type DescribeTargetOptions = Readonly<{
  toolCallId: string;
  target: DescribedTarget;
  asksForLabels: boolean;
  host: DescribingHost;
  state: DataAgentRunState;
}>;

/** Reads the columns, asks about their labels, and records what was sent. */
async function _describeTarget({
  toolCallId,
  target,
  asksForLabels,
  host,
  state,
}: DescribeTargetOptions): Promise<string> {
  const { alias, tableName, dataset, columns } = target;
  const details = await host.readColumnDetails({
    tableName,
    columns,
    includesLabels: asksForLabels,
  });
  if ("error" in details) {
    return DETAILS_UNAVAILABLE_TEXT;
  }
  const { kept, droppedColumnNames } = fitLabelListsToBudget(
    _getSafeLists(details),
  );
  const sharedLists = await _getApprovedLists({ host, dataset, lists: kept });
  const description = {
    alias,
    details: _withoutLabels(details),
    asksForLabels,
    sharedLists,
    droppedColumnNames,
  };
  state.describedColumns = [
    ...(state.describedColumns ?? []),
    { toolCallId, datasetId: dataset.id, tableName, description },
  ];
  state.valuesSentToModel.push(
    ...sharedLists.flatMap((list) => {
      return list.labels;
    }),
  );
  return makeColumnDescriptionText(description);
}

/**
 * The tool that tells the model what columns hold. It reads on the device:
 * counts and formats go to the model as they are. Labels go only when the
 * list passes the safety check, fits the budget, and the user has agreed.
 * The budget comes before the question, so the user is asked about exactly
 * what would be sent.
 *
 * Labels are never put in the result's `details`, because the agent proxy
 * receives each message whole.
 */
export function createDescribeColumnsTool(
  options: Readonly<DescribeColumnsToolOptions>,
): AgentTool<typeof DESCRIBE_COLUMNS_TOOL.parameters> {
  return {
    ...DESCRIBE_COLUMNS_TOOL,
    executionMode: "sequential",
    execute: async (
      toolCallId,
      params,
      signal,
    ): Promise<AgentToolResult<undefined>> => {
      const target = _findTarget({ params, options });
      const host = createStoppableHost({ host: options.host, signal });
      const text = _isDescribingHost(host)
        ? await _describeTarget({
            toolCallId,
            target,
            asksForLabels: params.labels,
            host,
            state: options.state,
          })
        : DETAILS_UNAVAILABLE_TEXT;
      return { content: [{ type: "text", text }], details: undefined };
    },
  };
}

/**
 * `describe_columns` as a list to add to an agent's tools. The list is empty
 * when the prompt version does not serve the tool, or the host cannot read
 * columns and ask to share their labels, as the device's agent cannot.
 * Called by `createDataAgentToolList`.
 */
export function createOfferedDescribeColumnsTools(
  options: Readonly<
    DescribeColumnsToolOptions & { promptId: DataAgentPromptId }
  >,
): Array<ReturnType<typeof createDescribeColumnsTool>> {
  const isServed = DATA_AGENT_TOOLS_BY_PROMPT_ID[options.promptId].some(
    (tool) => {
      return tool.name === DESCRIBE_COLUMNS_TOOL.name;
    },
  );
  return isServed && _isDescribingHost(options.host)
    ? [createDescribeColumnsTool(options)]
    : [];
}
