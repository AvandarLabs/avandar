import {
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
  FontHostMode,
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
  isSettledError: boolean;
  pendingHandleRef: { current: PendingFontHandle | undefined };
  onSettled: (settledReadiness: Readonly<SettledFontReadiness>) => void;
};

type RemotionContinueEffectOptions = {
  mode: FontHostMode;
  status: FontReadinessState["status"];
  effectiveKey: string;
  pendingHandleRef: { current: PendingFontHandle | undefined };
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

type StartFontLoadOptions = {
  documentHost: DocumentFontHost;
  effectiveAssets: readonly FontAssetDependency[];
  config: Readonly<FontHostConfig>;
  effectiveKey: string;
  shouldWaitProduct: boolean;
  sequence: ReturnType<typeof createFontLoadSequence>;
  pendingHandleRef: { current: PendingFontHandle | undefined };
  onSettled: (settledReadiness: Readonly<SettledFontReadiness>) => void;
};

function _startFontLoad(options: Readonly<StartFontLoadOptions>): () => void {
  const {
    documentHost,
    effectiveAssets,
    config,
    effectiveKey,
    shouldWaitProduct,
    sequence,
    pendingHandleRef,
    onSettled,
  } = options;
  const token = sequence.begin();
  void loadHostFontDependencies({
    documentHost,
    assets: effectiveAssets,
    config,
    shouldWaitProduct,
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
          mode: config.mode,
          effectiveKey,
          pendingHandleRef,
          onSettled,
        });
      }
    },
  );
  return () => {
    sequence.cancel();
  };
}

function useLatestFontLoadInputs(
  options: Readonly<{
    effectiveAssets: readonly FontAssetDependency[];
    config: Readonly<FontHostConfig>;
  }>,
): {
  current: {
    effectiveAssets: readonly FontAssetDependency[];
    config: Readonly<FontHostConfig>;
  };
} {
  const { effectiveAssets, config } = options;
  const latestRef = useRef({ effectiveAssets, config });
  useEffect(() => {
    latestRef.current = { effectiveAssets, config };
  }, [effectiveAssets, config]);
  return latestRef;
}

function useFontLoadEffect(options: Readonly<FontLoadEffectOptions>): void {
  const sequenceRef = useRef<
    ReturnType<typeof createFontLoadSequence> | undefined
  >(undefined);
  const latestRef = useLatestFontLoadInputs({
    effectiveAssets: options.effectiveAssets,
    config: options.config,
  });
  const {
    documentHost,
    effectiveKey,
    isAlreadyLoaded,
    isSettledError,
    shouldWaitProduct,
    pendingHandleRef,
    onSettled,
  } = options;
  const { mode } = options.config;
  useEffect(
    function loadRequiredDocumentFonts() {
      if (!documentHost || isAlreadyLoaded || isSettledError) {
        return undefined;
      }
      sequenceRef.current ??= createFontLoadSequence();
      return _startFontLoad({
        documentHost,
        effectiveAssets: latestRef.current.effectiveAssets,
        config: latestRef.current.config,
        effectiveKey,
        shouldWaitProduct,
        sequence: sequenceRef.current,
        pendingHandleRef,
        onSettled,
      });
    },
    [
      documentHost,
      effectiveKey,
      isAlreadyLoaded,
      isSettledError,
      mode,
      shouldWaitProduct,
      pendingHandleRef,
      onSettled,
      latestRef,
    ],
  );
}

const useIsomorphicLayoutEffect =
  typeof document === "undefined" ? useEffect : useLayoutEffect;

function useRemotionContinueEffect(
  options: Readonly<
    RemotionContinueEffectOptions & {
      documentHost: DocumentFontHost | undefined;
    }
  >,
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
