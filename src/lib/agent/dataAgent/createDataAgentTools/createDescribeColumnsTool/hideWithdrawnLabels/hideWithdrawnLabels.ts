import { makeColumnDescriptionText } from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/makeColumnDescriptionText/makeColumnDescriptionText";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { DescribedColumns } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { AgentMessage } from "@earendil-works/pi-agent-core";

/**
 * The conversation's messages with every label list the user has stopped
 * sharing taken out of earlier `describe_columns` results. A result that
 * still may be sent whole is returned as it is, so a provider's prompt
 * cache keeps working.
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
    const described =
      message.role === "toolResult"
        ? describedColumns.find((entry) => {
            return entry.toolCallId === message.toolCallId;
          })
        : undefined;
    if (message.role !== "toolResult" || described === undefined) {
      return message;
    }
    const { datasetId, description } = described;
    const sharedLists = description.sharedLists.filter(({ columnName }) => {
      return isColumnShared?.({ datasetId, columnName }) ?? false;
    });
    if (sharedLists.length === description.sharedLists.length) {
      return message;
    }
    const text = makeColumnDescriptionText({ ...description, sharedLists });
    return { ...message, content: [{ type: "text", text }] };
  });
}
