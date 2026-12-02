import { Trans, useLingui } from "@lingui/react/macro";
import { Container, Divider, Loader, Stack, Text, Title } from "@mantine/core";
import { useNavigate } from "@tanstack/react-router";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { DisplayNameSection } from "./DisplayNameSection";
import { EmailSection } from "./EmailSection";
import { PasswordSection } from "./PasswordSection";
import { TutorialSection } from "./TutorialSection/TutorialSection";

function useProfileViewState() {
  const navigate = useNavigate();
  const user = useCurrentUser();
  const workspace = useCurrentWorkspace();
  const [userProfile, isProfileLoading] = useCurrentUserProfile();
  const [userWorkspaces] = WorkspaceClient.useGetWorkspacesOfCurrentUser({
    useQueryOptions: { staleTime: Infinity },
  });
  const onChangePassword = () => {
    navigate({
      to: AppLinks.updatePassword.to,
      search: { redirect: window.location.pathname },
    });
  };
  return {
    user,
    workspace,
    userProfile,
    isProfileLoading,
    isInMultipleWorkspaces: (userWorkspaces?.length ?? 0) > 1,
    onChangePassword,
  };
}

/**
 * Renders the per-user settings page (display name, email, password) scoped
 * to the active workspace.
 */
export function ProfileView(): JSX.Element {
  const { t } = useLingui();
  const state = useProfileViewState();
  const isReady = state.user && state.userProfile && !state.isProfileLoading;

  return (
    <AppSlate title={t`Profile`}>
      <Container size={560} py="xxxl">
        {isReady ? (
          <Stack gap="xxl">
            <Stack gap={4}>
              <Title order={2}>
                <Trans>Profile</Trans>
              </Title>
              <Text c="dimmed" size="sm">
                <Trans>
                  Manage how you appear in {state.workspace.name} and the
                  account you use to sign in.
                </Trans>
              </Text>
            </Stack>
            <DisplayNameSection
              profileId={state.userProfile.profileId}
              workspaceId={state.userProfile.workspaceId}
              currentDisplayName={state.userProfile.displayName}
              workspaceName={state.workspace.name}
              isInMultipleWorkspaces={state.isInMultipleWorkspaces}
            />
            <Divider />
            <EmailSection email={state.user.email ?? ""} />
            <Divider />
            <PasswordSection onChangePassword={state.onChangePassword} />
            <TutorialSection />
          </Stack>
        ) : (
          <Loader />
        )}
      </Container>
    </AppSlate>
  );
}
