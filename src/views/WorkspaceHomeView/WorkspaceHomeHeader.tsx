import { Trans } from "@lingui/react/macro";
import { Loader, Stack, Text, Title } from "@mantine/core";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";

/**
 * Renders the workspace home welcome heading and intro copy for
 * `WorkspaceHomeView`.
 */
export function WorkspaceHomeHeader(): JSX.Element {
  const [userProfile, isLoadingUserProfile] = useCurrentUserProfile();

  return (
    <Stack gap="xs">
      <Title order={1}>
        {isLoadingUserProfile ? (
          <>
            <Trans>Welcome back</Trans>
            <Loader ml="sm" size="sm" />
          </>
        ) : userProfile ? (
          <Trans>Welcome back, {userProfile.displayName}</Trans>
        ) : (
          <Trans>Welcome back</Trans>
        )}
      </Title>
      <Text size="lg" c="dimmed">
        <Trans>
          Get started by exploring your workspace or uploading your first
          dataset.
        </Trans>
      </Text>
    </Stack>
  );
}
