const COMMENT = String.raw`(?:\/\*(?:[^*]|\*(?!\/))*\*\/|\/\/[^\r\n\u2028\u2029]*(?=[\r\n\u2028\u2029]|$))`;
const QUOTED_NAME = String.raw`(?:"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*')`;
const TRIVIA = String.raw`(?:\s|${COMMENT})*`;
const SEPARATOR = String.raw`(?:\s|${COMMENT})+`;
const ESCAPED_IDENTIFIER_PART = String.raw`\\u(?:[0-9a-fA-F]{4}|\{[0-9a-fA-F]+\})`;
const IDENTIFIER_CONTINUATION = String.raw`(?:[$_\p{ID_Continue}\u200c\u200d]|${ESCAPED_IDENTIFIER_PART})`;
const IDENTIFIER = String.raw`(?:[$_\p{ID_Start}]|${ESCAPED_IDENTIFIER_PART})${IDENTIFIER_CONTINUATION}*(?!${IDENTIFIER_CONTINUATION})`;
const TYPE_MODIFIER = String.raw`(?:(type)(?!${IDENTIFIER_CONTINUATION})${TRIVIA})?`;
const NAMESPACE_CLAUSE = String.raw`\*${TRIVIA}as${SEPARATOR}${IDENTIFIER}`;
const NAMED_CLAUSE = String.raw`\{(?:${COMMENT}|${QUOTED_NAME}|${ESCAPED_IDENTIFIER_PART}|[^/\\"'{}])*\}`;
const SECONDARY_CLAUSE = String.raw`(?:${NAMESPACE_CLAUSE}|${NAMED_CLAUSE})`;
const IMPORT_CLAUSE = String.raw`(?:${IDENTIFIER}(?:${TRIVIA},${TRIVIA}${SECONDARY_CLAUSE})?|${SECONDARY_CLAUSE})`;
const DEFER_MODIFIER = String.raw`(?:defer${TRIVIA}(?=\*))?`;

// Match each candidate after the import keyword. Requiring a complete
// default, namespace or named clause disambiguates the optional type
// modifier from a default binding named "type".
const IMPORT_DECLARATION_PATTERN = new RegExp(
  String.raw`${TRIVIA}${TYPE_MODIFIER}${DEFER_MODIFIER}(${IMPORT_CLAUSE})${TRIVIA}from${TRIVIA}(${QUOTED_NAME})`,
  "uy",
);
const IMPORT_EQUALS_PATTERN = new RegExp(
  String.raw`${TRIVIA}${TYPE_MODIFIER}(${IDENTIFIER})${TRIVIA}=${TRIVIA}(?:require${TRIVIA}\(${TRIVIA}(${QUOTED_NAME})${TRIVIA}\)|${IDENTIFIER}(?:${TRIVIA}\.${TRIVIA}${IDENTIFIER})*)`,
  "uy",
);
const CLAUSE_COMMENT_PATTERN = new RegExp(`${QUOTED_NAME}|(${COMMENT})`, "g");
const CLAUSE_BINDINGS_PATTERN = new RegExp(
  String.raw`^(?:(${IDENTIFIER})(?:\s*,\s*|\s*$))?(?:\*\s*as\s+(${IDENTIFIER})|\{([\s\S]*)\})?$`,
  "u",
);
const NAMED_SPECIFIERS_PATTERN = new RegExp(
  String.raw`(?:${QUOTED_NAME}|[^,"'])+`,
  "gu",
);
const NAMED_BINDING_PATTERN = new RegExp(
  String.raw`^${TYPE_MODIFIER}(${IDENTIFIER}|${QUOTED_NAME})(?:\s*as\s+(${IDENTIFIER}))?$`,
  "u",
);
const IDENTIFIER_PATTERN =
  /^[$_\p{ID_Start}](?:[$_\p{ID_Continue}]|\u{200c}|\u{200d})*$/u;
const NON_VITEST_RUNNER_MODULE_PATTERN: RegExp =
  /^(?:@playwright\/test|playwright\/.+|jest(?:\/.+)?|@jest\/globals|node:test)$/;
const TEST_FUNCTION_NAMES: readonly string[] = ["test", "it"];

type ValueImport = {
  module: string;
  outerNames: string[];
  namedBindings: Array<{ imported: string; local: string }>;
  hasUnknownBindings: boolean;
};

