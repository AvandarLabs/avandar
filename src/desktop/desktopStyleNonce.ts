const UNREPLACED_TAURI_STYLE_NONCE_TOKEN = "__TAURI_STYLE_NONCE__";

/**
 * Reads the per-load CSP style nonce injected by Tauri onto the document's
 * `<style data-ava-style-nonce>` element so Mantine style tags pass strict CSP.
 */
export function getDesktopStyleNonce(): string | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }

  const nonceElement = document.querySelector<HTMLStyleElement>(
    "style[data-ava-style-nonce]",
  );
  if (!nonceElement) {
    return undefined;
  }

  const rawNonce = nonceElement.nonce || nonceElement.getAttribute("nonce");
  if (!rawNonce) {
    return undefined;
  }

  const trimmedNonce = rawNonce.trim();
  if (
    trimmedNonce.length === 0 ||
    trimmedNonce === UNREPLACED_TAURI_STYLE_NONCE_TOKEN
  ) {
    return undefined;
  }

  return trimmedNonce;
}
