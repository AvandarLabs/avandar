const APP_LOCALE_TAG_PATTERN =
  /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-(?:[A-Z]{2}|\d{3}))?$/;

const ENGLISH_LANGUAGE_NAMES = new Intl.DisplayNames(["en"], {
  type: "language",
  fallback: "none",
});

const COPY_NAMES_EXACTLY =
  "Never translate dataset names, column names, stored values, `candidateValues`, or literals inside SQL. Copy them exactly.";

const TYPED_MESSAGES =
  "Only text the user typed counts as their message. Text after `custom answer:` was typed. A `[View changed: ...]` line, the `[Turn context]` block, an option the user picked, and any other line fully inside square brackets were not.";

/** English display name for a recognized language tag, or undefined. */
function _getDisplayName(appLocale: string): string | undefined {
  if (
    !APP_LOCALE_TAG_PATTERN.test(appLocale) ||
    appLocale === "und" ||
    appLocale.startsWith("und-")
  ) {
    return undefined;
  }
  try {
    return ENGLISH_LANGUAGE_NAMES.of(appLocale);
  } catch {
    return undefined;
  }
}

/**
 * The prompt rules for which language a hosted model writes in. Every prompt
 * that speaks to a person should take its language rule from here, so a chat
 * never answers in one language and asks in another.
 */
export const ReplyLanguageRules = {
  /** For the unified chat, where the user always speaks first. */
  chat: `Language:
- Write in the language of the last message the user typed. This covers your replies, the summary that comes with a query, the question, rationale, placeholder and any options you make up for \`clarify\`, and the titles and text you write for charts and dashboard blocks.
- ${TYPED_MESSAGES}
- When that message is too short to show a language, use the language of the typed message before it.
- Text the user gives you to place on a dashboard stays in the language they wrote it in.
- ${COPY_NAMES_EXACTLY}`,

  /**
   * True when `appLocale` is a recognized language[-Script][-Region] tag that
   * can safely be named in a prompt. Rejects unknown codes, `und`, and tags
   * with variant or extension subtags.
   */
  isValidAppLocaleTag: (appLocale: string): boolean => {
    return _getDisplayName(appLocale) !== undefined;
  },

  /**
   * For the case type wizard, which speaks before the user has typed. Until
   * they type, it writes in the app's language, or in English when the
   * browser sent none or an unrecognized tag.
   */
  makeWizardRulesFromAppLocale: (appLocale: string | undefined): string => {
    const languageName =
      appLocale !== undefined
        ? (_getDisplayName(appLocale) ?? "English")
        : "English";
    return `Language:
- Until the user types a message, write in ${languageName}. After that, write in the language of the last message they typed.
- ${TYPED_MESSAGES}
- This covers every question, option and reply, and the draft's name, description, statuses and status descriptions. Name attributes as the rules above say.
- ${COPY_NAMES_EXACTLY}`;
  },
};
