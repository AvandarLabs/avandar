import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { ReactNode } from "react";

type TextBlock = Exclude<AgentDashboardBlockData["block"], { kind: "DataViz" }>;

/** What each kind of block is called to the user. */
const BLOCK_KIND_LABELS = {
  HeadingBlock: msg`Heading`,
  ParagraphBlock: msg`Paragraph`,
  QuoteBlock: msg`Quote`,
  DividerBlock: msg`Divider`,
  CalloutBlock: msg`Callout`,
  ListBlock: msg`List`,
  CodeBlock: msg`Code`,
  TableBlock: msg`Table`,
  Card: msg`Card`,
  Map: msg`Map`,
};

/** The text of a block worth showing in a preview, if it has any. */
function _blockPreviewText(block: TextBlock): string | undefined {
  switch (block.kind) {
    case "HeadingBlock":
    case "ParagraphBlock":
      return block.text;
    case "QuoteBlock":
      return block.quote;
    case "DividerBlock":
      return undefined;
    case "CalloutBlock":
      return `${block.title}: ${block.body}`;
    case "ListBlock":
      return block.items.join(", ");
    case "CodeBlock":
      return block.code;
    case "TableBlock":
      return block.data;
    case "Card":
      return block.title;
    case "Map":
      return undefined;
  }
}

/** A text block's preview: its kind, then its main text. */
export function AgentDashboardTextPreview({
  block,
}: {
  block: TextBlock;
}): ReactNode {
  const { i18n } = useLingui();
  const text = _blockPreviewText(block);
  return (
    <Stack gap="xxxs">
      <Text size="xs" c="dimmed">
        {i18n._(BLOCK_KIND_LABELS[block.kind])}
      </Text>
      {text ? (
        <Text size="sm" lineClamp={4}>
          {text}
        </Text>
      ) : null}
    </Stack>
  );
}
