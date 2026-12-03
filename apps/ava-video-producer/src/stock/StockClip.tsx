import { useMemo, type ReactNode } from "react";
import { useCurrentFrame } from "remotion";
import { getFontDependenciesFromStockRequest } from "../showcase/fontDependencies/hostFontDependencyHelpers";
import { assertTextFitReport } from "../showcase/textFit/assertTextFitReport";
import { getStockRequestTextFitReport } from "../showcase/textFit/getStockRequestTextFitReport";
import { FontReadinessGate } from "../textMetrics/loading/FontReadinessGate";
import { VideoThemeProvider } from "../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { StockGraphic } from "./StockGraphic/StockGraphic";
import type { VideoThemeSnapshot } from "../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { StockRequest } from "./contracts/StockContract.types";

/** A stock request and the theme the `motion` CLI renders it in. */
export type Props = StockRequest & {
  theme?: VideoThemeSnapshot;
};
/**
 * Standalone composition picture shares the gallery's validated SVG renderer.
 */
export function StockClip(props: Readonly<Props>): ReactNode {
  const { theme, preset, schemaVersion, input, accent, background } = props;
  const frame = useCurrentFrame();
  const request = useMemo(() => {
    return {
      preset,
      schemaVersion,
      input,
      accent,
      background,
    } as StockRequest;
  }, [preset, schemaVersion, input, accent, background]);
  const dependencies = useMemo(() => {
    return getFontDependenciesFromStockRequest({ request, theme });
  }, [request, theme]);
  useMemo(() => {
    return assertTextFitReport(
      getStockRequestTextFitReport({
        request,
        theme,
        revision: dependencies.filmFontSignature,
      }),
    );
  }, [request, theme, dependencies.filmFontSignature]);
  return (
    <FontReadinessGate
      assets={dependencies.assets}
      requestKey={dependencies.filmFontSignature}
    >
      <VideoThemeProvider
        source={VideoThemeSnapshots.toSource({
          snapshot: theme,
          overrideIds: [preset],
        })}
        element="none"
      >
        <StockGraphic {...request} frame={frame} width={1280} height={800} />
      </VideoThemeProvider>
    </FontReadinessGate>
  );
}
