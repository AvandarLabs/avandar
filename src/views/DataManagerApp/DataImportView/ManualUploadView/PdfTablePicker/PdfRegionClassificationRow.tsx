import { Badge, Group, Text } from "@mantine/core";
import type { RegionClassification } from "@/workers/pdfSniff/classifyRegion/classifyRegion";
import type { ReactNode } from "react";

type Props = {
  classification: RegionClassification;
};

/** Confidence badge and classifier evidence summary for a PDF region. */
export function PdfRegionClassificationRow({
  classification,
}: Props): ReactNode {
  const badgeColor =
    classification.confidence === "high"
      ? "green"
      : classification.confidence === "medium"
        ? "yellow"
        : "neutral";

  return (
    <Group gap="xs" align="flex-start" wrap="nowrap">
      <Badge size="xs" color={badgeColor}>
        {classification.confidence}
      </Badge>
      <Text size="xs" c="dimmed">
        {classification.evidence.join(" ")}
      </Text>
    </Group>
  );
}
