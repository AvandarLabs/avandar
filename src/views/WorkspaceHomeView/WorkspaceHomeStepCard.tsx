import { mantineColorVar, Paper } from "@avandar/ui";
import { Button, Group, Stack, Text, Title } from "@mantine/core";
import { useIsTabletSize } from "@/lib/hooks/ui/useIsTabletSize";
import type { ComponentType, ReactNode } from "react";

type IconComponent = ComponentType<{
  size?: number;
  stroke?: number;
  color?: string;
}>;

type Props = {
  Icon: IconComponent;
  title: ReactNode;
  description: ReactNode;
  buttonLabel: ReactNode;
  onAction: () => void;
};

/** Displays a single recommended-step card inside `WorkspaceHomeNextSteps`. */
export function WorkspaceHomeStepCard({
  Icon,
  title,
  description,
  buttonLabel,
  onAction,
}: Readonly<Props>): JSX.Element {
  const isTabletSize = useIsTabletSize() ?? false;
  const featureIconSize = isTabletSize ? 24 : 32;

  return (
    <Paper p="lg" h="100%">
      <Stack gap="md" h="100%">
        <Group gap="md">
          <Icon
            size={featureIconSize}
            stroke={1.5}
            color={mantineColorVar("primary.6")}
          />
          <Stack gap={4} style={{ flex: 1 }}>
            <Title order={3} size="h4" fw={600}>
              {title}
            </Title>
            <Text size="sm" c="dimmed">
              {description}
            </Text>
          </Stack>
        </Group>
        <Button
          onClick={onAction}
          variant="filled"
          fullWidth
          mt="auto"
          leftSection={<Icon size={18} />}
        >
          {buttonLabel}
        </Button>
      </Stack>
    </Paper>
  );
}
