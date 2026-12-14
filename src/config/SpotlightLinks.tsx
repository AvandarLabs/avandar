import { IconPencilPlus, IconUpload, IconUser } from "@tabler/icons-react";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { NavbarLinks } from "@/config/NavbarLinks/NavbarLinks";
import type { AppLink, AppLinkKey } from "@/config/AppLinks/AppLinks";
import type { ReactNode } from "react";

/**
 * This is a link that shows up in the Spotlight (Cmd+K) and is used
 * for navigation, similar to a NavbarLink.
 */
export type SpotlightLink = {
  link: AppLink;

  /** Description to include in Spotlight (Cmd+K) */
  spotlightDescription: string;
  icon: ReactNode;
};

type SpotlightLinkRecord = Partial<
  Record<
    AppLinkKey,
    /* oxlint-disable-next-line typescript/no-explicit-any --
       Link builders take differing params; parameters are contravariant */
    SpotlightLink | ((params: any) => SpotlightLink)
  >
>;

/** Spotlight links available to config callers. */
export const SpotlightLinks = {
  /** Home exposed by `SpotlightLinks`. */
  home: {
    link: AppLinks.home,
    spotlightDescription: "Go to home page",
    icon: NavbarLinks.home.icon,
  },
  /** Profile exposed by `SpotlightLinks`. */
  profile: (workspaceSlug: string) => {
    return {
      link: AppLinks.profile(workspaceSlug),
      spotlightDescription: "Go to profile page",
      icon: <IconUser size={24} stroke={1.5} />,
    };
  },
  /** Data manager home exposed by `SpotlightLinks`. */
  dataManagerHome: (workspaceSlug: string) => {
    return {
      link: AppLinks.dataImport(workspaceSlug),
      icon: NavbarLinks.dataImport(workspaceSlug).icon,
      spotlightDescription: "Go to the data import app",
    };
  },
  /** Data import exposed by `SpotlightLinks`. */
  dataImport: (workspaceSlug: string) => {
    return {
      link: AppLinks.dataImport(workspaceSlug),
      icon: <IconUpload size={24} stroke={1.5} />,
      spotlightDescription: "Go to the data import app",
    };
  },
  /** Data explorer exposed by `SpotlightLinks`. */
  dataExplorer: (workspaceSlug: string) => {
    return {
      link: AppLinks.dataExplorer(workspaceSlug),
      icon: NavbarLinks.dataExplorer(workspaceSlug).icon,
      spotlightDescription: "Go to the data explorer app",
    };
  },
  /** Ontology designer home exposed by `SpotlightLinks`. */
  ontologyDesignerHome: (workspaceSlug: string) => {
    return {
      link: AppLinks.ontologyDesignerHome(workspaceSlug),
      icon: NavbarLinks.ontologyDesignerHome(workspaceSlug).icon,
      spotlightDescription: "Go to Case Manager",
    };
  },
  /** Ontology designer creator view exposed by `SpotlightLinks`. */
  ontologyDesignerCreatorView: (workspaceSlug: string) => {
    return {
      link: AppLinks.ontologyDesignerCreatorView(workspaceSlug),
      icon: <IconPencilPlus size={24} stroke={1.5} />,
      spotlightDescription: "Go to the individual creator page",
    };
  },
} as const satisfies SpotlightLinkRecord;
