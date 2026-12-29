import { createContext, useContext, useMemo } from "react";
import { DesktopAuthProvider } from "$/platform/desktop/DesktopAuthProvider";
import { DesktopDatasetBlobStore } from "$/platform/desktop/DesktopDatasetBlobStore";
import { DesktopDuckDbClient } from "$/platform/desktop/DesktopDuckDbClient";
import { isDesktopHost } from "$/platform/waitForPlatform/waitForPlatform";
import { usePlatformInfo } from "@/hooks/usePlatformInfo/usePlatformInfo";
import { createWebAuthProvider } from "../createWebAuthProvider";
import { createWebDatasetBlobStore } from "../createWebDatasetBlobStore";
import { createWebDuckDbClient } from "../createWebDuckDbClient";
import { PlatformRegistry } from "../PlatformRegistry/PlatformRegistry";
import type { AuthProvider } from "$/platform/types/AuthProvider.types";
import type { DatasetBlobStore } from "$/platform/types/DatasetBlobStore.types";
import type { DuckDbClient } from "$/platform/types/DuckDbClient.types";
import type { ReactNode } from "react";

/**
 * The three platform-agnostic services consumers reach through
 * `usePlatform()`. Each is a small interface declared in
 * `shared/platform/types/`; the implementation behind it differs per
 * platform (`DesktopDuckDbClient` calls Bun-main DuckDB over IPC; the
 * web one wraps the legacy duckdb-wasm client; etc.).
 */
export type PlatformImpls = {
  readonly duckDb: DuckDbClient;
  readonly authProvider: AuthProvider;
  readonly datasetBlobStore: DatasetBlobStore;
};

type Props = {
  children: ReactNode;
};

const PlatformContext = createContext<PlatformImpls | undefined>(undefined);

/**
 * Wraps the React tree with the platform-aware implementations of
 * `DuckDbClient`, `AuthProvider`, and `DatasetBlobStore`.
 *
 * Selects desktop implementations synchronously when `isDesktopHost()` is
 * already true (including Electrobun pages before `<html data-ava-platform>`
 * lands) while continuing to observe later marker changes on web via
 * `usePlatformInfo()`. Consumers call {@link usePlatform} to read them.
 */
export function PlatformProvider({ children }: Props): JSX.Element {
  const platformType = usePlatformInfo();
  const isDesktopPlatform = platformType === "desktop" || isDesktopHost();

  const impls = useMemo<PlatformImpls>(() => {
    const resolved: PlatformImpls = isDesktopPlatform
      ? {
          duckDb: DesktopDuckDbClient,
          authProvider: DesktopAuthProvider,
          datasetBlobStore: DesktopDatasetBlobStore,
        }
      : {
          duckDb: createWebDuckDbClient(),
          authProvider: createWebAuthProvider(),
          datasetBlobStore: createWebDatasetBlobStore(),
        };
    // Publish synchronously during render so non-React modules (`src/clients/`)
    // and descendant effects mounting on first render see a populated registry.
    PlatformRegistry.setImpls(resolved);
    return resolved;
  }, [isDesktopPlatform]);

  return (
    <PlatformContext.Provider value={impls}>
      {children}
    </PlatformContext.Provider>
  );
}

/**
 * Reads the platform-aware implementations from the surrounding
 * {@link PlatformProvider}. Throws when called outside a provider so
 * the mistake is loud at first render.
 *
 * @returns The {@link PlatformImpls} resolved at provider mount time.
 */
// oxlint-disable-next-line react-refresh/only-export-components -- Paired hook
export function usePlatform(): PlatformImpls {
  const ctx = useContext(PlatformContext);
  if (ctx === undefined) {
    throw new Error("usePlatform must be used inside <PlatformProvider>");
  }
  return ctx;
}
