import { SegmentedControl } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Divider, ScrollArea, Stack, Text } from "@mantine/core";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { SegmentedControlItem } from "@mantine/core";

type Props = {
  conceptName: string;
  attributeIds: readonly ConceptAttribute.Id[];
  attributeItems: SegmentedControlItem[];
  selectedAttributeId: ConceptAttribute.Id | undefined;
  onSelectAttribute: (id: ConceptAttribute.Id | undefined) => void;
};

/**
 * Vertical selector of added dataset-column fields in
 * `DatasetColumnTransferPanel`.
 */
export function SelectedAttributesList({
  conceptName,
  attributeIds,
  attributeItems,
  selectedAttributeId,
  onSelectAttribute,
}: Readonly<Props>): JSX.Element {
  return (
    <Stack gap="xs">
      <Text size="xs" c="neutral.7" tt="uppercase" lts="0.1em">
        <Trans>{conceptName} fields</Trans>
      </Text>
      <Divider />
      {attributeItems.length === 0 ? (
        <Text>
          <Trans>No columns have been added yet.</Trans>
        </Text>
      ) : (
        <ScrollArea h={300}>
          <SegmentedControl
            orientation="vertical"
            data={attributeItems}
            value={selectedAttributeId}
            onChange={(value) => {
              onSelectAttribute(
                attributeIds.find((attributeId) => {
                  return attributeId === value;
                }),
              );
            }}
          />
        </ScrollArea>
      )}
    </Stack>
  );
}
