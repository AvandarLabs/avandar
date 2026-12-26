import chromeCss from "@/views/GisApp/shell/MapShell/MapShell.module.css";
import skipLinksCss from "@/views/GisApp/shell/SkipLinks/SkipLinks.module.css";

const TRANSPARENT_CHROME_CLASSES = [
  chromeCss.mapShellChrome!,
  chromeCss.mapShellTopBar!,
  chromeCss.mapShellLeftColumn!,
  chromeCss.mapShellRightColumn!,
  chromeCss.mapShellBottomLeft!,
  chromeCss.mapShellBottomCenter!,
  chromeCss.mapShellFirstRun!,
  skipLinksCss.skipLinks!,
];

function _isTransparentChrome(element: Element): boolean {
  return TRANSPARENT_CHROME_CLASSES.some((className) => {
    return element.classList.contains(className);
  });
}

function _hitsCanvas({
  element,
  x,
  y,
}: {
  element: HTMLCanvasElement;
  x: number;
  y: number;
}): boolean {
  const document = element.ownerDocument;
  const hit = document.elementFromPoint(x, y);
  if (hit === element) {
    return true;
  }
  if (!hit || !_isTransparentChrome(hit)) {
    return false;
  }
  // The top-bar layout covers its full row without painting the gap between
  // clusters. Check behind such wrappers for any actual painted content.
  if (typeof document.elementsFromPoint !== "function") {
    return true;
  }
  return (
    document.elementsFromPoint(x, y).find((target) => {
      return !_isTransparentChrome(target);
    }) === element
  );
}

function _isMarkerExposed({
  element,
  marker,
}: {
  element: HTMLCanvasElement;
  marker: DOMRect;
}): boolean {
  const document = element.ownerDocument;
  if (!element.isConnected || typeof document.elementFromPoint !== "function") {
    // Detached canvases still have a deterministic geometric preview result.
    return true;
  }
  const insetX = Math.min(1, marker.width / 2);
  const insetY = Math.min(1, marker.height / 2);
  // The noninteractive marker lets hit testing reach the map or its chrome.
  const samplesX = [
    marker.left + insetX,
    marker.left + marker.width / 2,
    marker.right - insetX,
  ];
  const samplesY = [
    marker.top + insetY,
    marker.top + marker.height / 2,
    marker.bottom - insetY,
  ];
  return samplesX.every((x) => {
    return samplesY.every((y) => {
      return _hitsCanvas({ element, x, y });
    });
  });
}

function _getObstacles(element: HTMLCanvasElement): DOMRect[] {
  const chrome = element
    .closest(`.${chromeCss.mapShellSurface}`)
    ?.querySelector(`.${chromeCss.mapShellChrome}`);
  const content = Array.from(chrome?.children ?? []).flatMap((child) => {
    return _isTransparentChrome(child) ? Array.from(child.children) : [child];
  });
  return content
    .filter((child) => {
      return getComputedStyle(child).visibility !== "hidden";
    })
    .map((child) => {
      return child.getBoundingClientRect();
    })
    .filter((bounds) => {
      return bounds.width > 0 && bounds.height > 0;
    });
}

/** Reads painted map chrome to test and place temporary address markers. */
export const AddressPreviewChrome = {
  /** Checks actual browser occlusion at points across a projected marker. */
  isMarkerExposed: _isMarkerExposed,
  /** Measures actual painted chrome children for choosing a preview target. */
  getObstacles: _getObstacles,
};
