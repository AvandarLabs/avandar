/**
 * Pure helper functions for `useDocumentFontReadiness` covering asset
 * filtering, synchronous cache hits, Remotion delay handles, and error state.
 */
import { cancelRender, continueRender, delayRender } from "remotion";
import { ensureFontAssets } from "./ensureFontAssets";
import {
  areFontAssetsLoadedInDocument,
  areProductFontsReadyInDocument,
} from "./fontCacheHelpers";
import { waitForProductFontReadiness } from "./waitForProductFontReadiness";
import type { FontAssetDependency } from "../../videoTheme/typographyDependencies.types";
import type {
  DocumentFontHost,
  FontHostConfig,
  FontHostMode,
  FontReadinessState,
} from "./fontReadiness.types";

/** Pending Remotion `delayRender` handle bound to one readiness key. */
export type PendingFontHandle = {
  requestKey: string;
  handle: number;
};

/** Last settled readiness state bound to its request key. */
export type SettledFontReadiness = {
  requestKey: string;
  state: FontReadinessState;
};

type LoadHostFontDependenciesOptions = {
  documentHost: DocumentFontHost;
  assets: readonly FontAssetDependency[];
  config: Readonly<FontHostConfig>;
  shouldWaitProduct: boolean;
};

type AcquireRemotionFontHandleOptions = {
  documentHost: DocumentFontHost | undefined;
  mode: FontHostMode;
  status: FontReadinessState["status"];
  effectiveKey: string;
  pendingHandleRef: { current: PendingFontHandle | undefined };
};

type ReportHostFontLoadErrorOptions = {
  error: unknown;
  mode: FontHostMode;
  effectiveKey: string;
  pendingHandleRef: { current: PendingFontHandle | undefined };
  onSettled: (settledReadiness: Readonly<SettledFontReadiness>) => void;
};

/** Filters bundled legacy fonts out on hosts that preserve legacy fallback. */
export function getEffectiveHostFontAssets(
  options: Readonly<{
    assets: readonly FontAssetDependency[];
    loadBundledLegacyFonts: boolean;
  }>,
): FontAssetDependency[] {
  return options.loadBundledLegacyFonts
    ? [...options.assets]
    : options.assets.filter((asset) => {
        return asset.source !== "bundled";
      });
}

/** True when all required fonts and optional product CSS are already loaded. */
export function isHostFontReadinessCached(
  options: Readonly<{
    documentHost: DocumentFontHost | undefined;
    assets: readonly FontAssetDependency[];
    shouldWaitProduct: boolean;
  }>,
): boolean {
  const { documentHost, assets, shouldWaitProduct } = options;
  if (!documentHost) {
    return true;
  }
  const hasFonts = areFontAssetsLoadedInDocument({
    document: documentHost,
    assets,
  });
  const hasProduct =
    !shouldWaitProduct || areProductFontsReadyInDocument(documentHost);
  return hasFonts && hasProduct;
}

/** Loads video font assets and optional product CSS fonts in parallel. */
export function loadHostFontDependencies(
  options: Readonly<LoadHostFontDependenciesOptions>,
): Promise<void> {
  const { documentHost, assets, config, shouldWaitProduct } = options;
  const videoFonts = ensureFontAssets({
    document: documentHost,
    assets,
    urlForAsset: config.urlForAsset,
  });
  const productFonts = shouldWaitProduct
    ? waitForProductFontReadiness(documentHost)
    : Promise.resolve();
  return Promise.all([videoFonts, productFonts]).then(() => {
    return undefined;
  });
}

/** Releases an active Remotion `delayRender` handle if still held. */
export function releasePendingFontHandle(handleRef: {
  current: PendingFontHandle | undefined;
}): void {
  const pending = handleRef.current;
  if (pending) {
    handleRef.current = undefined;
    continueRender(pending.handle);
  }
}

/** Acquires a synchronous Remotion `delayRender` handle while loading. */
export function acquireRemotionFontHandle(
  options: Readonly<AcquireRemotionFontHandleOptions>,
): void {
  const { documentHost, mode, status, effectiveKey, pendingHandleRef } =
    options;
  if (
    !documentHost ||
    mode !== "remotion" ||
    status !== "loading" ||
    pendingHandleRef.current?.requestKey === effectiveKey
  ) {
    return;
  }
  const previous = pendingHandleRef.current;
  pendingHandleRef.current = {
    requestKey: effectiveKey,
    handle: delayRender(`Load local fonts (${effectiveKey})`),
  };
  if (previous) {
    continueRender(previous.handle);
  }
}

/** Cancels Remotion rendering or reports browser font failure state. */
export function reportHostFontLoadError(
  options: Readonly<ReportHostFontLoadErrorOptions>,
): void {
  const { error, mode, effectiveKey, pendingHandleRef, onSettled } = options;
  const message = error instanceof Error ? error.message : String(error);
  if (mode === "remotion") {
    pendingHandleRef.current = undefined;
    cancelRender(error instanceof Error ? error : new Error(message));
    return;
  }
  onSettled({ requestKey: effectiveKey, state: { status: "error", message } });
}

/** Derives observable readiness state for the current request key. */
export function getCurrentFontReadinessState(
  options: Readonly<{
    isAlreadyLoaded: boolean;
    settled: Readonly<SettledFontReadiness>;
    effectiveKey: string;
  }>,
): FontReadinessState {
  if (options.isAlreadyLoaded) {
    return { status: "ready" };
  }
  return options.settled.requestKey === options.effectiveKey
    ? options.settled.state
    : { status: "loading" };
}
