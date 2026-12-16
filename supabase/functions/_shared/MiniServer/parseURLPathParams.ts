import type {
  AnyValidPathParamsRecord,
  ValidPathParams,
} from "@sbfn/_shared/MiniServer/api.types.ts";
import type { ZodObject, ZodType } from "npm:zod@4";

/** Public type for valid path params schema shape. */
export type ValidPathParamsSchemaShape<
  PathParams extends AnyValidPathParamsRecord | undefined,
> = {
  // the path param is always received as a string (that's what we get from the
  // URL), but the output after parsing should be whatever is defined in the
  // PathParams record
  [K in keyof PathParams]: ZodType<PathParams[K], string>;
};

/** Public type for valid path params schema. */
export type ValidPathParamsSchema<
  PathParams extends AnyValidPathParamsRecord | undefined,
> = PathParams extends AnyValidPathParamsRecord
  ? ZodObject<ValidPathParamsSchemaShape<PathParams>>
  : undefined;

function _normalizePath(rawPath: string): string {
  const withLeadingSlash = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  return withLeadingSlash.endsWith("/")
    ? withLeadingSlash.slice(0, -1)
    : withLeadingSlash;
}

function _extractParamsFromParts({
  patternParts,
  urlParts,
}: {
  patternParts: readonly string[];
  urlParts: readonly string[];
}): Record<string, string> | undefined {
  if (patternParts.length !== urlParts.length) {
    return undefined;
  }
  const params: Record<string, string> = {};
  const isMatch = patternParts.every((patternPart, index) => {
    const urlPart = urlParts[index]!;
    if (!patternPart.startsWith(":")) {
      return patternPart === urlPart;
    }
    const paramName = patternPart.slice(1);
    if (paramName === "") {
      throw new Error(
        "Invalid pattern: param name cannot be empty. Encountered a single colon with no name after it.",
      );
    }
    params[paramName] = urlPart;
    return true;
  });
  return isMatch ? params : undefined;
}

/**
 * Parses a URL by extracting the path params given a path pattern.
 *
 * For example, given the pattern `/users/:id`, and a URL
 * `https://mydomain.com/users/abc`, it will return `{ id: "abc" }`.
 *
 * It then, optionally, applies a Zod schema to validate the params and return
 * a more type-rich object. If no schema is provided, it will return the params
 * as a record of strings.
 */
export function parseURLPathParams<
  Pattern extends `/${string}`,
  PathParams extends ValidPathParams<Pattern> | undefined,
>({
  pattern,
  url,
  paramSchema,
}: {
  pattern: Pattern;
  url: string;
  paramSchema?: ValidPathParamsSchema<PathParams>;
}):
  | { success: true; params: PathParams }
  | { success: false; params: undefined } {
  const patternToUse = _normalizePath(pattern);
  const urlToUse = _normalizePath(new URL(url).pathname);

  if (patternToUse === "/") {
    return urlToUse === "/"
      ? { success: true, params: {} as PathParams }
      : { success: false, params: undefined };
  }
  if (!patternToUse.includes(":")) {
    return patternToUse === urlToUse
      ? { success: true, params: {} as PathParams }
      : { success: false, params: undefined };
  }

  const params = _extractParamsFromParts({
    patternParts: patternToUse.split("/"),
    urlParts: urlToUse.split("/"),
  });
  if (!params) {
    return { success: false, params: undefined };
  }
  return {
    success: true,
    params: (paramSchema ? paramSchema.parse(params) : params) as PathParams,
  };
}
