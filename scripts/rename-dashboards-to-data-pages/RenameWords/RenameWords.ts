/**
 * How a word that stands alone is written. A word inside a longer name follows
 * that name's own case, whatever the context.
 *
 * - `code`: a variable or type, `dataPage`
 * - `value`: a stored value or a database name, `data_page`
 * - `prose`: a sentence in a comment, `data page`
 */
export type WordContext = "code" | "value" | "prose";

/** Names that do not follow the rule. */
const SPECIAL_NAMES: Readonly<Record<string, string>> = {
  DashboardApp: "DataPagesApp",
  DashboardListView: "DataPageListView",
  tr_dashboards__set_updated_at: "tr__data_pages__set_updated_at",
};

/** Names that stay. Each is renamed or removed by a later change. */
const KEPT_NAMES: ReadonlySet<string> = new Set([
  "add_dashboard_block",
  "max_dashboards_allowed",
  "maxDashboardsAllowed",
  // Tags in the text the assistant reads. The instructions of an older prompt
  // version never change, and a tag has to match them.
  "dashboard_card",
  "dashboard_maps",
  // Stands for a mention while the offline chat reads a message. The patterns
  // that look for it keep the word.
  "dashboard-mention",
  // From the icon package
  "IconDashboard",
  "IconLayoutDashboard",
  // A document that other documents link to
  "dashboards-and-visualizations-inventory",
]);

/** `dashboards/...` with nothing before it. */
const STORAGE_FOLDER_REGEX = /(?<![\w/-])dashboards(?=\\?\/)/gu;

/** A folder inside a bucket of published files: `published/dashboards/<id>`. */
const PUBLISHED_FOLDER_REGEX =
  /(?<=(?<![\w-])published(?:-private)?\\?\/)dashboards(?![\w-])/gu;

