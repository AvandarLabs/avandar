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
import { EmailSection } from "./EmailSection/EmailSection";
import { PasswordSection } from "./PasswordSection";
import { TutorialSection } from "./TutorialSection/TutorialSection";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";

type ProfileViewState = {
  user: User.T | undefined;
  workspace: Workspace.WithSubscription;
  userProfile: UserProfile.T | undefined;
  isProfileLoading: boolean;
  isInMultipleWorkspaces: boolean;
  onChangePassword: () => void;
};

function useProfileViewState(): ProfileViewState {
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
  const { user, userProfile, workspace } = state;

  return (
    <AppSlate title={t`Profile`}>
      <Container size={560} py="xxxl">
        {user && userProfile && !state.isProfileLoading ? (
          <Stack gap="xxl">
            <Stack gap={4}>
              <Title order={2}>
                <Trans>Profile</Trans>
              </Title>
              <Text c="dimmed" size="sm">
                <Trans>
                  Manage how you appear in {workspace.name} and the account you
                  use to sign in.
                </Trans>
              </Text>
            </Stack>
            <DisplayNameSection
              profileId={userProfile.profileId}
              workspaceId={userProfile.workspaceId}
              currentDisplayName={userProfile.displayName}
              workspaceName={workspace.name}
              isInMultipleWorkspaces={state.isInMultipleWorkspaces}
            />
            <Divider />
            <EmailSection email={user.email ?? ""} />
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
