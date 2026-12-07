import { createElement } from "react";
import { parseStockInput } from "../../contracts/parseStockInput/parseStockInput";
import { PaintMeasuredTextFitContext } from "../../textFit/usePaintMeasuredTextFit";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockInputByPreset,
  StockPresetId,
} from "../../contracts/StockContract.types";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { ComponentType } from "react";

/** Retains each preset and renderer input relationship at registration. */
export function makeStockRendererFromComponent<Id extends StockPresetId>({
  preset,
  Renderer,
}: Readonly<{
  preset: Id;
  Renderer: ComponentType<GraphicProps & { input: StockInputByPreset[Id] }>;
}>): (
  props: GraphicProps,
  rawInput?: unknown,
  theme?: ResolvedVideoTheme,
) => React.JSX.Element {
  return (props, rawInput) => {
    const graphic = createElement(Renderer, {
      ...props,
      input: parseStockInput({ preset: preset, rawInput: rawInput }),
    });
    return createElement(PaintMeasuredTextFitContext.Provider, {
      value: true,
      children: graphic,
    });
  };
}
