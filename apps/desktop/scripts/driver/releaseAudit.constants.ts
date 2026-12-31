/*
 * Shared pattern tables, stand-in environment values, and inspectable file
 * extension sets used across the desktop release guard modules.
 */

/** Non-routable RFC 2606 stand-in env vars for local release verification. */
export const RELEASE_FRONTEND_STANDIN_ENV: Readonly<Record<string, string>> = {
  VITE_SUPABASE_API_URL: "https://supabase.standin.invalid",
  VITE_APP_URL: "https://app.standin.invalid/",
  VITE_SUPABASE_ANON_KEY: "standin-release-check-key",
  VITE_TURNSTILE_SITE_KEY: "",
  VITE_GOOGLE_PICKER_API_KEY: "",
  VITE_GOOGLE_PICKER_APP_ID: "",
  VITE_OFFLINE_CHAT_MOCK: "",
  VITE_AVA_DATA_AGENT: "",
  VITE_FEATURE_FLAGS: "",
  VITE_HIDE_DEV_TOOLS: "true",
  AVANDAR_DESKTOP_OAUTH_CLIENT_ID: "00000000-0000-4000-8000-000000000002",
};

/** Pattern matching test-only bundle identifiers rejected in releases. */
export const TEST_IDENTIFIER_PATTERN =
  /(?:^|[.-])(?:test|debug|dev|wdio|driver)(?:$|[.-])/i;

/** Driver strings scanned in compiled binaries even after symbol stripping. */
export const FORBIDDEN_BINARY_DRIVER_MARKERS: readonly string[] = [
  "tauri-plugin-wdio-webdriver",
  "tauri_plugin_wdio_webdriver",
  "tauri-plugin-wdio",
  "tauri_plugin_wdio",
  "wdio-webdriver:default",
  "wdio-webdriver",
  "wdio:default",
  "wdio:allow-",
  "/wdio/eval",
  "TAURI_WEBDRIVER_PORT",
  "WDIO_EMBEDDED_SERVER",
  "WDIO WebDriver plugin",
  "window.wdioTauri",
  "__wdio_mocks__",
  "__wdio_element_events",
  "__WDIO__",
  "[WDIO-Rust]",
  "[WDIO-FRONTEND]",
  "__wdio_original_core__",
  "__wdio_emit",
  "[WDIO Execute]",
  "[WDIO] Failed to set global logger",
  "avandar-driver:",
];

/** Loopback/dev server prefixes rejected when embedded in release binaries. */
export const FORBIDDEN_BINARY_DEV_ADDRESS_MARKERS: readonly string[] = [
  "http://127.0.0.1:",
  "https://127.0.0.1:",
  "ws://127.0.0.1:",
  "wss://127.0.0.1:",
  "http://localhost:",
  "https://localhost:",
  "ws://localhost:",
  "wss://localhost:",
  "http://0.0.0.0:",
  "https://0.0.0.0:",
  "http://[::1]:",
  "https://[::1]:",
];

/** Crate-name regexes rejecting WebDriver or test driver Cargo dependencies. */
export const FORBIDDEN_CRATE_PATTERNS: readonly RegExp[] = [
  /tauri[-_]plugin[-_]wdio/i,
  /tauri[-_]driver/i,
  /\bwdio\b/i,
  /webdriver/i,
  /test[-_]?driver/i,
];

/** Text regexes rejecting driver instrumentation across manifests and JS. */
export const FORBIDDEN_TEXT_DRIVER_PATTERNS: readonly RegExp[] = [
  /tauri[-_]plugin[-_]wdio/i,
  /wdio[-_]webdriver/i,
  /wdio:(?:default|allow-)/i,
  /\/wdio\/eval/i,
  /TAURI_WEBDRIVER_PORT/,
  /WDIO_EMBEDDED_SERVER/,
  /__WDIO__/,
  /wdioTauri/,
  /__wdio_mocks__/,
  /__wdio_element_events/,
  /avandar-driver:/,
];

/** Regexes rejecting localhost, loopback, or `.local` dev URLs in releases. */
export const FORBIDDEN_DEV_ADDRESS_PATTERNS: readonly RegExp[] = [
  /"devUrl"\s*:\s*"[^"]+"/i,
  /\bdevUrl\b\s*[:=]\s*["'`][^"'`]+["'`]/i,
  /(?:https?|wss?):\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?:[/?#"'\s]|$)/i,
  /(?:https?|wss?):\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.local(?::\d+)?(?:[/?#"'\s]|$)/i,
  /(?<![a-z0-9.-])(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]):\d+/i,
];

/** Host regexes rejecting loopback or `.local` allowances inside ACL files. */
export const FORBIDDEN_ACL_HOST_PATTERNS: readonly RegExp[] = [
  /(?<!tauri\.|ipc\.|asset\.)\blocalhost\b/i,
  /\b127\.0\.0\.1\b/,
  /\b0\.0\.0\.0\b/,
  /\[?::1\]?/,
  /[a-z0-9-]+\.local\b/i,
];

// Upstream `@supabase/auth-js` ships an unreachable default option literal for
// `GOTRUE_URL` alongside `STORAGE_KEY`, and `@tanstack/router-core` falls back
// to `"http://localhost"` when `window.origin === "null"`, both preserved in
// bundled JS.
/** Vendor-only fallback literals tolerated exclusively inside bundled JS. */
export const ALLOWED_BUNDLED_SCRIPT_PATTERNS: readonly RegExp[] = [
  /url\s*:\s*["'`]http:\/\/localhost:9999["'`]\s*,\s*storageKey\s*:\s*["'`]supabase\.auth\.token["'`]/g,
  /=\s*["'`]http:\/\/localhost:9999["'`]\s*[,;]\s*(?:(?:const|let|var)\s+)?[A-Za-z_$][\w$]*\s*=\s*["'`]supabase\.auth\.token["'`]/g,
  /window\.origin\s*!==\s*["']null["']\s*\?\s*this\.origin\s*=\s*window\.origin\s*:\s*this\.origin\s*=\s*["']http:\/\/localhost["']/g,
];

/** Bundled JavaScript extensions eligible for vendor-literal allowlisting. */
export const BUNDLED_SCRIPT_EXTENSIONS: ReadonlySet<string> = new Set([
  ".js",
  ".mjs",
  ".cjs",
]);

/** Text and manifest extensions scanned across release bundles and dists. */
export const INSPECTABLE_TEXT_EXTENSIONS: ReadonlySet<string> = new Set([
  ".json",
  ".toml",
  ".js",
  ".mjs",
  ".cjs",
  ".html",
  ".htm",
  ".plist",
  ".xml",
  ".yaml",
  ".yml",
]);
