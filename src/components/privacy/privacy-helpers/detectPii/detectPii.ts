/** Public type for pii category. */
export type PiiCategory =
  | "direct_identifier"
  | "government_id"
  | "demographic_sensitive"
  | "financial"
  | "medical"
  | "precise_location"
  | "free_text_risky";

/** Public type for pii severity. */
export type PiiSeverity = "clean" | "warning" | "critical";

/** Public type for pii pattern hit. */
export type PiiPatternHit = {
  /** Where the hit came from: column-name layer or content layer. */
  layer: "column_name" | "content";
  category: PiiCategory;
  /** Stable, user-presentable label (e.g. "Email", "Phone number"). */
  label: string;
  /** Optional sample value the regex matched. Capped at 80 chars. */
  sampleValue?: string;
};

/** Result returned by pii detection. */
export type PiiDetectionResult = {
  severity: PiiSeverity;
  hits: PiiPatternHit[];
  /** True when the medical-strict tier applies. */
  isMedical: boolean;
};

const COLUMN_NAME_KEYWORDS: Array<{
  category: PiiCategory;
  label: string;
  keywords: string[];
}> = [
  {
    category: "direct_identifier",
    label: "Name",
    keywords: ["first_name", "last_name", "fname", "lname", "full_name"],
  },
  {
    category: "direct_identifier",
    label: "Contact",
    keywords: ["email", "phone", "mobile", "cell", "telephone", "contact"],
  },
  {
    category: "direct_identifier",
    label: "Address",
    keywords: ["address", "street", "addr", "zip", "postal", "postcode"],
  },
  {
    category: "government_id",
    label: "Government ID",
    keywords: [
      "ssn",
      "social_security",
      "national_id",
      "nin",
      "passport",
      "drivers_license",
      "tax_id",
      "ein",
      "sin",
    ],
  },
  {
    category: "demographic_sensitive",
    label: "Demographic info",
    keywords: [
      "dob",
      "birth_date",
      "date_of_birth",
      "age",
      "gender",
      "sex",
      "ethnicity",
      "race",
      "religion",
      "orientation",
    ],
  },
  {
    category: "financial",
    label: "Financial",
    keywords: [
      "account",
      "iban",
      "swift",
      "card",
      "cc",
      "cvv",
      "bank",
      "routing",
    ],
  },
  {
    category: "medical",
    label: "Medical",
    keywords: [
      "patient",
      "mrn",
      "diagnosis",
      "medication",
      "condition",
      "health_status",
      "hiv",
      "prescription",
    ],
  },
  {
    category: "precise_location",
    label: "Precise location",
    keywords: [
      "lat",
      "latitude",
      "lng",
      "longitude",
      "lon",
      "gps",
      "coords",
      "geolocation",
    ],
  },
  {
    category: "free_text_risky",
    label: "Free-text field",
    keywords: [
      "notes",
      "comments",
      "description",
      "bio",
      "feedback",
      "remarks",
      "narrative",
      "story",
    ],
  },
];

/**
 * Every keyword the column-name check looks for, such as `email` or
 * `date_of_birth`. Exported for checks that match the same words more
 * strictly, for example as whole words of a normalized column name.
 */
export const PII_COLUMN_NAME_KEYWORDS: readonly string[] =
  COLUMN_NAME_KEYWORDS.flatMap((entry) => {
    return entry.keywords;
  });

// Standalone "name" (not in a compound like "first_name") is a direct
// identifier hit. We add it after the table to keep compound matching from
// double-firing.
const STANDALONE_NAME_PATTERN = /^name$|_name$|^name_/i;

type ContentPattern = {
  category: PiiCategory;
  label: string;
  regex: RegExp;
  /**
   * Extra validation called per match, e.g. Luhn for credit cards. Returns
   * true if the match should be kept.
   */
  validate?: (match: string) => boolean;
};

const CONTENT_PATTERNS: ContentPattern[] = [
  {
    category: "direct_identifier",
    label: "Email",
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/,
  },
  {
    category: "direct_identifier",
    label: "Phone number",
    // Match US-style numbers first, then loose international as a fallback
    // inside the same pattern. The leading digit count is bounded to avoid
    // matching long invoice numbers, etc.
    regex: /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/,
  },
  {
    category: "government_id",
    label: "US SSN",
    regex: /\b\d{3}-\d{2}-\d{4}\b/,
  },
  {
    category: "financial",
    label: "Credit card",
    regex: /\b\d{13,19}\b/,
    validate: (match) => {
      const digits = match.replace(/\D/g, "");
      return _passesLuhn(digits);
    },
  },
  {
    category: "financial",
    label: "IBAN",
    regex: /\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/,
  },
  {
    category: "direct_identifier",
    label: "IP address",
    regex: /\b(?:\d{1,3}\.){3}\d{1,3}\b/,
  },
  {
    category: "demographic_sensitive",
    label: "Date of birth",
    regex: /\b(0?[1-9]|1[0-2])[/-](0?[1-9]|[12]\d|3[01])[/-](19|20)\d{2}\b/,
  },
  {
    category: "direct_identifier",
    label: "Street address",
    regex: /^\d+\s+\w+\s+(St|Ave|Rd|Blvd|Dr|Ln|Way|Ct)\b/i,
  },
];

