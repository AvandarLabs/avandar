import { Trans } from "@lingui/react/macro";
import { Checkbox, Stack, Text } from "@mantine/core";
import { CaseTypeDraftManualEntryInput } from "./CaseTypeDraftManualEntryInput";
import type { CaseTypeDraftEditor } from "./useCaseTypeDraftEditor/useCaseTypeDraftEditor";

type Props = {
  editor: CaseTypeDraftEditor;
};

/**
 * Fields users fill in by hand. Offered unchecked so adding them is opt-in,
 * with a row for naming one the model did not think of.
 */
export function CaseTypeDraftManualEntrySection({
  editor,
}: Readonly<Props>): React.ReactNode {
  return (
    <Stack gap={4}>
      <Text size="xs" fw={600} c="dimmed" tt="uppercase">
        <Trans>Filled in by hand</Trans>
      </Text>
      {editor.draft.manualEntryAttributes.map((attribute) => {
        return (
          <Checkbox
            key={attribute.name}
            size="xs"
            label={attribute.name}
            checked={attribute.isIncluded}
            onChange={() => {
              editor.toggleManualEntryAttribute(attribute.name);
            }}
          />
        );
      })}
      <CaseTypeDraftManualEntryInput onAdd={editor.addManualEntryAttribute} />
    </Stack>
  );
}
