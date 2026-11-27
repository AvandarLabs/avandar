import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { createFontLoadSequence } from "./createFontLoadSequence";
import { FontHostContext } from "./FontHostContext";
import {
  acquireRemotionFontHandle,
  getCurrentFontReadinessState,
  getEffectiveHostFontAssets,
  isHostFontReadinessCached,
  loadHostFontDependencies,
  releasePendingFontHandle,
  reportHostFontLoadError,
  type PendingFontHandle,
  type SettledFontReadiness,
} from "./fontReadinessHookHelpers";
import type { FontAssetDependency } from "../../videoTheme/typographyDependencies.types";
import type {
  DocumentFontHost,
  FontHostConfig,
  FontReadinessState,
} from "./fontReadiness.types";

type UseDocumentFontReadinessOptions = {
  assets: readonly FontAssetDependency[];
  requestKey: string;
  needsProductFonts?: boolean;
};

type PreparedFontRequest = {
  config: Readonly<FontHostConfig>;
  documentHost: DocumentFontHost | undefined;
  effectiveAssets: FontAssetDependency[];
  shouldWaitProduct: boolean;
  effectiveKey: string;
  isAlreadyLoaded: boolean;
};

type FontLoadEffectOptions = PreparedFontRequest & {
  pendingHandleRef: { current: PendingFontHandle | undefined };
  onSettled: (next: Readonly<SettledFontReadiness>) => void;
};

function usePreparedFontRequest(
  options: Readonly<UseDocumentFontReadinessOptions>,
): PreparedFontRequest {
  const config = useContext(FontHostContext);
  const documentHost: DocumentFontHost | undefined =
    typeof document === "undefined" ? undefined : document;
  const effectiveAssets = useMemo(() => {
    return getEffectiveHostFontAssets({
      assets: options.assets,
      loadBundledLegacyFonts: config.loadBundledLegacyFonts,
    });
  }, [options.assets, config.loadBundledLegacyFonts]);
  const shouldWaitProduct = Boolean(
    config.waitForProductFonts && options.needsProductFonts,
  );
  const effectiveKey = `${options.requestKey}:${shouldWaitProduct ? "p" : "v"}:${config.loadBundledLegacyFonts ? "b" : "c"}`;
  const isAlreadyLoaded = isHostFontReadinessCached({
    documentHost,
    assets: effectiveAssets,
    shouldWaitProduct,
  });
  return {
    config,
    documentHost,
    effectiveAssets,
    shouldWaitProduct,
    effectiveKey,
    isAlreadyLoaded,
  };
}

function useFontLoadEffect(options: Readonly<FontLoadEffectOptions>): void {
  const sequenceRef = useRef(createFontLoadSequence());
  useEffect(() => {
    const { documentHost, isAlreadyLoaded, effectiveKey, onSettled } = options;
    if (!documentHost || isAlreadyLoaded) {
      return undefined;
    }
    const sequence = sequenceRef.current;
    const token = sequence.begin();
    void loadHostFontDependencies({
      documentHost,
      assets: options.effectiveAssets,
      config: options.config,
      shouldWaitProduct: options.shouldWaitProduct,
    }).then(
      () => {
        if (sequence.isCurrent(token)) {
          onSettled({ requestKey: effectiveKey, state: { status: "ready" } });
        }
      },
      (error: unknown) => {
        if (sequence.isCurrent(token)) {
          reportHostFontLoadError({
            error,
            mode: options.config.mode,
            effectiveKey,
            pendingHandleRef: options.pendingHandleRef,
            onSettled,
          });
        }
      },
    );
    return () => {
      sequence.cancel();
    };
  }, [options]);
}

function useRemotionContinueEffect(
  options: Readonly<{
    mode: FontHostConfig["mode"];
    status: FontReadinessState["status"];
    effectiveKey: string;
    pendingHandleRef: { current: PendingFontHandle | undefined };
  }>,
): void {
  const { mode, status, effectiveKey, pendingHandleRef } = options;
  useEffect(() => {
    if (
      mode === "remotion" &&
      status === "ready" &&
      pendingHandleRef.current?.requestKey === effectiveKey
    ) {
      releasePendingFontHandle(pendingHandleRef);
    }
  }, [mode, status, effectiveKey, pendingHandleRef]);
  useEffect(() => {
    return () => {
      releasePendingFontHandle(pendingHandleRef);
    };
  }, [pendingHandleRef]);
}

/**
 * Loads required local font assets for the active document and gates capture
 * or browser presentation until the current request's verified faces are ready.
 *
 * In `remotion` host mode it acquires `delayRender`, continues only after the
 * ready subtree commits, and calls `cancelRender` on failure. In `browser`
 * mode it returns loading, ready, or named error state while dropping stale
 * settlements for superseded selections.
 */
export function useDocumentFontReadiness(
  options: Readonly<UseDocumentFontReadinessOptions>,
): FontReadinessState {
  const prepared = usePreparedFontRequest(options);
  const [settled, setSettled] = useState<SettledFontReadiness>(() => {
    return {
      requestKey: prepared.effectiveKey,
      state: prepared.isAlreadyLoaded
        ? { status: "ready" }
        : { status: "loading" },
    };
  });
  const pendingHandleRef = useRef<PendingFontHandle | undefined>(undefined);
  const currentState = getCurrentFontReadinessState({
    isAlreadyLoaded: prepared.isAlreadyLoaded,
    settled,
    effectiveKey: prepared.effectiveKey,
  });
  acquireRemotionFontHandle({
    documentHost: prepared.documentHost,
    mode: prepared.config.mode,
    status: currentState.status,
    effectiveKey: prepared.effectiveKey,
    pendingHandleRef,
  });
  const effectOptions = useMemo(() => {
    return { ...prepared, pendingHandleRef, onSettled: setSettled };
  }, [prepared]);
  useFontLoadEffect(effectOptions);
  useRemotionContinueEffect({
    mode: prepared.config.mode,
    status: currentState.status,
    effectiveKey: prepared.effectiveKey,
    pendingHandleRef,
  });
  return currentState;
}
