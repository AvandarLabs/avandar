/**
 * Core helpers that collect font dependencies from stock slots, stage roles,
 * fixed compositions, helpers, and storyboards using drawing scope order.
 */
import { STOCK_TEXT_CANVAS } from "../../stock/primitives/stockTextSlots";
import { stockContracts } from "../../stock/registry/stockContracts";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeThemePatchFromStockColors } from "../../videoTheme/makeThemePatchFromStockColors/makeThemePatchFromStockColors";
import {
  type FontRegistryInputs,
  getFontDependenciesFromTypeStyle,
  makeFontDependenciesFromCollected,
} from "../../videoTheme/VideoThemeHashes/typographyDependencyHelpers";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  collectPlanFontDependencies,
  type CollectedFontDependencies,
} from "./shotFontDependencyHelpers";
import type { StockRequest } from "../../stock/contracts/StockContract.types";
import type { TextSlot } from "../../stock/contracts/stockTextLayout/stockTextLayout.types";
import type { FontDependencies } from "../../videoTheme/typographyDependencies.types";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Film } from "../showcase.types";
import type { StageRoleName } from "./shotStageRoleHelpers/shotStageRoleHelpers";

const EMPTY_COLLECTED: CollectedFontDependencies = { bindings: [], assets: [] };

function _mergeCollected(
  parts: readonly CollectedFontDependencies[],
): CollectedFontDependencies {
  return {
    bindings: parts.flatMap((part) => {
      return part.bindings;
    }),
    assets: parts.flatMap((part) => {
      return part.assets;
    }),
  };
}

function _collectStageRoles(
  options: Readonly<
    FontRegistryInputs & {
      source: VideoThemeSource;
      scopePath: string;
      roleNames: readonly StageRoleName[];
    }
  >,
): CollectedFontDependencies {
  const { source, scopePath, roleNames, registry, curatedInstances } = options;
  if (roleNames.length === 0) {
    return EMPTY_COLLECTED;
  }
  const theme = makeResolvedVideoThemeFromSource(source);
  const overrideIds = source.scope?.overrideIds ?? [];
  return _mergeCollected(
    [...new Set(roleNames)].map((roleName) => {
      const result = getFontDependenciesFromTypeStyle({
        role: theme.semantic.text.stage[roleName],
        rolePath: `text.stage.${roleName}`,
        scopePath,
        overrideIds,
        registry,
        curatedInstances,
      });
      return { bindings: [result.binding], assets: result.assets };
    }),
  );
}

/**
 * Extracts bindings and assets from declared stock slots, skipping hidden
 * `classic-validation` entries and reading each slot's actual assembled role.
 */
export function collectFontDependenciesFromSlots(
  options: Readonly<
    FontRegistryInputs & {
      slots: readonly TextSlot[];
      scopePath: string;
      overrideIds: readonly string[];
    }
  >,
): CollectedFontDependencies {
  const { slots, scopePath, overrideIds, registry, curatedInstances } = options;
  return _mergeCollected(
    slots
      .filter((slot) => {
        return slot.purpose !== "classic-validation";
      })
      .map((slot) => {
        const result = getFontDependenciesFromTypeStyle({
          role: slot.role,
          rolePath: slot.tokenPath,
          scopePath,
          overrideIds,
          slotId: slot.slotId,
          registry,
          curatedInstances,
        });
        return { bindings: [result.binding], assets: result.assets };
      }),
  );
}

function _collectStockRequest(
  options: Readonly<
    FontRegistryInputs & {
      outerSource: VideoThemeSource;
      request: Readonly<StockRequest>;
      scopePath: string;
    }
  >,
): CollectedFontDependencies {
  const { outerSource, request, scopePath, registry, curatedInstances } =
    options;
  const stockColors = {
    accent: request.accent,
    background: request.background,
  };
  const patches =
    request.accent || request.background
      ? [makeThemePatchFromStockColors(stockColors)]
      : [];
  const stockSource = getScopedVideoThemeSource({
    outer: outerSource,
    inner: { overrideIds: [request.preset], patches },
  });
  const contract = stockContracts[request.preset];
  const slots = contract.textLayout
    ? contract.textLayout.getSlots({
        input: request.input ?? contract.defaultInput,
        theme: makeResolvedVideoThemeFromSource(stockSource),
        canvas: STOCK_TEXT_CANVAS,
      })
    : [];
  return collectFontDependenciesFromSlots({
    slots,
    scopePath,
    overrideIds: stockSource.scope?.overrideIds ?? [],
    registry,
    curatedInstances,
  });
}

type FixedOrHelperFilm =
  | { kind: "helper"; helper: string }
  | { kind: "title-study" | "motion-lab" };

