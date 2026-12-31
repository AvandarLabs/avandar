import { DRIVER_FRONTEND_STANDIN_ENV } from "./makeStandinProcessEnv";

/** Services on this computer that a driver build may use, by public value. */
export type DriverServiceOverrides = {
  supabaseApiUrl?: string;
  supabaseAnonKey?: string;
  appUrl?: string;
  oauthClientId?: string;
};

/** Command-line flags of `driver:run` and `driver:build` by service value. */
export const DRIVER_SERVICE_NAME_BY_FLAG: ReadonlyMap<
  string,
  keyof DriverServiceOverrides
> = new Map([
  ["--supabase-api-url", "supabaseApiUrl"],
  ["--supabase-anon-key", "supabaseAnonKey"],
  ["--app-url", "appUrl"],
  ["--oauth-client-id", "oauthClientId"],
]);

type OverrideRule = {
  envKey: string;
  expected: string;
  isValid: (value: string) => boolean;
};

const LOOPBACK_HOSTNAMES: ReadonlySet<string> = new Set([
  "127.0.0.1",
  "[::1]",
  "localhost",
]);

function _isLoopbackServiceUrl(value: string): boolean {
  if (!URL.canParse(value)) {
    return false;
  }
  const url = new URL(value);
  return (
    (url.protocol === "http:" || url.protocol === "https:") &&
    LOOPBACK_HOSTNAMES.has(url.hostname) &&
    url.username === "" &&
    url.password === "" &&
    url.pathname === "/" &&
    !value.includes("?") &&
    !value.includes("#")
  );
}

/**
 * Returns true when the relay of a spec may forward to `value`: an address on
 * this computer with an explicit port. `[::1]` is refused, because
 * `net.connect` takes no brackets.
 */
export function isRelayUpstreamUrl(value: string): boolean {
  if (!_isLoopbackServiceUrl(value)) {
    return false;
  }
  const { hostname, port } = new URL(value);
  return hostname !== "[::1]" && port !== "";
}

const LOOPBACK_URL_RULE = {
  expected: "an http or https address on this computer without a path",
  isValid: _isLoopbackServiceUrl,
} as const;

const OVERRIDE_RULES: Readonly<
  Record<keyof DriverServiceOverrides, OverrideRule>
> = {
  supabaseApiUrl: { envKey: "VITE_SUPABASE_API_URL", ...LOOPBACK_URL_RULE },
  supabaseAnonKey: {
    envKey: "VITE_SUPABASE_ANON_KEY",
    expected: "a public key without spaces",
    isValid: (value) => {
      return /^[\x21-\x7e]+$/.test(value);
    },
  },
  appUrl: { envKey: "VITE_APP_URL", ...LOOPBACK_URL_RULE },
  oauthClientId: {
    envKey: "AVANDAR_DESKTOP_OAUTH_CLIENT_ID",
    expected: "a client ID in UUID form",
    isValid: (value) => {
      return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
    },
  },
};

/**
 * Builds the public service values for one driver build. A service that the
 * caller does not name keeps its unreachable stand-in, and an address outside
 * this computer is refused, so a driver can never reach a real project.
 *
 * `buildDriver` gives the result to the web bundle, the native build and the
 * cache key, and `makeRunnerEnvFromOptions` gives it to the spec.
 * `parseBuildDriverCliArgs`, `parseRunAppCliArgs` and `runApp` call it to
 * refuse a value early. Errors name the override and never repeat its value.
 */
export function makeDriverServiceEnv(
  overrides: Readonly<DriverServiceOverrides> = {},
): Record<string, string> {
  const names = Object.keys(OVERRIDE_RULES) as Array<
    keyof DriverServiceOverrides
  >;
  const entries = names.flatMap((name): Array<[string, string]> => {
    const value = overrides[name];
    if (value === undefined) {
      return [];
    }
    const rule = OVERRIDE_RULES[name];
    if (!rule.isValid(value)) {
      throw new Error(
        `Driver service override ${name} must be ${rule.expected}`,
      );
    }
    return [[rule.envKey, value]];
  });
  return { ...DRIVER_FRONTEND_STANDIN_ENV, ...Object.fromEntries(entries) };
}
