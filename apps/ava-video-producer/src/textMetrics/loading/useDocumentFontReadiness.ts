import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { VideoFontSet } from "../../videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet";
import { FontHostContext } from "./FontHostContext";
import {
  acquireRemotionFontHandle,
  getCurrentFontReadinessState,
  isHostFontReadinessCached,
  loadHostFonts,
  releasePendingFontHandle,
  reportHostFontLoadError,
  type PendingFontHandle,
  type SettledFontReadiness,
} from "./fontReadinessHookHelpers";
import type { FontAssetDependency } from "../../videoTheme/typographyDependencies.types";
import type {
  DocumentFontHost,
  FontHostConfig,
  FontHostMode,
  FontReadinessState,
} from "./fontReadiness.types";

type UseDocumentFontReadinessOptions = {
  needsProductFonts?: boolean;
};

type PendingHandleRef = { current: PendingFontHandle | undefined };

type PreparedFontRequest = {
  config: Readonly<FontHostConfig>;
  documentHost: DocumentFontHost | undefined;
  assets: readonly FontAssetDependency[];
  shouldWaitProduct: boolean;
  effectiveKey: string;
  isAlreadyLoaded: boolean;
};

type StartFontLoadOptions = {
  documentHost: DocumentFontHost;
  assets: readonly FontAssetDependency[];
  config: Readonly<FontHostConfig>;
  effectiveKey: string;
  shouldWaitProduct: boolean;
  pendingHandleRef: PendingHandleRef;
  onSettled: (settledReadiness: Readonly<SettledFontReadiness>) => void;
};

type FontLoadEffectOptions = PreparedFontRequest & {
  isSettledError: boolean;
  pendingHandleRef: PendingHandleRef;
  onSettled: (settledReadiness: Readonly<SettledFontReadiness>) => void;
};

type RemotionContinueEffectOptions = {
  documentHost: DocumentFontHost | undefined;
  mode: FontHostMode;
  status: FontReadinessState["status"];
  effectiveKey: string;
  pendingHandleRef: PendingHandleRef;
};

function usePreparedFontRequest(
  options: Readonly<UseDocumentFontReadinessOptions>,
): PreparedFontRequest {
  const config = useContext(FontHostContext);
  const documentHost: DocumentFontHost | undefined =
    typeof document === "undefined" ? undefined : document;
  const assets = VideoFontSet.getHostAssets({
    loadBundledLegacyFonts: config.loadBundledLegacyFonts,
  });
  const shouldWaitProduct = Boolean(
    config.waitForProductFonts && options.needsProductFonts,
  );
  const effectiveKey = `${shouldWaitProduct ? "p" : "v"}:${config.loadBundledLegacyFonts ? "b" : "c"}`;
  const isAlreadyLoaded = isHostFontReadinessCached({
    documentHost,
    assets,
    shouldWaitProduct,
  });
  return {
    config,
    documentHost,
    assets,
    shouldWaitProduct,
    effectiveKey,
    isAlreadyLoaded,
  };
}

/**
 * Starts one load and returns its cleanup. A cleared `isActive` flag drops
 * the settlement of a load whose effect was superseded, for example when
 * `needsProductFonts` toggles mid-load.
 */
function _startFontLoad(options: Readonly<StartFontLoadOptions>): () => void {
  const { config, effectiveKey, pendingHandleRef, onSettled } = options;
  let isActive = true;
  void loadHostFonts({
    documentHost: options.documentHost,
    assets: options.assets,
    config,
    shouldWaitProduct: options.shouldWaitProduct,
  }).then(
    () => {
      if (isActive) {
        onSettled({ requestKey: effectiveKey, state: { status: "ready" } });
      }
    },
    (error: unknown) => {
      if (isActive) {
        reportHostFontLoadError({
          error,
          mode: config.mode,
          effectiveKey,
          pendingHandleRef,
          onSettled,
        });
      }
    },
  );
  return () => {
    isActive = false;
  };
}

function useFontLoadEffect(options: Readonly<FontLoadEffectOptions>): void {
  const {
    documentHost,
    assets,
    config,
    effectiveKey,
    isAlreadyLoaded,
    isSettledError,
    shouldWaitProduct,
    pendingHandleRef,
    onSettled,
  } = options;
  useEffect(
    function loadHostFontSet() {
      if (!documentHost || isAlreadyLoaded || isSettledError) {
        return undefined;
      }
      return _startFontLoad({
        documentHost,
        assets,
        config,
        effectiveKey,
        shouldWaitProduct,
        pendingHandleRef,
        onSettled,
      });
    },
    [
      documentHost,
      assets,
      config,
      effectiveKey,
      isAlreadyLoaded,
      isSettledError,
      shouldWaitProduct,
      pendingHandleRef,
      onSettled,
    ],
  );
}

const useIsomorphicLayoutEffect =
  typeof document === "undefined" ? useEffect : useLayoutEffect;

function useRemotionContinueEffect(
  options: Readonly<RemotionContinueEffectOptions>,
): void {
  const { documentHost, mode, status, effectiveKey, pendingHandleRef } =
    options;
  useIsomorphicLayoutEffect(
    function acquireRemotionFontHandleOnCommit() {
      acquireRemotionFontHandle({
        documentHost,
        mode,
        status,
        effectiveKey,
        pendingHandleRef,
      });
    },
    [documentHost, mode, status, effectiveKey, pendingHandleRef],
  );
  useEffect(
    function continueRemotionRenderWhenFontsReady() {
      if (
        mode === "remotion" &&
        status === "ready" &&
        pendingHandleRef.current
      ) {
        releasePendingFontHandle(pendingHandleRef);
      }
    },
    [mode, status, effectiveKey, pendingHandleRef],
  );
  useEffect(
    function releaseRemotionHandleOnUnmount() {
      return () => {
        releasePendingFontHandle(pendingHandleRef);
      };
    },
    [pendingHandleRef],
  );
}

/**
 * Loads the host's font set into the active document and gates capture or
 * browser presentation until every face is verified and loaded, plus the
 * product's CSS fonts when `needsProductFonts` is set on a host that waits
 * for them.
 *
 * In `remotion` host mode it acquires `delayRender`, continues only after the
 * ready subtree commits, and calls `cancelRender` on failure. In `browser`
 * mode it returns loading, ready, or named error state. A document that
 * already holds the set starts in `ready`.
 */
export function useDocumentFontReadiness(
  options: Readonly<UseDocumentFontReadinessOptions> = {},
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
  useFontLoadEffect({
    ...prepared,
    isSettledError:
      settled.requestKey === prepared.effectiveKey &&
      settled.state.status === "error",
    pendingHandleRef,
    onSettled: setSettled,
  });
  useRemotionContinueEffect({
    documentHost: prepared.documentHost,
    mode: prepared.config.mode,
    status: currentState.status,
    effectiveKey: prepared.effectiveKey,
    pendingHandleRef,
  });
  return currentState;
}
