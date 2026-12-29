import { CURRENT_SCHEMA_VERSION } from "$/models/Dashboard/DashboardConfig/constants.ts";

// TODO(jpsyx): refactor this mess of slop
/** Creates empty dashboard data with the supplied title. */
export function createInitialDashboardPuckData(options: {
  dashboardTitle: string;
  // TODO(jpsyx): remove `any` usage here. It should return AvaPageData
  // somehow but still remain in `shared` directory.
  /* oxlint-disable-next-line typescript/no-explicit-any --
     `AvaPageData` lives in `src`, which `shared` cannot import */
}): any {
  return {
    root: {
      props: {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        author: "",
        containerMaxWidth: { unit: "%", value: 100 },
        horizontalPadding: "md",
        isAuthorHidden: false,
        isPublishedAtHidden: false,
        isSubtitleHidden: false,
        isTitleHidden: false,
        publishedAt: "",
        subtitle: "",
        title: options.dashboardTitle,
        verticalPadding: "lg",
      },
    },
    content: [],
  };
}

/** Supplies initial configurations when creating dashboards. */
export const DashboardConfigs = {
  // TODO(jpsyx): remove `any` usage here. It should return AvaPageData
  // somehow but still remain in `shared` directory.
  /** Creates dashboard data for a fresh, untitled dashboard. */
  /* oxlint-disable-next-line typescript/no-explicit-any --
     `AvaPageData` lives in `src`, which `shared` cannot import */
  makeEmpty: (): any => {
    return createInitialDashboardPuckData({
      dashboardTitle: "Untitled dashboard",
    });
    // TODO(jpsyx): change DashboardConfig to be a Puck config
    /*
    return Models.make("DashboardConfig", {
      id: crypto.randomUUID() as DashboardConfigId,
      version: 1,
      queries: {},
      widgets: {},
    });
    */
  },
};
