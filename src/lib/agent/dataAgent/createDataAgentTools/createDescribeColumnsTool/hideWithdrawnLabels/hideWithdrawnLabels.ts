import { DESCRIBE_COLUMNS_TOOL } from "$/agent/dataAgent/dataAgentTools";
import {
  DESCRIBE_VALIDATION_TEXT,
  DETAILS_UNAVAILABLE_TEXT,
} from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/createDescribeColumnsTool.constants";
import { makeColumnDescriptionText } from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/makeColumnDescriptionText/makeColumnDescriptionText";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { DescribedColumns } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { AgentMessage } from "@earendil-works/pi-agent-core";

type ToolResult = Extract<AgentMessage, { role: "toolResult" }>;

function _replaceToolResultText({
  message,
  text,
}: {
  message: ToolResult;
  text: string;
}): ToolResult {
  return {
    ...message,
    content: [{ type: "text", text }],
    details: undefined,
  };
}

function _hideWithdrawnToolResult({
  message,
  describedColumns,
  isColumnShared,
}: {
  message: ToolResult;
  describedColumns: readonly DescribedColumns[];
  isColumnShared: DataAgentHost["isColumnShared"];
}): ToolResult {
  const block = message.content.length === 1 ? message.content[0] : undefined;
  const originalText = block?.type === "text" ? block.text : undefined;
  if (
    originalText === DETAILS_UNAVAILABLE_TEXT ||
    (message.isError &&
      (originalText === DESCRIBE_VALIDATION_TEXT.unknownAlias ||
        originalText === DESCRIBE_VALIDATION_TEXT.unknownColumn))
  ) {
    return message.details === undefined
      ? message
      : _replaceToolResultText({ message, text: originalText });
  }

  // Providers may reuse or omit IDs, so the whole result must match too.
  const matches = describedColumns.filter((entry) => {
    return (
      entry.toolCallId === message.toolCallId &&
      makeColumnDescriptionText(entry.description) === originalText
    );
  });
  const described = matches.length === 1 ? matches[0] : undefined;
  if (described === undefined) {
    return _replaceToolResultText({ message, text: DETAILS_UNAVAILABLE_TEXT });
  }
  const { datasetId, description } = described;
  const sharedLists = description.sharedLists.filter(({ columnName }) => {
    return isColumnShared?.({ datasetId, columnName }) ?? false;
  });
  if (
    sharedLists.length === description.sharedLists.length &&
    message.details === undefined
  ) {
    return message;
  }
  const text = makeColumnDescriptionText({ ...description, sharedLists });
  return _replaceToolResultText({ message, text });
}

/**
 * The conversation's messages with every label list the user has stopped
 * sharing taken out of earlier `describe_columns` results. A result that
 * still may be sent whole is returned as it is, so a provider's prompt
 * cache keeps working. Results without a unique saved description carry
 * only safe fallback text, since their labels cannot be verified.
 *
 * `createDataAgent` runs it before every model request. The messages Pi
 * keeps are not changed.
 */
export function hideWithdrawnLabels(
  options: Readonly<{
    messages: readonly AgentMessage[];
    describedColumns: readonly DescribedColumns[] | undefined;
    isColumnShared: DataAgentHost["isColumnShared"];
  }>,
): AgentMessage[] {
  const { messages, describedColumns = [], isColumnShared } = options;
  return messages.map((message) => {
    if (
      message.role !== "toolResult" ||
      message.toolName !== DESCRIBE_COLUMNS_TOOL.name
    ) {
      return message;
    }
    return _hideWithdrawnToolResult({
      message,
      describedColumns,
      isColumnShared,
    });
  });
}