type DerivedAppBodyVariant = {
  scopePath: string;
  fontWeight: number;
  letterSpacing?: number;
  fontVariantNumeric?: "tabular-nums";
};

function _getDerivedAppBodyVariants(
  options: Readonly<{
    film: Readonly<FixedOrHelperFilm>;
    theme: ReturnType<typeof makeResolvedVideoThemeFromSource>;
  }>,
): DerivedAppBodyVariant[] {
  const { film, theme } = options;
  const { fontWeight, letterSpacing } = theme.atomic;
  if (film.kind === "motion-lab") {
    return [
      {
        scopePath: "composition:motion-lab:counter",
        fontWeight: fontWeight.semibold,
        letterSpacing: letterSpacing.largeCounter,
        fontVariantNumeric: "tabular-nums",
      },
    ];
  }
  if (film.kind !== "helper") {
    return [];
  }
  const tabular =
    film.helper === "count-to"
      ? ({ fontVariantNumeric: "tabular-nums" } as const)
      : {};
  return [
    {
      scopePath: `helper:${film.helper}:semibold`,
      fontWeight: fontWeight.semibold,
      ...tabular,
    },
    { scopePath: `helper:${film.helper}:bold`, fontWeight: fontWeight.bold },
  ];
}

function _collectDerivedAppBody(
  options: Readonly<
    FontRegistryInputs & {
      source: VideoThemeSource;
      film: Readonly<FixedOrHelperFilm>;
    }
  >,
): CollectedFontDependencies {
  const { source, film, registry, curatedInstances } = options;
  if (film.kind === "title-study") {
    return EMPTY_COLLECTED;
  }
  const theme = makeResolvedVideoThemeFromSource(source);
  const overrideIds = source.scope?.overrideIds ?? [];
  const variants = _getDerivedAppBodyVariants({ film, theme });
  return _mergeCollected(
    variants.map(({ scopePath, ...overrides }) => {
      const result = getFontDependenciesFromTypeStyle({
        role: { ...theme.semantic.text.stage.appBody, ...overrides },
        rolePath: "text.stage.appBody",
        scopePath,
        overrideIds,
        registry,
        curatedInstances,
      });
      return { bindings: [result.binding], assets: result.assets };
    }),
  );
}

const FIXED_ROLES_BY_KIND: Record<
  "helper" | "title-study" | "motion-lab",
  readonly StageRoleName[]
> = {
  helper: ["appBody", "command"],
  "title-study": ["title", "kicker"],
  "motion-lab": ["title", "kicker", "appTitle", "appBody"],
};

function _collectByKind(
  options: Readonly<
    FontRegistryInputs & { film: Readonly<Film>; filmSource: VideoThemeSource }
  >,
): CollectedFontDependencies {
  const { film, filmSource, registry, curatedInstances } = options;
  const shared = { registry, curatedInstances };
  if (film.kind === "stock") {
    return _collectStockRequest({
      outerSource: filmSource,
      request: film,
      scopePath: `stock:${film.preset}`,
      ...shared,
    });
  }
  if (film.kind === "storyboard") {
    return film.plan
      ? collectPlanFontDependencies({
          film,
          plan: film.plan,
          filmSource,
          collectStageRoles: _collectStageRoles,
          collectStockRequest: _collectStockRequest,
          ...shared,
        })
      : EMPTY_COLLECTED;
  }
  const target: FixedOrHelperFilm =
    film.kind === "helper"
      ? { kind: "helper", helper: film.helper }
      : { kind: film.kind };
  return _mergeCollected([
    _collectStageRoles({
      source: filmSource,
      scopePath:
        film.kind === "helper"
          ? `helper:${film.helper}`
          : `composition:${film.kind}`,
      roleNames: FIXED_ROLES_BY_KIND[film.kind],
      ...shared,
    }),
    _collectDerivedAppBody({ source: filmSource, film: target, ...shared }),
  ]);
}

/**
 * Derives deterministic film font dependencies with injectable registry inputs,
 * used by `getFontDependenciesFromFilm` and insertion-order stability tests.
 */
export function getFontDependenciesFromFilmWithRegistry(
  options: Readonly<FontRegistryInputs & { film: Readonly<Film> }>,
): FontDependencies {
  const { film, registry, curatedInstances } = options;
  const rootOverrideIds = film.kind === "helper" ? [film.helper] : [film.id];
  VideoThemeSnapshots.toResolvedTheme({
    snapshot: film.theme,
    overrideIds: rootOverrideIds,
  });
  const filmSource = VideoThemeSnapshots.toSource({
    snapshot: film.theme,
    overrideIds: rootOverrideIds,
  });
  return makeFontDependenciesFromCollected(
    _collectByKind({ film, filmSource, registry, curatedInstances }),
  );
}
