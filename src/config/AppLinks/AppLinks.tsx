import { t } from "@lingui/core/macro";
import { DATA_MANAGER_LINKS } from "./dataManagerLinks";
import type { LinkProps } from "@avandar/ui";
import type { Key } from "react";

/**
 * Configuration for a navigable link in the app.
 * These show up in the navbar.
 */
export type AppLink<
  To extends LinkProps["to"] = LinkProps["to"],
  Params extends LinkProps["params"] = LinkProps["params"],
> = {
  /** A unique React key to use in case we render in a list*/
  key: Key;
  to: NonNullable<To>;
  params?: Params;
  label: () => string;
  /**
   * Whether this destination is usable when the browser is offline.
   * Drive `<OfflineGated>` and similar offline-aware UI from this flag.
   * Read-only views backed by the persisted React Query cache or local
   * Dexie data are `true`; anything that needs a live Supabase / Postgres
   * round-trip is `false`. Default `false` (safe).
   */
  isAvailableOffline: boolean;
};

/**
 * Named map of static `AppLink` descriptors and parameterized link builders,
 * used to type-check `AppLinks` and split registries like `dataManagerLinks`.
 */
export type AppLinksRecord = Record<
  string,
  /* oxlint-disable-next-line typescript/no-explicit-any --
     Link builders take differing params; parameters are contravariant */
  AppLink | ((params: any) => AppLink)
>;

type IndividualManagerIndividualViewOptions = {
  workspaceSlug: string;
  conceptId: string;
  individualId: string;
  individualName: string;
};

