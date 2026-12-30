/** Loopback stand-in Vite env preventing driver builds from reaching prod. */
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
};

const STRIPPED_AMBIENT_ENV_KEYS = new Set([
  "TAURI_CONFIG",
  "TAURI_WEBDRIVER_PORT",
  "WDIO_EMBEDDED_SERVER",
]);

/**
 * Builds a safe stand-in child env for isolated desktop driver and release
 * builds, stripping Vite and Tauri driver ambient keys.
 */
export function makeStandinProcessEnv(
  overrides: Readonly<Record<string, string>>,
  baseEnv: Readonly<NodeJS.ProcessEnv> = process.env,
): NodeJS.ProcessEnv {
  const sanitizedEntries = Object.entries(baseEnv).filter(([key]) => {
    return !key.startsWith("VITE_") && !STRIPPED_AMBIENT_ENV_KEYS.has(key);
  });
  return {
    ...Object.fromEntries(sanitizedEntries),
    ...overrides,
  };
}
