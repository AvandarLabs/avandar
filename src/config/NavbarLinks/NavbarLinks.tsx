import { t } from "@lingui/core/macro";
import {
  IconBlocks,
  IconDatabase,
  IconHome,
  IconLayoutDashboard,
  IconMap,
  IconSettings,
  IconTable,
  IconUser,
} from "@tabler/icons-react";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { FeatureFlag, isFlagEnabled } from "@/config/FeatureFlagConfig";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AppLink, AppLinkKey } from "@/config/AppLinks/AppLinks";
import type { ReactNode } from "react";

/** Public type for navbar link. */
export type NavbarLink = {
  link: AppLink;
  icon: ReactNode;

  /** Whether or not this link should be shown */
  isEnabled?: (options: {
    user: User.T;
    workspace: Workspace.WithSubscription;
  }) => boolean;
};

type NavbarLinksRecord = Partial<
  Record<
    AppLinkKey,
    /* oxlint-disable-next-line typescript/no-explicit-any --
       Link builders take differing params; parameters are contravariant */
    NavbarLink | ((params: any) => NavbarLink)
  >
>;

const DEFAULT_ICON_SIZE = 18;

/** Navbar links available to navbar links callers. */
export const NavbarLinks = {
  /** Home exposed by `NavbarLinks`. */
  home: {
    link: AppLinks.home,
    icon: <IconHome size={DEFAULT_ICON_SIZE} stroke={1.5} />,
  },
  /** Workspace home exposed by `NavbarLinks`. */
  workspaceHome: (workspaceSlug: string) => {
    return {
      link: AppLinks.workspaceHome(workspaceSlug),
      icon: <IconHome size={DEFAULT_ICON_SIZE} stroke={1.5} />,
    };
  },
  /** Data import exposed by `NavbarLinks`. */
  dataImport: (workspaceSlug: string) => {
    return {
      link: {
        ...AppLinks.dataImport(workspaceSlug),
        label: (): string => {
          return t`Data Sources`;
        },
      },
      icon: <IconDatabase size={DEFAULT_ICON_SIZE} stroke={1.5} />,
    };
  },
  /** Data explorer exposed by `NavbarLinks`. */
  dataExplorer: (workspaceSlug: string) => {
    return {
      link: AppLinks.dataExplorer(workspaceSlug),
      icon: <IconTable size={DEFAULT_ICON_SIZE} stroke={1.5} />,
    };
  },
  /** Dashboards exposed by `NavbarLinks`. */
  dashboards: (workspaceSlug: string) => {
    return {
      link: AppLinks.dashboards(workspaceSlug),
      icon: <IconLayoutDashboard size={DEFAULT_ICON_SIZE} stroke={1.5} />,
    };
  },
  /** Map exposed by `NavbarLinks`. */
  map: (workspaceSlug: string) => {
    return {
      link: AppLinks.map(workspaceSlug),
      icon: <IconMap size={DEFAULT_ICON_SIZE} stroke={1.5} />,
    };
  },
  /** Ontology designer home exposed by `NavbarLinks`. */
  ontologyDesignerHome: (workspaceSlug: string) => {
    return {
      link: AppLinks.ontologyDesignerHome(workspaceSlug),
      icon: <IconBlocks size={DEFAULT_ICON_SIZE} stroke={1.5} />,
      isEnabled: () => {
        return !isFlagEnabled(FeatureFlag.DisableProfileManager);
      },
    };
  },
  /** Assigned to me exposed by `NavbarLinks`. */
  assignedToMe: (workspaceSlug: string) => {
    return {
      link: AppLinks.assignedToMe(workspaceSlug),
      icon: <IconUser size={DEFAULT_ICON_SIZE} stroke={1.5} />,
      isEnabled: () => {
        return !isFlagEnabled(FeatureFlag.DisableProfileManager);
      },
    };
  },
  /** Individual manager home exposed by `NavbarLinks`. */
  individualManagerHome: ({
    workspaceSlug,
    conceptId,
    conceptName,
  }: {
    workspaceSlug: string;
    conceptId: string;
    conceptName: string;
  }) => {
    return {
      link: AppLinks.individualManagerHome({
        workspaceSlug,
        conceptId,
        conceptName,
      }),
      icon: <IconBlocks size={DEFAULT_ICON_SIZE} stroke={1.5} />,
      isEnabled: () => {
        return !isFlagEnabled(FeatureFlag.DisableProfileManager);
      },
    };
  },
  /** Workspace settings exposed by `NavbarLinks`. */
  workspaceSettings: (workspaceSlug: string) => {
    return {
      link: AppLinks.workspaceSettings(workspaceSlug),
      icon: <IconSettings size={DEFAULT_ICON_SIZE} stroke={1.5} />,
    };
  },
} as const satisfies NavbarLinksRecord;