function _getValueImport(match: RegExpExecArray): ValueImport {
  const clause = match[2]!
    .replace(CLAUSE_COMMENT_PATTERN, (text, comment) => {
      return comment ? " " : text;
    })
    .trim();
  const module = match[3]!.slice(1, -1);
  const bindings = CLAUSE_BINDINGS_PATTERN.exec(clause);
  const outerNames = [bindings?.[1], bindings?.[2]].filter((name) => {
    return name !== undefined;
  });
  const namedList = bindings?.[3] ?? "";
  const namedBindings: ValueImport["namedBindings"] = [];
  let hasUnknownBindings = !bindings;
  Array.from(namedList.matchAll(NAMED_SPECIFIERS_PATTERN)).forEach((part) => {
    const specifier = part[0].trim();
    if (specifier.length === 0) {
      return;
    }
    const binding = NAMED_BINDING_PATTERN.exec(specifier);
    if (!binding) {
      hasUnknownBindings = true;
    } else if (!binding[1]) {
      namedBindings.push({
        imported: binding[2]!,
        local: binding[3] ?? binding[2]!,
      });
    }
  });
  return { module, outerNames, namedBindings, hasUnknownBindings };
}

/** Whether one value import could bind a non-Vitest test function. */
function _bindsNonVitestTest({
  module,
  outerNames,
  namedBindings,
  hasUnknownBindings,
}: Readonly<ValueImport>): boolean {
  if (module === "vitest") {
    return false;
  }
  const names = namedBindings.flatMap(({ imported, local }) => {
    return [imported, local];
  });
  const hasRuntimeBindings = outerNames.length > 0 || namedBindings.length > 0;
  return (
    hasUnknownBindings ||
    [...outerNames, ...names].some((name) => {
      // An unrecognized spelling, such as an escaped identifier or a
      // quoted export name, cannot establish that this is only a data import.
      return (
        TEST_FUNCTION_NAMES.includes(name) || !IDENTIFIER_PATTERN.test(name)
      );
    }) ||
    (hasRuntimeBindings &&
      (NON_VITEST_RUNNER_MODULE_PATTERN.test(module) || module.includes("\\")))
  );
}

/**
 * Whether a TypeScript import-equals declaration could introduce another
 * runner. Such a binding cannot supply the original Vitest witness.
 */
function _bindsUncertainImportEquals(match: RegExpExecArray): boolean {
  const local = match[2]!;
  const module = match[3]?.slice(1, -1) ?? "";
  return (
    !match[1] &&
    (TEST_FUNCTION_NAMES.includes(local) ||
      !IDENTIFIER_PATTERN.test(local) ||
      NON_VITEST_RUNNER_MODULE_PATTERN.test(module) ||
      module.includes("\\"))
  );
}

// A candidate taken from text must be safe to use as a call expression even
// when the import text occurs in a comment or string.
const RESERVED_NAMES = new Set([
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "import",
  "in",
  "instanceof",
  "let",
  "new",
  "null",
  "return",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "var",
  "void",
  "while",
  "with",
  "yield",
  "implements",
  "interface",
  "package",
  "private",
  "protected",
  "public",
  "static",
]);

/**
 * Finds runner import candidates for createNativeSeedFromSource and
 * makeUiWitnessesFromSource.
 * The engine must still resolve an original Vitest binding
 * to credit an assertion witness.
 */
export function getTestWitnessContextFromSource(source: string): {
  hasNonVitestTests: boolean;
  vitestBinding: string | undefined;
} {
  const imports: ValueImport[] = [];
  let hasUncertainImportEquals = false;
  // Examine each keyword independently. Import-like text in a comment or
  // string must not conceal a later, actual runner declaration.
  Array.from(source.matchAll(/\bimport\b/g)).forEach((keyword) => {
    const clauseStart = keyword.index! + keyword[0].length;
    IMPORT_DECLARATION_PATTERN.lastIndex = clauseStart;
    const match = IMPORT_DECLARATION_PATTERN.exec(source);
    if (match) {
      if (!match[1]) {
        imports.push(_getValueImport(match));
      }
    } else {
      IMPORT_EQUALS_PATTERN.lastIndex = clauseStart;
      const importEquals = IMPORT_EQUALS_PATTERN.exec(source);
      hasUncertainImportEquals ||=
        !!importEquals && _bindsUncertainImportEquals(importEquals);
    }
  });
  const hasNonVitestTests =
    hasUncertainImportEquals || imports.some(_bindsNonVitestTest);
  const vitestBinding = imports
    .filter(({ module }) => {
      return module === "vitest";
    })
    .flatMap(({ namedBindings }) => {
      return namedBindings;
    })
    .find(({ imported, local }) => {
      return (
        TEST_FUNCTION_NAMES.includes(imported) &&
        IDENTIFIER_PATTERN.test(local) &&
        !RESERVED_NAMES.has(local)
      );
    })?.local;
  return { hasNonVitestTests, vitestBinding };
}
