import { createRequire } from "node:module";

const ROOT = process.cwd();
const require = createRequire(`${ROOT}/package.json`);
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const CLASSIC_THEME = require(`${ROOT}/themes/classic.theme.json`);

function _load(path: string) {
  return import(`${ROOT}/src/${path}`);
}

const [
  { stockContracts },
  { getStockRequestTextFitReport },
  { StockGraphic },
  { VideoThemeProvider },
  { BUILT_IN_VIDEO_THEMES },
  { VideoThemeSnapshots },
] = await Promise.all([
  _load("stock/registry/stockContracts"),
  _load("showcase/textFit/getStockRequestTextFitReport"),
  _load("stock/StockGraphic/StockGraphic"),
  _load("videoTheme/VideoThemeProvider/VideoThemeProvider"),
  _load(
    "videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments",
  ),
  _load("videoTheme/VideoThemeSnapshots/VideoThemeSnapshots"),
]);

/**
 * What the gate loads from the app it runs in, resolved from the working
 * directory: the app root, React's element and static markup renderers, the
 * classic theme document and the producer modules it measures.
 */
export const GateRuntime = {
  root: ROOT,
  createElement,
  renderToStaticMarkup,
  classicTheme: CLASSIC_THEME,
  stockContracts,
  getStockRequestTextFitReport,
  StockGraphic,
  VideoThemeProvider,
  builtInVideoThemes: BUILT_IN_VIDEO_THEMES,
  VideoThemeSnapshots,
};
