import { CURRENT_SCHEMA_VERSION } from "$/models/DataPage/DataPageConfig/constants.ts";

// TODO(jpsyx): refactor this mess of slop
/** Creates empty data page data with the supplied title. */
export function createInitialDataPagePuckData(options: {
  dataPageTitle: string;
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
        title: options.dataPageTitle,
        verticalPadding: "lg",
      },
    },
    content: [],
  };
}

/** Supplies initial configurations when creating data pages. */
export const DataPageConfigs = {
  // TODO(jpsyx): remove `any` usage here. It should return AvaPageData
  // somehow but still remain in `shared` directory.
  /** Creates data page data for a fresh, untitled data page. */
  /* oxlint-disable-next-line typescript/no-explicit-any --
     `AvaPageData` lives in `src`, which `shared` cannot import */
  makeEmpty: (): any => {
    return createInitialDataPagePuckData({
      dataPageTitle: "Untitled dashboard",
    });
    // TODO(jpsyx): change DataPageConfig to be a Puck config
    /*
    return Models.make("DataPageConfig", {
      id: crypto.randomUUID() as DataPageConfigId,
      version: 1,
      queries: {},
      widgets: {},
    });
    */
  },
};
