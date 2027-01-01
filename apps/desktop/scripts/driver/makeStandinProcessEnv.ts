/** Loopback stand-in service env keeping driver builds away from prod. */
export const DRIVER_FRONTEND_STANDIN_ENV: Readonly<Record<string, string>> = {
  VITE_SUPABASE_API_URL: "http://127.0.0.1:1",
  VITE_APP_URL: "http://127.0.0.1:1/",
  VITE_SUPABASE_ANON_KEY: "standin-local-test-key",
  VITE_TURNSTILE_SITE_KEY: "",
  VITE_GOOGLE_PICKER_API_KEY: "",
  VITE_GOOGLE_PICKER_APP_ID: "",
  VITE_OFFLINE_CHAT_MOCK: "true",
  VITE_AVA_DATA_AGENT: "",
  VITE_FEATURE_FLAGS: "",
  VITE_HIDE_DEV_TOOLS: "true",
  AVANDAR_DESKTOP_OAUTH_CLIENT_ID: "00000000-0000-4000-8000-000000000001",
};

const STRIPPED_AMBIENT_ENV_PREFIXES = ["VITE_", "AVANDAR_DESKTOP_"] as const;

/** Inputs that a driver run passes to its spec and no build may see. */
export const DRIVER_RUN_ONLY_ENV_KEYS = [
  "AVANDAR_DRIVER_SEED_EMAIL",
  "AVANDAR_DRIVER_SEED_PASSWORD",
  "AVANDAR_DRIVER_UPSTREAM_URL",
  "AVANDAR_DRIVER_MAILBOX_URL",
  "AVANDAR_DRIVER_EXPECT_CAPTCHA",
] as const;

/**
 * Hides the inputs of a run from the app that the run starts, such as the
 * password of the seed user. WebdriverIO starts the app with its own variables
 * and these on top, so only an empty value can hide one.
 */
export const HIDDEN_RUN_INPUT_ENV: Readonly<Record<string, string>> =
  Object.fromEntries(
    DRIVER_RUN_ONLY_ENV_KEYS.map((key) => {
      return [key, ""];
    }),
  );

const STRIPPED_AMBIENT_ENV_KEYS = new Set<string>([
  ...DRIVER_RUN_ONLY_ENV_KEYS,
  "TAURI_CONFIG",
  "TAURI_WEBDRIVER_PORT",
  "WDIO_EMBEDDED_SERVER",
]);

/**
 * Builds a safe stand-in child env for isolated desktop driver and release
 * builds, stripping ambient Vite, native setting and Tauri driver keys.
 */
export function makeStandinProcessEnv(
  overrides: Readonly<Record<string, string>>,
  baseEnv: Readonly<NodeJS.ProcessEnv> = process.env,
): NodeJS.ProcessEnv {
  const sanitizedEntries = Object.entries(baseEnv).filter(([key]) => {
    return (
      !STRIPPED_AMBIENT_ENV_KEYS.has(key) &&
      !STRIPPED_AMBIENT_ENV_PREFIXES.some((prefix) => {
        return key.startsWith(prefix);
      })
    );
  });
  return {
    ...Object.fromEntries(sanitizedEntries),
    ...overrides,
  };
}
