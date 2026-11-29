import { useContext, type ReactNode } from "react";
import { FontHostContext } from "./FontHostContext";
import { useDocumentFontReadiness } from "./useDocumentFontReadiness";
import type { FontAssetDependency } from "../../videoTheme/typographyDependencies.types";

type Props = {
  assets: readonly FontAssetDependency[];
  requestKey: string;
  needsProductFonts?: boolean;
  children: ReactNode;
};

/**
 * Holds rendering of its children until required verified local font assets
 * are loaded in the active document, preventing fallback first frames across
 * Remotion render entries, live players, helper players, and thumbnails.
 */
export function FontReadinessGate({
  assets,
  requestKey,
  needsProductFonts,
  children,
}: Readonly<Props>): ReactNode {
  const { mode } = useContext(FontHostContext);
  const readiness = useDocumentFontReadiness({
    assets,
    requestKey,
    needsProductFonts,
  });
  if (readiness.status === "ready") {
    return children;
  }
  if (mode === "remotion") {
    return readiness.status === "error" ? null : children;
  }
  if (readiness.status === "error") {
    return (
      <p className="liveError" role="alert">
        {readiness.message}
      </p>
    );
  }
  return (
    <p className="liveError" role="status" aria-busy="true">
      Loading local fonts...
    </p>
  );
}
