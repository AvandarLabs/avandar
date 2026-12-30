import { isDefined } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { notifications } from "@mantine/notifications";
import { IconInfoCircle } from "@tabler/icons-react";
import { useRouter } from "@tanstack/react-router";
import { useMemo } from "react";
import { buildDevSpotlightActions } from "@/components/layouts/RootLayout/useSpotlightActions/buildDevSpotlightActions";
import { SpotlightLinks } from "@/config/SpotlightLinks";
import { useHasPermission } from "@/hooks/permissions/useHasPermission/useHasPermission";
import type {
  SpotlightActionData,
  SpotlightActionGroupData,
} from "@mantine/spotlight";

function _buildNavigationActions({
  workspaceSlug,
  canViewCaseTypes,
  canCreateCaseType,
  navigateTo,
}: Readonly<{
  workspaceSlug: string;
  canViewCaseTypes: boolean;
  canCreateCaseType: boolean;
  navigateTo: (to: string) => void;
}>): Array<SpotlightActionData | SpotlightActionGroupData> {
  const spotlightLinks = [
    SpotlightLinks.home,
    SpotlightLinks.profile(workspaceSlug),
    SpotlightLinks.dataManagerHome(workspaceSlug),
    SpotlightLinks.dataImport(workspaceSlug),
    SpotlightLinks.dataExplorer(workspaceSlug),
    canViewCaseTypes
      ? SpotlightLinks.ontologyDesignerHome(workspaceSlug)
      : undefined,
    canCreateCaseType
      ? SpotlightLinks.ontologyDesignerCreatorView(workspaceSlug)
      : undefined,
  ].filter(isDefined);

  return spotlightLinks.map(
    ({
      link,
      spotlightDescription,
      icon,
    }): SpotlightActionData | SpotlightActionGroupData => {
      return {
        id: link.key,
        label: link.label(),
        description: spotlightDescription,
        leftSection: icon,
        onClick: () => {
          navigateTo(link.to);
        },
      };
    },
  );
}

/** Returns workspace navigation, app information, and development commands. */
export function useSpotlightActions(
  workspaceSlug: string,
): Array<SpotlightActionData | SpotlightActionGroupData> {
  const router = useRouter();
  const { t } = useLingui();
  const appVersion = `${import.meta.env.VITE_APP_VERSION} (${import.meta.env.VITE_BUILD_ID})`;
  const canViewCaseTypes = useHasPermission("case_types__can_view_case_type");
  const canCreateCaseType = useHasPermission(
    "case_types__can_create_case_type",
  );

  const navigationActions = useMemo(() => {
    return _buildNavigationActions({
      workspaceSlug,
      canViewCaseTypes,
      canCreateCaseType,
      navigateTo: (to) => {
        router.navigate({ to, params: { workspaceSlug } });
      },
    });
  }, [router, workspaceSlug, canViewCaseTypes, canCreateCaseType]);

  const devActions = useMemo(() => {
    return buildDevSpotlightActions();
  }, []);

  return useMemo(() => {
    return [
      ...navigationActions,
      {
        id: "show-current-version",
        label: t`Show current version`,
        description: t`Avandar ${appVersion}`,
        leftSection: <IconInfoCircle size={24} stroke={1.5} />,
        onClick: () => {
          notifications.show({
            id: "app-version",
            title: t`Current version`,
            message: t`Avandar ${appVersion}`,
            autoClose: false,
          });
        },
      },
      ...devActions,
    ];
  }, [navigationActions, devActions, t, appVersion]);
}