/** App links available to app links callers. */
export const AppLinks = {
  // Root-level links
  /** Home exposed by `AppLinks`. */
  home: {
    key: "home",
    to: "/",
    label: (): string => {
      return t`Home`;
    },
    isAvailableOffline: false,
  },
  /** Signin exposed by `AppLinks`. */
  signin: {
    key: "signin",
    to: "/signin",
    label: (): string => {
      return t`Sign in`;
    },
    isAvailableOffline: false,
  },
  /** Invalid workspace exposed by `AppLinks`. */
  invalidWorkspace: {
    key: "invalid-workspace",
    to: "/invalid-workspace",
    label: (): string => {
      return t`Invalid workspace`;
    },
    isAvailableOffline: false,
  },
  /** Updates password. */
  updatePassword: {
    key: "update-password",
    to: "/update-password",
    label: (): string => {
      return t`Update password`;
    },
    isAvailableOffline: false,
  },

  // Workspace root link
  /** Workspace home exposed by `AppLinks`. */
  workspaceHome: (workspaceSlug: string) => {
    return {
      key: "workspace-home",
      to: "/$workspaceSlug",
      params: { workspaceSlug },
      label: (): string => {
        return t`Home`;
      },
      isAvailableOffline: true,
    };
  },

  // Profile links
  /** Profile exposed by `AppLinks`. */
  profile: (workspaceSlug: string) => {
    return {
      key: "profile",
      to: "/$workspaceSlug/profile",
      params: { workspaceSlug },
      label: (): string => {
        return t`Profile`;
      },
      isAvailableOffline: false,
    };
  },

  // Data Manager links
  ...DATA_MANAGER_LINKS,

  // Data Explorer links
  /** Data explorer exposed by `AppLinks`. */
  dataExplorer: (workspaceSlug: string) => {
    return {
      key: "data-explorer",
      to: "/$workspaceSlug/data-explorer",
      params: { workspaceSlug },
      label: (): string => {
        return t`Data Explorer`;
      },
      isAvailableOffline: true,
    };
  },

  // Dashboards links
  /** Dashboards exposed by `AppLinks`. */
  dashboards: (workspaceSlug: string) => {
    return {
      key: "dashboards",
      to: "/$workspaceSlug/dashboards",
      params: { workspaceSlug },
      label: (): string => {
        return t`Dashboards`;
      },
      isAvailableOffline: true,
    };
  },

  // Map links
  /** Map exposed by `AppLinks`. */
  map: (workspaceSlug: string) => {
    return {
      key: "map",
      to: "/$workspaceSlug/map",
      params: { workspaceSlug },
      label: (): string => {
        return t`Maps`;
      },
      isAvailableOffline: false,
    };
  },
  /** Builds the route for editing one map in a workspace. */
  mapEditor: ({
    workspaceSlug,
    mapId,
  }: {
    workspaceSlug: string;
    mapId: string;
  }) => {
    return {
      key: "mapEditor",
      to: "/$workspaceSlug/map/$mapId",
      params: { workspaceSlug, mapId },
      label: (): string => {
        return t`Map`;
      },
      isAvailableOffline: false,
    };
  },

  // Ontology Designer links
  /** Ontology designer home exposed by `AppLinks`. */
  ontologyDesignerHome: (workspaceSlug: string) => {
    return {
      key: "ontology-designer",
      to: "/$workspaceSlug/ontology-designer",
      params: { workspaceSlug },
      label: (): string => {
        return t`Case Manager`;
      },
      isAvailableOffline: false,
    };
  },
  /** Ontology designer concept view exposed by `AppLinks`. */
  ontologyDesignerConceptView: ({
    workspaceSlug,
    conceptId,
    conceptName,
  }: {
    workspaceSlug: string;
    conceptId: string;
    conceptName: string;
  }) => {
    return {
      key: `concept-${conceptId}`,
      to: "/$workspaceSlug/ontology-designer/$conceptId",
      params: {
        workspaceSlug,
        conceptId,
      },
      label: () => {
        return conceptName;
      },
      isAvailableOffline: false,
    };
  },
  /** Ontology designer creator view exposed by `AppLinks`. */
  ontologyDesignerCreatorView: (workspaceSlug: string) => {
    return {
      key: "concept-creator",
      to: "/$workspaceSlug/ontology-designer/concept-creator",
      params: { workspaceSlug },
      label: (): string => {
        return t`New case type`;
      },
      isAvailableOffline: false,
    };
  },

  // Individual Manager links
  /** Assigned to me exposed by `AppLinks`. */
  assignedToMe: (workspaceSlug: string) => {
    return {
      key: "assigned-to-me",
      to: "/$workspaceSlug/individual-manager/assigned",
      params: { workspaceSlug },
      label: (): string => {
        return t`Assigned to me`;
      },
      isAvailableOffline: false,
    };
  },
  /** Individual manager home exposed by `AppLinks`. */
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
      key: `individual-manager-${conceptId}`,
      to: "/$workspaceSlug/individual-manager/$conceptId",
      params: {
        workspaceSlug,
        conceptId,
      },
      label: () => {
        return conceptName;
      },
      isAvailableOffline: false,
    };
  },
  /** Individual manager individual view exposed by `AppLinks`. */
  individualManagerIndividualView: ({
    workspaceSlug,
    conceptId,
    individualId,
    individualName,
  }: IndividualManagerIndividualViewOptions) => {
    return {
      key: `individual-manager-${conceptId}-${individualId}`,
      to: "/$workspaceSlug/individual-manager/$conceptId/$individualId",
      params: {
        workspaceSlug,
        conceptId,
        individualId,
      },
      label: () => {
        return individualName;
      },
      isAvailableOffline: false,
    };
  },

  // Settings link
  /** Workspace settings exposed by `AppLinks`. */
  workspaceSettings: (workspaceSlug: string) => {
    return {
      key: "workspace-settings",
      to: "/$workspaceSlug/settings",
      params: { workspaceSlug },
      label: (): string => {
        return t`Settings`;
      },
      isAvailableOffline: true,
    };
  },
} as const satisfies AppLinksRecord;

/** Public type for app link key. */
export type AppLinkKey = keyof typeof AppLinks;
