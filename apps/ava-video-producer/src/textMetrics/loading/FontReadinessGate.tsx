import { useContext, type ReactNode } from "react";
import { FontHostContext } from "./FontHostContext";
import { useDocumentFontReadiness } from "./useDocumentFontReadiness";

type Props = {
  needsProductFonts?: boolean;
  children: ReactNode;
};

/**
 * Holds rendering of its children until every face of the host's font set is
 * verified and loaded in the active document, plus the product's CSS fonts
 * when the film needs them, preventing fallback first frames across Remotion
 * render entries, live players, helper players, and thumbnails.
 */
export function FontReadinessGate({
  needsProductFonts,
  children,
}: Readonly<Props>): ReactNode {
  const { mode } = useContext(FontHostContext);
  const readiness = useDocumentFontReadiness({ needsProductFonts });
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
