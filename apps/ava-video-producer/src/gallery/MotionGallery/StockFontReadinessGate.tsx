import { useMemo, type ReactNode } from "react";
import { getFontDependenciesFromStockSource } from "../../showcase/fontDependencies/hostFontDependencyHelpers";
import { FontReadinessGate } from "../../textMetrics/loading/FontReadinessGate";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { useVideoThemeContext } from "../../videoTheme/videoThemeHelpers";
import type { StockRequest } from "../../stock/contracts/StockContract.types";

type Props = {
  request: Readonly<StockRequest>;
  children: ReactNode;
};

/**
 * Waits for verified local fonts required by a stock preview inside the
 * active `VideoThemeContext` before painting the live SVG thumbnail or dialog.
 */
export function StockFontReadinessGate({
  request,
  children,
}: Readonly<Props>): ReactNode {
  const ambient = useVideoThemeContext();
  const source = ambient?.source ?? DEFAULT_VIDEO_THEME_SOURCE;
  const dependencies = useMemo(() => {
    return getFontDependenciesFromStockSource({ source, request });
  }, [source, request]);
  return (
    <FontReadinessGate
      assets={dependencies.assets}
      requestKey={dependencies.filmFontSignature}
    >
      {children}
    </FontReadinessGate>
  );
}
