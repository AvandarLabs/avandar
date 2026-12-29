import { Box, Group, Stack, Text } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";

/** Renders plan features. */
export function PlanFeatures({
  features,
}: {
  features: readonly string[];
}): JSX.Element {
  return (
    <Stack gap="xs">
      {features.map((feature, index) => {
        return (
          <Group key={index} gap="xs" align="flex-start" w="100%" wrap="nowrap">
            <Box>
              <IconCheck size={16} />
            </Box>
            <Text size="sm">{feature}</Text>
          </Group>
        );
      })}
    </Stack>
  );
}
