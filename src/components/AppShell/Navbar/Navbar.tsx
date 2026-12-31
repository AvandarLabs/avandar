import { useBoolean } from "@avandar/hooks";
import { useMutation } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { Modal } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useRouter } from "@tanstack/react-router";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { NavbarHeader } from "@/components/AppShell/Navbar/NavbarHeader";
import { NavbarLinkSections } from "@/components/AppShell/Navbar/NavbarLinkSections";
import { CreateWorkspaceForm } from "@/components/forms/CreateWorkspaceForm/CreateWorkspaceForm";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { SavedPageSignOutGuard } from "@/lib/auth/SavedPageSignOutGuard";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AppLink } from "@/config/AppLinks/AppLinks";
import type { NavbarLink } from "@/config/NavbarLinks/NavbarLinks";

type Props = {
  isMobileNavbarOpened: boolean;
  onToggleMobileNavbar: () => void;
  title?: string;
  profileLink?: AppLink;

  /** Core navbar links, listed at the top of the navbar */
  navbarLinks: readonly NavbarLink[];

  /** Utility links go on the bottom of the navbar */
  utilityLinks: readonly NavbarLink[];
  currentWorkspace?: Workspace.WithSubscription;
};

function useSignOutMutation(onSignedOut: () => void): [() => void, boolean] {
  const { t } = useLingui();
  const router = useRouter();
  const [sendSignOutRequest, isSignOutPending] = useMutation({
    mutationFn: async () => {
      if (await SavedPageSignOutGuard.shouldBlock(router)) {
        return false;
      }
      await AuthClient.signOut();
      return true;
    },
    onSuccess: (didSignOut) => {
      if (didSignOut) {
        router.invalidate();
        onSignedOut();
      }
    },
    onError: (error) => {
      notifications.show({
        title: t`Sign out failed`,
        message: error.message,
        color: "danger",
      });
    },
  });
  return [
    () => {
      sendSignOutRequest();
    },
    isSignOutPending,
  ];
}

/** Sidebar navigation with workspace menu, main links, and utility links. */
export function Navbar(props: Props): JSX.Element {
  const { t } = useLingui();
  const isOnline = useIsOnline();
  const user = useCurrentUser();
  const [userWorkspaces] = WorkspaceClient.useGetWorkspacesOfCurrentUser({
    useQueryOptions: { staleTime: Infinity },
  });
  const [isModalOpen, openModal, closeModal] = useBoolean(false);
  const [onSignOut, isSignOutPending] = useSignOutMutation(closeModal);
  const { currentWorkspace } = props;
  const visibleLinks = props.navbarLinks.filter(({ isEnabled }) => {
    return (
      Boolean(user && currentWorkspace) &&
      (!isEnabled || isEnabled({ user: user!, workspace: currentWorkspace! }))
    );
  });

  return (
    <>
      <NavbarHeader
        isMobileNavbarOpened={props.isMobileNavbarOpened}
        onToggleMobileNavbar={props.onToggleMobileNavbar}
        title={props.title}
        profileLink={props.profileLink}
        isOnline={isOnline}
        userWorkspaces={userWorkspaces}
        currentWorkspace={currentWorkspace}
        isSignOutPending={isSignOutPending}
        onOpenCreateWorkspace={openModal}
        onSignOut={onSignOut}
      />
      <NavbarLinkSections
        mainLinks={visibleLinks}
        utilityLinks={props.utilityLinks}
        isOnline={isOnline}
      />
      <Modal opened={isModalOpen} onClose={closeModal}>
        <CreateWorkspaceForm
          introText={t`Create a new workspace. You can always edit it later.`}
          onWorkspaceCreated={closeModal}
        />
      </Modal>
    </>
  );
}
