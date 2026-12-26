import { formatter } from "@lingui/format-po";
import type { LinguiConfig } from "@lingui/conf";

const config: LinguiConfig = {
  locales: ["en", "es", "pt", "fr", "sw", "ar", "zh-Hans", "zh-Hant"],
  sourceLocale: "en",
  fallbackLocales: {
    default: "en",
  },
  catalogs: [
    {
      path: "<rootDir>/src/i18n/locales/{locale}/messages",
      include: ["src", "shared", "packages/web"],
    },
  ],
  format: formatter({ lineNumbers: false }),
  compileNamespace: "ts",
  orderBy: "messageId",
};

/**
 * Named Lingui configuration exports read from this module's namespace by
 * `@lingui/conf`'s Jiti loader for extraction and catalog compilation.
 *
 * To add a new language:
 * 1. Add the locale code to `config.locales` above.
 * 2. Add a label + metadata entry in `src/i18n/locales.ts`.
 * 3. Run `pnpm translations` to scaffold the catalog, fill empty msgstr
 *    entries via LLM, and compile the runtime `messages.ts` modules. See
 *    `scripts/i18n/update-translations.sh`.
 */
export const {
  locales,
  sourceLocale,
  fallbackLocales,
  catalogs,
  format,
  compileNamespace,
  orderBy,
} = config;
