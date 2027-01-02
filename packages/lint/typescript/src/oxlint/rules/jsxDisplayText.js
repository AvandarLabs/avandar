const URL_TOKEN =
  /^(?:[a-z][a-z\d+.-]*:\/\/\S*|(?:https?|ftp|mailto|tel|sms|data|urn):\S*|www\.\S+)$/i;
const EMAIL_TOKEN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

// Case-sensitive XHTML names whose characters are neither letters nor spaces.
// Only these need a classification substitute. Other named references contain
// a letter, or are unknown and remain literal text in JSX.
const JSX_NONLETTER_ENTITIES = new Set([
  "Dagger",
  "Prime",
  "acute",
  "amp",
  "and",
  "ang",
  "apos",
  "asymp",
  "bdquo",
  "brvbar",
  "bull",
  "cap",
  "cedil",
  "cent",
  "clubs",
  "cong",
  "copy",
  "crarr",
  "cup",
  "curren",
  "dArr",
  "dagger",
  "darr",
  "deg",
  "diams",
  "divide",
  "empty",
  "equiv",
  "euro",
  "exist",
  "forall",
  "frac12",
  "frac14",
  "frac34",
  "frasl",
  "ge",
  "gt",
  "hArr",
  "harr",
  "hearts",
  "hellip",
  "iexcl",
  "infin",
  "int",
  "iquest",
  "isin",
  "lArr",
  "lang",
  "laquo",
  "larr",
  "lceil",
  "ldquo",
  "le",
  "lfloor",
  "lowast",
  "loz",
  "lrm",
  "lsaquo",
  "lsquo",
  "lt",
  "macr",
  "mdash",
  "middot",
  "minus",
  "nabla",
  "ndash",
  "ne",
  "ni",
  "not",
  "notin",
  "nsub",
  "oline",
  "oplus",
  "or",
  "otimes",
  "para",
  "part",
  "permil",
  "perp",
  "plusmn",
  "pound",
  "prime",
  "prod",
  "prop",
  "quot",
  "rArr",
  "radic",
  "rang",
  "raquo",
  "rarr",
  "rceil",
  "rdquo",
  "reg",
  "rfloor",
  "rlm",
  "rsaquo",
  "rsquo",
  "sbquo",
  "sdot",
  "sect",
  "shy",
  "sim",
  "spades",
  "sub",
  "sube",
  "sum",
  "sup",
  "sup1",
  "sup2",
  "sup3",
  "supe",
  "there4",
  "tilde",
  "times",
  "trade",
  "uArr",
  "uarr",
  "uml",
  "weierp",
  "yen",
  "zwj",
  "zwnj",
]);
const JSX_SPACE_ENTITIES = new Set(["emsp", "ensp", "nbsp", "thinsp"]);

/**
 * Checks whether a runtime string contains translatable display copy rather
 * than punctuation, whitespace, a bare URL, or an email token. Used by
 * translatedDisplayCopy.
 */
export function isDisplayText(value) {
  if (typeof value !== "string") {
    return false;
  }
  const text = value.trim();
  return (
    /\p{L}/u.test(text) && !URL_TOKEN.test(text) && !EMAIL_TOKEN.test(text)
  );
}

/**
 * Checks whether raw JSX text or attribute text contains translatable display
 * copy after classifying XHTML and numeric character references. Used by
 * translatedDisplayCopy.
 */
export function isJsxDisplayText(value) {
  // Preserve the letter, whitespace, URL and email predicates without
  // decoding every XHTML character. A nonletter, nonspace symbol is equivalent
  // to these named characters in all four predicates. Numeric references can
  // contain ASCII URL or email delimiters and need their exact code point.
  const classified = value.replace(
    /&(?:#(?:\d+|x[\da-fA-F]+)|[a-zA-Z][\da-zA-Z]*);/g,
    (entity) => {
      if (!entity.startsWith("&#")) {
        const name = entity.slice(1, -1);
        if (JSX_SPACE_ENTITIES.has(name)) {
          return " ";
        }
        return JSX_NONLETTER_ENTITIES.has(name) ? "·" : entity;
      }
      const isHex = entity.startsWith("&#x");
      const codePoint = Number.parseInt(
        entity.slice(isHex ? 3 : 2, -1),
        isHex ? 16 : 10,
      );
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
    },
  );
  return isDisplayText(classified);
}
