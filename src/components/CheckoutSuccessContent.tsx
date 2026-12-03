import { Trans } from "@lingui/react/macro";
import { Button, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  onContinue: () => void;
};

/**
 * Confirmation message shown inside the checkout success card after a completed
 * workspace subscription purchase.
 */
export function CheckoutSuccessContent({
  onContinue,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <ThemeIcon size={64} radius="xl" variant="light" color="green">
        <IconCheck size={32} stroke={2.5} />
      </ThemeIcon>
      <Stack gap="xs" align="center">
        <Title order={2} fw={600}>
          <Trans>Checkout Successful!</Trans>
        </Title>
        <Text size="lg" c="dimmed" maw={400}>
          <Trans>Your checkout was successful!</Trans>
        </Text>
        <Text component="strong" size="lg" c="dimmed" maw={400} fw="bold">
          <Trans>
            It may take a few minutes for your subscription to take effect.
          </Trans>
        </Text>
      </Stack>
      <Button onClick={onContinue} size="md" mt="md">
        <Trans>Continue to your workspace</Trans>
      </Button>
    </>
  );
}