const CATEGORY_CRITICAL: ReadonlySet<PiiCategory> = new Set([
  "direct_identifier",
  "government_id",
  "medical",
  "financial",
  "precise_location",
]);

const CATEGORY_WARNING: ReadonlySet<PiiCategory> = new Set([
  "demographic_sensitive",
  "free_text_risky",
]);

function _passesLuhn(digits: string): boolean {
  if (digits.length < 13 || digits.length > 19) {
    return false;
  }
  const digitValues = Array.from(digits, (character) => {
    return character.charCodeAt(0) - 48;
  });
  if (
    digitValues.some((digitValue) => {
      return digitValue < 0 || digitValue > 9;
    })
  ) {
    return false;
  }
  const sum = digitValues.reverse().reduce((total, digitValue, index) => {
    const doubled = index % 2 === 1 ? digitValue * 2 : digitValue;
    return total + (doubled > 9 ? doubled - 9 : doubled);
  }, 0);
  return sum % 10 === 0;
}

function _detectFromColumnName(columnName: string): PiiPatternHit[] {
  const normalized = columnName.toLowerCase();

  const hits: PiiPatternHit[] = COLUMN_NAME_KEYWORDS.filter((entry) => {
    return entry.keywords.some((kw) => {
      return normalized.includes(kw);
    });
  }).map((entry) => {
    return {
      layer: "column_name" as const,
      category: entry.category,
      label: entry.label,
    };
  });

  if (STANDALONE_NAME_PATTERN.test(normalized)) {
    const alreadyHasName = hits.some((h) => {
      return h.label === "Name";
    });
    if (!alreadyHasName) {
      hits.push({
        layer: "column_name",
        category: "direct_identifier",
        label: "Name",
      });
    }
  }

  return hits;
}

function _detectFromContent(values: readonly unknown[]): PiiPatternHit[] {
  const hits: PiiPatternHit[] = [];
  const seen = new Set<string>();

  values.forEach((value) => {
    if (value == null) {
      return;
    }
    const text = String(value);
    if (text.length === 0) {
      return;
    }

    CONTENT_PATTERNS.forEach((pattern) => {
      const match = pattern.regex.exec(text);
      if (!match || (pattern.validate && !pattern.validate(match[0]))) {
        return;
      }
      if (seen.has(pattern.label)) {
        return;
      }
      seen.add(pattern.label);
      hits.push({
        layer: "content",
        category: pattern.category,
        label: pattern.label,
        sampleValue: match[0].slice(0, 80),
      });
    });
  });

  return hits;
}

function _maxSeverity(hits: readonly PiiPatternHit[]): PiiSeverity {
  if (
    hits.some((h) => {
      return CATEGORY_CRITICAL.has(h.category);
    })
  ) {
    return "critical";
  }
  return hits.some((h) => {
    return CATEGORY_WARNING.has(h.category);
  })
    ? "warning"
    : "clean";
}

/**
 * Inspects optional column names and row values for personal or medical data.
 * Returns severity, detected hits, and whether medical data was found.
 */
export function detectPii(input: {
  columnName?: string;
  values?: readonly unknown[];
}): PiiDetectionResult {
  const columnHits = input.columnName
    ? _detectFromColumnName(input.columnName)
    : [];
  const contentHits = input.values ? _detectFromContent(input.values) : [];

  const hits = [...columnHits, ...contentHits];
  let severity = _maxSeverity(hits);

  // Spec rule: when both layers fire, severity is critical regardless of
  // category. This prevents a "warning" column-name severity from masking
  // an actual content match.
  if (columnHits.length > 0 && contentHits.length > 0) {
    severity = "critical";
  }

  const isMedical = hits.some((h) => {
    return h.category === "medical";
  });

  return { severity, hits, isMedical };
}

/**
 * True when a piece of free text, such as a chart title or a SQL string
 * literal, contains a value that looks like personal data (an email, phone
 * number, government id, and so on). Uses the same content patterns as
 * {@link detectPii}, and counts warnings as well as critical hits.
 */
export function isPersonalDataText(text: string): boolean {
  return detectPii({ values: [text] }).severity !== "clean";
}
