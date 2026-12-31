import { prop, propEq } from "@avandar/utils";
import {
  DATA_AGENT_TOOLS_BY_PROMPT_ID,
  DESCRIBE_COLUMNS_TOOL,
} from "$/agent/dataAgent/dataAgentTools";
import { fitLabelListsToBudget } from "@/lib/agent/dataAgent/columnLabels/fitLabelListsToBudget/fitLabelListsToBudget";
import { isLabelListSafe } from "@/lib/agent/dataAgent/columnLabels/isLabelListSafe/isLabelListSafe";
import {
  DESCRIBE_VALIDATION_TEXT,
  DETAILS_UNAVAILABLE_TEXT,
} from "@/lib/agent/dataAgent/createDataAgentTools/DescribeColumnsTool/DescribeColumnsTool.constants";
import { makeColumnDescriptionText } from "@/lib/agent/dataAgent/createDataAgentTools/DescribeColumnsTool/makeColumnDescriptionText/makeColumnDescriptionText";
import { createStoppableHost } from "@/lib/agent/dataAgent/createStoppableHost/createStoppableHost";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools";
import type { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import type { ColumnDetails } from "@/lib/agent/dataAgent/columnDetails/ColumnDetails";
import type { DetailedColumn } from "@/lib/agent/dataAgent/columnDetails/ColumnDetailsSql";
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

type DescribeColumnsParams = {
  table: string;
  columns: readonly string[];
  labels: boolean;
};

/** The dataset and columns one call names, found among the agent's. */
type DescribedTarget = {
  alias: string;
  tableName: string;
  dataset: DataAgentDataset;
  columns: ReadonlyArray<Readonly<DetailedColumn>>;
};

/**
 * The dataset and columns the model named. Throws for an unknown alias or
 * column, which Pi returns to the model as an error it can fix.
 */
function _findTarget({
  params,
  options,
}: {
  params: Readonly<DescribeColumnsParams>;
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
    throw new Error(DESCRIBE_VALIDATION_TEXT.unknownAlias);
  }
  const names = [...new Set(params.columns)];
  const columns = names.flatMap((name) => {
    return dataset.columns.filter(propEq("name", name));
  });
  const unknownNames = names.filter((name) => {
    return !columns.some(propEq("name", name));
  });
  if (unknownNames.length > 0) {
    throw new Error(DESCRIBE_VALIDATION_TEXT.unknownColumn);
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

type DescribeTargetOptions = {
  toolCallId: string;
  target: Readonly<DescribedTarget>;
  asksForLabels: boolean;
  host: DescribingHost;
  state: DataAgentRunState;
};

/** Reads the columns, asks about their labels, and records what was sent. */
async function _describeTarget({
  toolCallId,
  target,
  asksForLabels,
  host,
  state,
}: Readonly<DescribeTargetOptions>): Promise<string> {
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
  // Ask about only the labels that fit in the result.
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
  state.valuesSentToModel.push(...sharedLists.flatMap(prop("labels")));
  return makeColumnDescriptionText(description);
}

/**
 * Builds the tool that tells the model each column's counts and format,
 * plus labels when they are safe, fit the budget, and the user has agreed.
 * Used by `_createOfferedTools` when the agent offers `describe_columns`.
 *
 * Labels are never put in the result's `details`, because the agent proxy
 * receives each message whole.
 */
function _create(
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
 * Called by `createDataAgent`.
 */
function _createOfferedTools(
  options: Readonly<
    DescribeColumnsToolOptions & { promptId: DataAgentPromptId }
  >,
): Array<ReturnType<typeof _create>> {
  const isServed = DATA_AGENT_TOOLS_BY_PROMPT_ID[options.promptId].some(
    (tool) => {
      return tool.name === DESCRIBE_COLUMNS_TOOL.name;
    },
  );
  return isServed && _isDescribingHost(options.host) ? [_create(options)] : [];
}

/**
 * Builds the column-description tool and decides when `createDataAgent`
 * can offer it for a prompt version and host.
 */
export const DescribeColumnsTool = {
  /** Builds the tool that reports column counts, formats, and shared labels. */
  create: _create,

  /** Builds the list of column-description tools available to the agent. */
  createOfferedTools: _createOfferedTools,
};
