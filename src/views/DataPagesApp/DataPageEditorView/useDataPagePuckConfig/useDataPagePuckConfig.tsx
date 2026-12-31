import { msg } from "@lingui/core/macro";
import { useMemo } from "react";
import { useDataVizPBlockConfig } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/useDataVizPBlockConfig";
import { useFilterPBlockConfig } from "@/views/DataPagesApp/AvaPage/pblocks/FilterPBlock/useFilterPBlockConfig";
import { useMapPBlockConfig } from "@/views/DataPagesApp/AvaPage/pblocks/MapPBlock/useMapPBlockConfig";
import { useContainerMaxWidthPFieldConfig } from "@/views/DataPagesApp/AvaPage/pfields/ContainerMaxWidthPField/useContainerMaxWidthPFieldConfig";
import { DataPageDesignTokens } from "@/views/DataPagesApp/AvaPage/utils/DataPageDesignTokens/DataPageDesignTokens";
import { createCalloutBlockConfig } from "./createCalloutBlockConfig";
import { createCardConfig } from "./createCardConfig";
import { createCodeBlockConfig } from "./createCodeBlockConfig";
import { createColumnsConfig } from "./createColumnsConfig";
import { createDataPageRootConfig } from "./createDataPageRootConfig";
import { createDividerBlockConfig } from "./createDividerBlockConfig";
import { createEmbedBlockConfig } from "./createEmbedBlockConfig";
import { createFigureBlockConfig } from "./createFigureBlockConfig";
import { createGridConfig } from "./createGridConfig";
import { createHeadingBlockConfig } from "./createHeadingBlockConfig";
import { createListBlockConfig } from "./createListBlockConfig";
import { createParagraphBlockConfig } from "./createParagraphBlockConfig";
import { createQuoteBlockConfig } from "./createQuoteBlockConfig";
import { createSectionConfig } from "./createSectionConfig";
import { createSidebarLayoutConfig } from "./createSidebarLayoutConfig";
import { createTableBlockConfig } from "./createTableBlockConfig";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AvaPageConfig } from "@/views/DataPagesApp/AvaPage/AvaPage.types";
import type { I18n } from "@lingui/core";

function _createDataPageCategories(i18n: I18n): AvaPageConfig["categories"] {
  // Dictionary of categories (the left sidebar in the editor) for organizing
  // draggable pblocks.
  return {
    layout: {
      title: i18n._(msg`Layout`),
      defaultExpanded: true,
      components: ["Section", "Columns", "Grid", "SidebarLayout"],
    },
    content: {
      title: i18n._(msg`Content`),
      defaultExpanded: true,
      components: [
        "DataViz",
        "Filter",
        "Map",
        "Card",
        "CalloutBlock",
        "CodeBlock",
        "HeadingBlock",
        "ParagraphBlock",
        "ListBlock",
        "QuoteBlock",
        "TableBlock",
        "DividerBlock",
      ],
    },
    media: {
      title: i18n._(msg`Media`),
      components: ["FigureBlock", "EmbedBlock"],
    },
  };
}

function _createDataPageComponents(options: {
  i18n: I18n;
  dataVizFieldConfig: AvaPageConfig["components"]["DataViz"];
  filterFieldConfig: AvaPageConfig["components"]["Filter"];
  mapFieldConfig: AvaPageConfig["components"]["Map"];
}): AvaPageConfig["components"] {
  const { i18n, dataVizFieldConfig, filterFieldConfig, mapFieldConfig } =
    options;
  return {
    Section: createSectionConfig({ i18n }),
    Columns: createColumnsConfig({ i18n }),
    SidebarLayout: createSidebarLayoutConfig({ i18n }),
    Grid: createGridConfig({ i18n }),
    Card: createCardConfig({ i18n }),
    DataViz: dataVizFieldConfig,
    Filter: filterFieldConfig,
    Map: mapFieldConfig,
    HeadingBlock: createHeadingBlockConfig({ i18n }),
    ParagraphBlock: createParagraphBlockConfig({ i18n }),
    QuoteBlock: createQuoteBlockConfig({ i18n }),
    DividerBlock: createDividerBlockConfig({ i18n }),
    FigureBlock: createFigureBlockConfig({ i18n }),
    CalloutBlock: createCalloutBlockConfig({ i18n }),
    ListBlock: createListBlockConfig({ i18n }),
    CodeBlock: createCodeBlockConfig({ i18n }),
    EmbedBlock: createEmbedBlockConfig({ i18n }),
    TableBlock: createTableBlockConfig({ i18n }),
  };
}

/**
 * Builds the Puck `AvaPageConfig` for a data page. Calls hooks for theme /
 * typography options and pblock/pfield configs, then memoizes the resulting
 * config so the Puck editor doesn't see a fresh reference on every render.
 */
export function useDataPagePuckConfig(options: {
  dataPageTitle: string;
  workspaceId: Workspace.Id | undefined;
  dataPageId: DataPage.Id;
  i18n: I18n;
}): AvaPageConfig {
  const { dataPageTitle, workspaceId, dataPageId, i18n } = options;
  const themeOptions = DataPageDesignTokens.useThemeOptions();
  const typographyOptions = DataPageDesignTokens.useTypographyOptions();
  const dataVizFieldConfig = useDataVizPBlockConfig({
    dataPageTitle,
    workspaceId,
    dataPageId,
  });
  const filterFieldConfig = useFilterPBlockConfig();
  const mapFieldConfig = useMapPBlockConfig();
  const containerMaxWidthFieldConfig = useContainerMaxWidthPFieldConfig();
  return useMemo<AvaPageConfig>(() => {
    return {
      root: createDataPageRootConfig({
        i18n,
        dataPageTitle,
        themeOptions,
        typographyOptions,
        containerMaxWidthFieldConfig,
      }),
      categories: _createDataPageCategories(i18n),
      components: _createDataPageComponents({
        i18n,
        dataVizFieldConfig,
        filterFieldConfig,
        mapFieldConfig,
      }),
    };
  }, [
    dataPageTitle,
    i18n,
    themeOptions,
    typographyOptions,
    dataVizFieldConfig,
    filterFieldConfig,
    mapFieldConfig,
    containerMaxWidthFieldConfig,
  ]);
}

export { getDataPageTitleFromPuckData } from "./DataPageConfigHelpers";
