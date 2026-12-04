/**
 * Core helpers that collect font dependencies from stock slots, stage roles,
 * fixed compositions, helpers, and storyboards using drawing scope order.
 */
import { propNotEq } from "@avandar/utils";
import { makeStockDataFromContract } from "../../stock/contracts/makeStockDataFromContract/makeStockDataFromContract";
import { stockContracts } from "../../stock/registry/stockContracts";
import { getStockFitFromParsedRequest } from "../../stock/textFit/getStockFitFromParsedRequest";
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
  collectDerivedAppBodyFontDependencies,
  type FixedOrHelperFilm,
} from "./collectDerivedAppBodyFontDependencies";
import {
  collectPlanFontDependencies,
  type CollectedFontDependencies,
} from "./collectPlanFontDependencies";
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
function _pickRegistry(
  options: Readonly<FontRegistryInputs>,
): FontRegistryInputs {
  return {
    registry: options.registry,
    curatedInstances: options.curatedInstances,
  };
}

function _toCollected(
  result: ReturnType<typeof getFontDependenciesFromTypeStyle>,
): CollectedFontDependencies {
  return { bindings: [result.binding], assets: result.assets };
}

/** Collects scoped font dependencies for stage roles in one theme source. */
export function collectStageRoleFontDependencies(
  options: Readonly<
    FontRegistryInputs & {
      source: VideoThemeSource;
      scopePath: string;
      roleNames: readonly StageRoleName[];
    }
  >,
): CollectedFontDependencies {
  const { source, scopePath, roleNames } = options;
  if (roleNames.length === 0) {
    return EMPTY_COLLECTED;
  }
  const theme = makeResolvedVideoThemeFromSource(source);
  const overrideIds = source.scope?.overrideIds ?? [];
  const shared = _pickRegistry(options);
  return _mergeCollected(
    [...new Set(roleNames)].map((roleName) => {
      return _toCollected(
        getFontDependenciesFromTypeStyle({
          role: theme.semantic.text.stage[roleName],
          rolePath: `text.stage.${roleName}`,
          scopePath,
          overrideIds,
          ...shared,
        }),
      );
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
  const { slots, scopePath, overrideIds } = options;
  const shared = _pickRegistry(options);
  return _mergeCollected(
    slots.filter(propNotEq("purpose", "classic-validation")).map((slot) => {
      return _toCollected(
        getFontDependenciesFromTypeStyle({
          role: slot.role,
          rolePath: slot.tokenPath,
          scopePath,
          overrideIds,
          slotId: slot.slotId,
          ...shared,
        }),
      );
    }),
  );
}

type StockFontOptions = FontRegistryInputs & {
  outerSource: VideoThemeSource;
  request: Readonly<StockRequest>;
  scopePath: string;
};

/** Collects scoped font dependencies for one stock request inside a source. */
export function collectStockRequestFontDependencies(
  options: Readonly<StockFontOptions>,
): CollectedFontDependencies {
  const { outerSource, request, scopePath } = options;
  const patches =
    request.accent || request.background
      ? [
          makeThemePatchFromStockColors({
            accent: request.accent,
            background: request.background,
          }),
        ]
      : [];
  const stockSource = getScopedVideoThemeSource({
    outer: outerSource,
    inner: { overrideIds: [request.preset], patches },
  });
  const contract = stockContracts[request.preset];
  const candidate =
    request.input === undefined
      ? makeStockDataFromContract(contract).defaultInput
      : request.input;
  const schema = contract.textLayout?.structuralSchema ?? contract.inputSchema;
  const parsed = schema.safeParse(candidate);
  const normalizedInput = parsed.success ? parsed.data : candidate;
  const { slots } = getStockFitFromParsedRequest({
    contract,
    request: { ...request, input: normalizedInput } as StockRequest,
    outerSource,
    theme: makeResolvedVideoThemeFromSource(stockSource),
    revision: 0,
    fontsOnly: true,
  });
  return collectFontDependenciesFromSlots({
    slots,
    scopePath,
    overrideIds: stockSource.scope?.overrideIds ?? [],
    ..._pickRegistry(options),
  });
}

/** Stage font roles required by fixed Studio compositions and helpers. */
export const FIXED_ROLES_BY_KIND: Record<
  "helper" | "title-study" | "motion-lab" | "demo",
  readonly StageRoleName[]
> = {
  helper: ["appBody", "command"],
  "title-study": ["title", "kicker"],
  "motion-lab": ["title", "kicker", "appTitle", "appBody"],
  demo: ["title", "kicker", "appTitle", "appBody"],
};

function _collectFixedFilm(
  options: Readonly<
    FontRegistryInputs & {
      film: Readonly<FixedOrHelperFilm>;
      filmSource: VideoThemeSource;
    }
  >,
): CollectedFontDependencies {
  const { film, filmSource } = options;
  const shared = _pickRegistry(options);
  const scopePath =
    film.kind === "helper"
      ? `helper:${film.helper}`
      : `composition:${film.kind}`;
  return _mergeCollected([
    collectStageRoleFontDependencies({
      source: filmSource,
      scopePath,
      roleNames: FIXED_ROLES_BY_KIND[film.kind],
      ...shared,
    }),
    collectDerivedAppBodyFontDependencies({
      source: filmSource,
      film,
      ...shared,
    }),
  ]);
}

function _collectByKind(
  options: Readonly<
    FontRegistryInputs & { film: Readonly<Film>; filmSource: VideoThemeSource }
  >,
): CollectedFontDependencies {
  const { film, filmSource, registry, curatedInstances } = options;
  const shared = { registry, curatedInstances };
  if (film.kind === "stock") {
    return collectStockRequestFontDependencies({
      outerSource: filmSource,
      request: film,
      scopePath: `stock:${film.preset}`,
      ...shared,
    });
  }
  if (film.kind === "storyboard") {
    return film.plan
      ? collectPlanFontDependencies({
          planContext: {
            id: film.id,
            theme: film.theme,
            showCaptions: Boolean(film.showCaptions),
          },
          plan: film.plan,
          filmSource,
          collectStageRoles: collectStageRoleFontDependencies,
          collectStockRequest: collectStockRequestFontDependencies,
          ...shared,
        })
      : EMPTY_COLLECTED;
  }
  const target: FixedOrHelperFilm =
    film.kind === "helper"
      ? { kind: "helper", helper: film.helper }
      : { kind: film.kind };
  return _collectFixedFilm({ film: target, filmSource, ...shared });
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