/** A stored value in an attribute of HTML: `data-gadget-type="dashboard"`. */
const DATA_ATTRIBUTE_REGEX =
  /(?<=\bdata-[a-z-]+=\\?["'])dashboards?(?=\\?["'])/gu;

/**
 * Two words with a slash between them, `sharing/dashboard`. Folders are named
 * in the plural, so this is a sentence and not a path.
 */
const WORDS_WITH_SLASH_REGEX =
  /^\(?(?:[a-z]+\/dashboard|dashboard\/[a-z]+)[).,;:]*$/iu;

/** A block of code, or a name or an expression between backticks. */
const CODE_IN_COMMENT_REGEX = /(```[\s\S]*?```|`[^`\n]*`)/u;

/** A value between quotes that holds no space. */
const QUOTED_VALUE_REGEX = /("[^"\s]*"|'[^'\s]*')/u;

/** In a block of code: a quoted value, a key of an object, or a path. */
const EXAMPLE_VALUE_REGEX =
  /("[^"\s]*"|'[^'\s]*'|\bdashboards?(?=\??:)|[^\s"'`]*\/[^\s"'`]*)/u;

/**
 * Class names of the icon package, such as `tabler-icon-layout-dashboard`,
 * files of migrations, the one that renames everything included, a kept tag
 * whose `<` is written as `\u003c`, and the start of the name of a downloaded
 * QR code.
 */
const KEPT_NAME_REGEX =
  /^(?:tabler-icon|\d{14}_|_rename_dashboards_to_|u?003cdashboard_card$|dashboard-qr-(?:\$|\d+)?$)/u;

/**
 * Whether the word is something a person reads or keeps although it stands in a
 * value: the noun of a gadget in plain text, `[dashboard]`, or the file name
 * `dashboard.pdf`.
 */
function _isShownToPeople(
  options: Readonly<{ name: string; text: string; offset: number }>,
): boolean {
  const { name, offset, text } = options;
  const after = text.slice(offset + name.length);
  return (
    name === "dashboard" &&
    ((text.charAt(offset - 1) === "[" && after.startsWith("]")) ||
      /^\.pdf(?![\w-])/u.test(after))
  );
}

const NAME_REGEX = /[A-Za-z0-9_$-]*dashboard[A-Za-z0-9_$-]*/gi;
/**
 * The plural ends in "s" only where the word ends: `DashboardShare` has none.
 */
const WORD_REGEX = /DASHBOARDS?(?![A-Z])|[Dd]ashboards(?![a-z])|[Dd]ashboard/gu;

function _getLoneWord(
  options: Readonly<{ word: string; context: WordContext }>,
): string {
  const { context, word } = options;
  const isPlural = word.toLowerCase().endsWith("s");
  const isCapital = word.startsWith("D");
  const last = isPlural ? "pages" : "page";
  if (context === "prose") {
    return `${isCapital ? "Data" : "data"} ${last}`;
  }
  if (context === "value" && !isCapital) {
    return `data_${last}`;
  }
  return `${isCapital ? "Data" : "data"}${isPlural ? "Pages" : "Page"}`;
}

type RenamePartOptions = {
  word: string;
  before: string;
  after: string;
  context: WordContext;
  isPrivateName: boolean;
};

function _renamePart(options: Readonly<RenamePartOptions>): string {
  const { after, before, context, isPrivateName, word } = options;
  const isPlural = word.toLowerCase().endsWith("s");
  if (word === word.toUpperCase()) {
    return isPlural ? "DATA_PAGES" : "DATA_PAGE";
  }
  if (before === "" && after === "") {
    return _getLoneWord({ word, context });
  }
  if (word.startsWith("D")) {
    return isPlural ? "DataPages" : "DataPage";
  }
  if (/[A-Z0-9]/u.test(after) || isPrivateName || before === "$") {
    return isPlural ? "dataPages" : "dataPage";
  }
  const separator = before === "-" || after === "-" ? "-" : "_";
  return `data${separator}${isPlural ? "pages" : "page"}`;
}

function _renameName(
  options: Readonly<{ name: string; context: WordContext }>,
): string {
  const { context, name } = options;
  if (KEPT_NAMES.has(name) || KEPT_NAME_REGEX.test(name)) {
    return name;
  }
  const isPrivateName = context === "code" && /^_+dashboards?$/u.test(name);
  return (
    SPECIAL_NAMES[name] ??
    name.replace(WORD_REGEX, (word, offset: number) => {
      return _renamePart({
        word,
        before: name.charAt(offset - 1),
        after: name.charAt(offset + word.length),
        context,
        isPrivateName,
      });
    })
  );
}

/** Renames every name in a piece of text that is all of one kind. */
function _renameWords(
  options: Readonly<{ text: string; context: WordContext }>,
): string {
  const { context, text } = options;
  return text.replace(NAME_REGEX, (name) => {
    return _renameName({ name, context });
  });
}

/**
 * Renames the names in a sentence that people may read, and leaves the word
 * "dashboard" itself alone.
 */
function _renameNamesInSentence(text: string): string {
  return text
    .replace(DATA_ATTRIBUTE_REGEX, _renameValue)
    .replace(PUBLISHED_FOLDER_REGEX, "data-pages")
    .replace(STORAGE_FOLDER_REGEX, "data-pages")
    .replace(NAME_REGEX, (name) => {
      return /^dashboards?$/iu.test(name) || /^dashboards?-/iu.test(name)
        ? name
        : _renameName({ name, context: "value" });
    });
}

/**
 * Renames text in which some parts are stored values. `valueRegex` captures
 * those parts, and `renameRest` renames everything between them.
 */
function _renameAroundValues(
  options: Readonly<{
    text: string;
    valueRegex: RegExp;
    renameRest: (part: string) => string;
  }>,
): string {
  const { renameRest, text, valueRegex } = options;
  return text
    .split(valueRegex)
    .map((part, index) => {
      return index % 2 === 1 ? _renameValue(part) : renameRest(part);
    })
    .join("");
}

/** Renames a block of code, or a name or an expression between backticks. */
function _renameCodeInComment(code: string): string {
  if (code.startsWith("```")) {
    return _renameAroundValues({
      text: code,
      valueRegex: EXAMPLE_VALUE_REGEX,
      renameRest: (part) => {
        return _renameWords({ text: part, context: "code" });
      },
    });
  }
  return /\s/u.test(code)
    ? _renameAroundValues({
        text: code,
        valueRegex: QUOTED_VALUE_REGEX,
        renameRest: _renameNamesInSentence,
      })
    : _renameValue(code);
}

/**
 * Renames a sentence in a comment. Text in backticks is code, a name or a
 * value, and an address in the app stays.
 */
function _renameComment(text: string): string {
  return text
    .split(CODE_IN_COMMENT_REGEX)
    .map((part, index) => {
      return index % 2 === 1
        ? _renameCodeInComment(part)
        : part.replace(/\S*dashboard\S*/giu, (chunk) => {
            return /[/]|::|\.(?:ts|tsx|sql)\b/u.test(chunk) &&
              !WORDS_WITH_SLASH_REGEX.test(chunk)
              ? _renameValue(chunk)
              : _renameWords({ text: chunk, context: "prose" });
          });
    })
    .join("")
    .replace(/\b(data page)s? page(s?)\b/giu, "$1$2");
}

/**
 * Renames a stored value, a path in storage or an address of our server.
 *
 * `/<workspace>/dashboards/...` and `/public/dashboards/...` are addresses in
 * the app and stay. `dashboards/...` with nothing before it is a path in
 * storage or on our server and gets the hyphen.
 */
function _renameValue(text: string): string {
  return text
    .replace(PUBLISHED_FOLDER_REGEX, "data-pages")
    .replace(/(?<=functions\/)dashboards(?=$|[/`"'])/gu, "data-pages")
    .replace(/(?<=tests\/database\/)dashboards(?=\/)/gu, "data_pages")
    .replace(
      /(?<=\b(?:clients|dataAgent)\/)dashboards(?=$|[/`"'])/gu,
      "dataPages",
    )
    .replace(/(?<=\/)dashboards(?=$|\$\{|[/`"'?#\\)])/gu, "\u0000")
    .replace(STORAGE_FOLDER_REGEX, "data-pages")
    .replace(NAME_REGEX, (name, offset: number, whole: string) => {
      return _isShownToPeople({ name, text: whole, offset })
        ? name
        : _renameName({ name, context: "value" });
    })
    .replaceAll("\u0000", "dashboards");
}

/**
 * Renames a file of settings. In the sentences beside them "dashboard" may be
 * the console of a service we use, so the word stays.
 */
function _renameConfig(source: string): string {
  return source
    .split("\n")
    .map((line) => {
      return line.trimStart().startsWith("#")
        ? _renameNamesInSentence(line)
        : _renameValue(line);
    })
    .join("\n");
}

const FOLDER_NAMES: ReadonlyArray<readonly [RegExp, string]> = [
  // Folders of an address in the app keep their name.
  [/^(src\/routes\/.*)$/u, "$1"],
  [
    /(^|\/)supabase\/functions\/dashboards(?=\/|$)/u,
    "$1supabase/functions/data-pages",
  ],
  [/^@sbfn\/dashboards(?=\/|$)/u, "@sbfn/data-pages"],
  [
    /(^|\/)supabase\/tests\/database\/dashboards(?=\/|$)/u,
    "$1supabase/tests/database/data_pages",
  ],
  [/(^|\/)(clients|dataAgent)\/dashboards(?=\/|$)/u, "$1$2/dataPages"],
];

/** Renames a file path or an import path, one folder at a time. */
function _renamePath(path: string): string {
  const withFolders = FOLDER_NAMES.reduce((current, [from, to]) => {
    return current.replace(from, to);
  }, path);
  return withFolders
    .split("/")
    .map((segment) => {
      return segment === "dashboards"
        ? segment
        : segment
            .split(".")
            .map((part) => {
              return _renameWords({
                text: part,
                context: path.endsWith(".sql") ? "value" : "code",
              });
            })
            .join(".");
    })
    .join("/");
}

/** A table named in a query or in an error message. */
const SQL_TABLE_REGEX =
  /\b(?:(?:from|join|into|update|table|on)\s+(?:public\.)?|public\.)dashboards\b/giu;

/** Renames SQL table references to `dashboards` into `data_pages`. */
function _renameTables(text: string): string {
  return text.replace(SQL_TABLE_REGEX, (match) => {
    return `${match.slice(0, -"dashboards".length)}data_pages`;
  });
}

/** Word, comment, value, config, path, and SQL table renamers. */
export const RenameWords = {
  /** Renames dashboard words in a code or value identifier. */
  renameWords: _renameWords,
  /** Renames dashboard identifiers appearing inside a prose sentence. */
  renameNamesInSentence: _renameNamesInSentence,
  /** Renames dashboard references inside a comment. */
  renameComment: _renameComment,
  /** Renames dashboard references inside a stored string value. */
  renameValue: _renameValue,
  /** Renames dashboard references inside configuration text. */
  renameConfig: _renameConfig,
  /** Renames dashboard segments inside a file or import path. */
  renamePath: _renamePath,
  /** Renames dashboard table names inside SQL text. */
  renameTables: _renameTables,
};
