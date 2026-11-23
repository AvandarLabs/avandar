import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { DecisionFork } from "../../presets/DecisionFork/DecisionFork";
import { stockContracts } from "../../registry/stockContracts";
import { getChartSource } from "../chartSlots.fixtures";

const CONTRACT = stockContracts["decision-fork"];
function _source(font: string) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: { question: { family: font, lineHeight: 1.5 } },
                },
              },
            },
          },
        },
      ],
    },
  });
}

function _slots(
  input: unknown = CONTRACT.defaultInput,
  font = "figtreeStudio",
  source = _source(font),
) {
  assert.ok(
    CONTRACT.textLayout,
    "Decision Fork must declare every painted string",
  );
  return CONTRACT.textLayout.getSlots({
    input,
    theme: makeResolvedVideoThemeFromSource(source),
    canvas: { width: 960, height: 600 },
  });
}

function _render(
  input = CONTRACT.defaultInput,
  font = "figtreeStudio",
  frame = 150,
  source = _source(font),
) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(DecisionFork, {
        input,
        frame,
        accent: "#3caeff",
        id: "decision-fork",
      }),
    }),
  );
}

function _gapSource(font = "figtreeStudio", lineGap = 8) {
  return getScopedVideoThemeSource({
    outer: _source(font),
    inner: {
      patches: [
        { components: { DecisionFork: { defaultProps: { lineGap } } } },
      ],
    },
  });
}

/** Shared scoped inputs, slot production and SVG rendering for fork suites. */
export const DecisionForkTestFixtures = {
  /** The unchanged registered content contract used by every fork case. */
  contract: CONTRACT,
  /** Resolves the original curated family fixture with question typography. */
  source: _source,
  /** Produces the checked slots for the supplied input and effective scope. */
  slots: _slots,
  /** Renders the actual preset at an authored frame with that same scope. */
  render: _render,
  /** Adds an explicit authored line gap to the shared scoped fixture. */
  gapSource: _gapSource,
};
