import { createContext } from "react";
import { TokenDefinitions } from "../tokenCatalog/TokenDefinitions";
import type { CatalogNode } from "../videoTheme.types";

/** Receives the path of each token a render reads, such as `color.accent`. */
export type TokenUsageReporter = (tokenPath: string) => void;

/**
 * Where themed renders report the tokens they read. Unset by default, so
 * renders pay nothing. The token editor sets it to show the tokens an item
 * actually uses.
 */
export const VideoTokenUsageContext = createContext<
  TokenUsageReporter | undefined
>(undefined);

/** A set of token paths reported by renders, read back sorted. */
export type TokenUsageCollector = Readonly<{
  report: TokenUsageReporter;
  getPaths: () => readonly string[];
  clear: () => void;
}>;

/**
 * Collects token paths reported through `VideoTokenUsageContext`, for
 * example while a preview plays, so an editor can filter to "used by this
 * item".
 */
function _makeCollector(): TokenUsageCollector {
  const paths = new Set<string>();
  return {
    report: (path) => {
      paths.add(path);
    },
    getPaths: () => {
      return [...paths].sort();
    },
    clear: () => {
      return paths.clear();
    },
  };
}

type MakeProxyFromTargetOptions<Value extends object> = {
  value: Value;
  catalog: CatalogNode;
  basePath: readonly string[];
  report: TokenUsageReporter;
};

/**
 * Wraps resolved tokens so reading one reports its catalog path. Reads stop
 * at a token: reading `heading.fontSize` reports `text.stage.heading`. The
 * wrapped objects must not be frozen, because a proxy cannot return a
 * different object for a frozen property.
 */
function _makeProxyFromTarget<Value extends object>(
  options: Readonly<MakeProxyFromTargetOptions<Value>>,
): Value {
  const { value, catalog, basePath, report } = options;
  return new Proxy(value, {
    get(target, key, receiver) {
      const child: unknown = Reflect.get(target, key, receiver);
      if (
        typeof key !== "string" ||
        TokenDefinitions.isTokenDefinition(catalog) ||
        TokenDefinitions.isTokenScale(catalog) ||
        !Object.hasOwn(catalog, key)
      ) {
        return child;
      }
      const node = catalog[key];
      if (node === undefined) {
        return child;
      }
      const path = [...basePath, key];
      if (
        TokenDefinitions.isTokenDefinition(node) ||
        TokenDefinitions.isTokenScale(node)
      ) {
        report(path.join("."));
        return child;
      }
      return typeof child === "object" && child !== null
        ? _makeProxyFromTarget({
            value: child,
            catalog: node,
            basePath: path,
            report,
          })
        : child;
    },
  });
}

/**
 * Collects theme token reads for editor usage filters and live player
 * reporting.
 */
export const TokenUsage = {
  /**
   * Collects token paths reported through `VideoTokenUsageContext`, for example
   * while a preview plays, so an editor can filter to "used by this item".
   */
  makeCollector: _makeCollector,
  /** Wraps resolved tokens so reading one reports its catalog path. */
  makeProxyFromTarget: _makeProxyFromTarget,
};
