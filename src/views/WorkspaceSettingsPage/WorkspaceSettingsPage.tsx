import { useLingui } from "@lingui/react/macro";
import { Container } from "@mantine/core";
import { useNavigate, useParams } from "@tanstack/react-router";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { useIsGlobalAdmin } from "@/hooks/permissions/useIsGlobalAdmin/useIsGlobalAdmin";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { WorkspaceSettingsAccessDenied } from "./WorkspaceSettingsAccessDenied";
import { WorkspaceSettingsTabs } from "./WorkspaceSettingsTabs";

/** Renders workspace settings page. */
export function WorkspaceSettingsPage(): JSX.Element {
  const workspace = useCurrentWorkspace();
  const [userProfile] = useCurrentUserProfile();
  const isSettingsAdmin = useIsGlobalAdmin();
  const { t } = useLingui();
  const navigate = useNavigate();
  const { tabName } = useParams({
    from: "/_auth/$workspaceSlug/settings/$tabName",
  });
  const isWorkspaceOwner = workspace.ownerId === userProfile?.userId;

  if (!isSettingsAdmin) {
    return <WorkspaceSettingsAccessDenied />;
  }

  return (
    <AppSlate title={t`Settings`}>
      <Container py="xxxl" size="xl">
        <WorkspaceSettingsTabs
          workspace={workspace}
          isWorkspaceOwner={isWorkspaceOwner}
          tabName={tabName}
          onTabChange={(nextTabName) => {
            void navigate({
              to: "/$workspaceSlug/settings/$tabName",
              params: { workspaceSlug: workspace.slug, tabName: nextTabName },
              replace: true,
            });
          }}
        />
      </Container>
    </AppSlate>
  );
}
