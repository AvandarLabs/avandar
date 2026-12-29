import { getInsertionAnchor } from "./inlineObjectTypeComments.js";
import { isImportedOperand } from "./propertyHelperOperands.js";
import { findVariableFromName } from "./scopeLookup.js";

const UTILS_SOURCE = "@avandar/utils";
const RULE_NAME = "avandar/property-helper-callbacks";
const DISABLE_COMMENT = /\b(?:oxlint|eslint)-disable\b/;
const LINE_BREAK = /\r\n|[\n\r\u2028\u2029]/;
const TYPE_PARENTS = new Set([
  "TSClassImplements",
  "TSInterfaceHeritage",
  "TSQualifiedName",
  "TSTypeQuery",
  "TSTypeReference",
]);

function _getImports(sourceCode) {
  return sourceCode.ast.body.filter((statement) => {
    return statement.type === "ImportDeclaration";
  });
}

function _getRuntimeUtilityImports(sourceCode) {
  return _getImports(sourceCode).filter((declaration) => {
    return (
      declaration.source.value === UTILS_SOURCE &&
      declaration.importKind !== "type"
    );
  });
}

function _isTypeOnlyReference(reference) {
  const { parent } = reference.identifier;
  return (
    (reference.isTypeReference && !reference.isValueReference) ||
    TYPE_PARENTS.has(parent.type) ||
    (parent.type === "ExportSpecifier" &&
      (parent.exportKind === "type" || parent.parent?.exportKind === "type"))
  );
}

/**
 * Tells whether a file uses an imported name only as a type. Another rule's
 * fix may turn that import into `import type` in the same pass, so a value
 * must not rely on it.
 */
function _isTypeOnly({ sourceCode, specifier }) {
  const [variable] = sourceCode.getDeclaredVariables(specifier);
  return (
    specifier.importKind === "type" ||
    (variable.references.length > 0 &&
      variable.references.every(_isTypeOnlyReference))
  );
}

/** Tells whether any scope of the file declares or reads `name`. */
function _isNameTaken({ sourceCode, name }) {
  return sourceCode.scopeManager.scopes.some((scope) => {
    return (
      scope.set.has(name) ||
      scope.through.some((reference) => {
        return reference.identifier.name === name;
      })
    );
  });
}

/**
 * Finds the name to call a site's helper by. An existing import counts only
 * where no local binding shadows it. A helper that is not imported yet keeps
 * its own name, which must be free in the whole file.
 */
function _getHelperBinding({ sourceCode, site }) {
  const specifier = _getRuntimeUtilityImports(sourceCode)
    .flatMap((declaration) => {
      return declaration.specifiers;
    })
    .find((entry) => {
      return (
        entry.type === "ImportSpecifier" &&
        entry.imported.name === site.helper &&
        !_isTypeOnly({ sourceCode, specifier: entry })
      );
    });
  if (!specifier) {
    return _isNameTaken({ sourceCode, name: site.helper })
      ? undefined
      : { localName: site.helper, isNew: true };
  }
  const { local } = specifier;
  const variable = findVariableFromName({
    sourceCode,
    node: site.callback.parent,
    name: local.name,
  });
  return variable?.identifiers.includes(local)
    ? { localName: local.name, isNew: false }
    : undefined;
}

/** Returns the end of `node`, past every comment that trails it on its line. */
function _getEndWithTrailingComments({ sourceCode, node }) {
  const following = sourceCode.getTokenAfter(node, { includeComments: true });
  return following &&
    ["Line", "Block"].includes(following.type) &&
    following.loc.start.line === node.loc.end.line
    ? _getEndWithTrailingComments({ sourceCode, node: following })
    : node.range[1];
}

/** Plans an edit that adds `list` to an existing runtime utils import. */
function _getMergeEdit({ sourceCode, list }) {
  const declarations = _getRuntimeUtilityImports(sourceCode);
  const named = declarations.findLast(({ specifiers }) => {
    return specifiers.some((specifier) => {
      return (
        specifier.type === "ImportSpecifier" &&
        !_isTypeOnly({ sourceCode, specifier })
      );
    });
  });
  if (named) {
    return { offset: named.specifiers.at(-1).range[1], text: `, ${list}` };
  }
  const bare = declarations.find((declaration) => {
    return sourceCode.getFirstToken(declaration, 1).type === "String";
  });
  return bare && { offset: bare.source.range[0], text: `{ ${list} } from ` };
}

/**
 * Plans one edit that imports `names`: into the file's runtime utils import,
 * else as a new statement below the last import, else above the first
 * statement of a module without imports. Returns `undefined` when the file is
 * a script or a directive pins its first line.
 */
function _getImportEdit({ sourceCode, names }) {
  const list = names.join(", ");
  const mergeEdit = _getMergeEdit({ sourceCode, list });
  if (mergeEdit) {
    return mergeEdit;
  }
  const newline = LINE_BREAK.exec(sourceCode.text)?.[0] ?? "\n";
  const statement = `import { ${list} } from "${UTILS_SOURCE}";`;
  const lastImport = _getImports(sourceCode).at(-1);
  if (lastImport) {
    return {
      offset: _getEndWithTrailingComments({ sourceCode, node: lastImport }),
      text: `${newline}${statement}`,
    };
  }
  const isModule = sourceCode.ast.body.some((entry) => {
    return entry.type.startsWith("Export");
  });
  const firstStatement = sourceCode.ast.body.find((entry) => {
    return !entry.directive;
  });
  const anchor =
    isModule && getInsertionAnchor({ sourceCode, statement: firstStatement });
  return anchor
    ? { offset: anchor.range[0], text: `${statement}${newline}${newline}` }
    : undefined;
}

function _getReplacementText({ sourceCode, site, localName }) {
  const helperArguments = [
    ...(site.path.length ? [JSON.stringify(site.path.join("."))] : []),
    ...(site.operand ? [sourceCode.getText(site.operand)] : []),
  ];
  return `${localName}(${helperArguments.join(", ")})`;
}

/**
 * Returns the call each reported callback should become, such as
 * `propGt("count", 0)`, for the rule's message. It uses the helper's exported
 * name even where the file imports it under another one.
 */
export function getHelperCallText({ sourceCode, site }) {
  return _getReplacementText({ sourceCode, site, localName: site.helper });
}

function _matchesDirectiveRule(value) {
  return value.split(",").some((name) => {
    return name.trim() === RULE_NAME;
  });
}

/**
 * Tells whether a disable directive suppresses this rule on `node`. Tracks
 * blanket and rule-specific disable regions independently, matching Oxlint.
 */
function _isDisabled({ sourceCode, node }) {
  if (typeof sourceCode.getDisableDirectives !== "function") {
    return false;
  }
  const { directives } = sourceCode.getDisableDirectives();
  const startLine = node.loc.start.line;
  let isAllDisabled = false;
  let isRuleDisabled = false;
  const lineDisabled = directives.some(({ node: comment, type, value }) => {
    const isBlanket = !value;
    const isRule = Boolean(value) && _matchesDirectiveRule(value);
    if (!isBlanket && !isRule) {
      return false;
    }
    if (type === "disable-line") {
      return (
        startLine >= comment.loc.start.line && startLine <= comment.loc.end.line
      );
    }
    if (type === "disable-next-line") {
      return comment.loc.end.line + 1 === startLine;
    }
    if (comment.range[1] <= node.range[0]) {
      if (isBlanket) {
        isAllDisabled = type === "disable";
      }
      if (isRule) {
        isRuleDisabled = type === "disable";
      }
    }
    return false;
  });
  return lineDisabled || isAllDisabled || isRuleDisabled;
}

function _getFixPlans({ sourceCode, sites }) {
  return sites
    .filter((site) => {
      // A dotted helper throws on a missing key where inline code compares
      // `undefined`, so a human must confirm every key on the path exists.
      return (
        site.path.length < 2 &&
        !_isDisabled({ sourceCode, node: site.callback }) &&
        !sourceCode.getCommentsInside(site.callback).length &&
        !isImportedOperand({ sourceCode, operand: site.operand })
      );
    })
    .map((site) => {
      return {
        site,
        binding: _getHelperBinding({ sourceCode, site }),
      };
    })
    .filter(({ binding }) => {
      return binding;
    });
}

function _needsIsolatedEdits(sourceCode) {
  return (
    typeof sourceCode.getDisableDirectives !== "function" &&
    sourceCode.getAllComments().some((comment) => {
      return DISABLE_COMMENT.test(comment.value);
    })
  );
}

function _buildIsolatedFixes({ sourceCode, plans }) {
  return new Map(
    plans.flatMap((plan) => {
      const importEdit = plan.binding.isNew
        ? _getImportEdit({ sourceCode, names: [plan.binding.localName] })
        : undefined;
      if (plan.binding.isNew && !importEdit) {
        return [];
      }
      return [
        [
          plan.site.callback,
          (fixer) => {
            const replacement = fixer.replaceText(
              plan.site.callback,
              _getReplacementText({
                sourceCode,
                site: plan.site,
                localName: plan.binding.localName,
              }),
            );
            return importEdit
              ? [
                  fixer.insertTextAfterRange(
                    [importEdit.offset, importEdit.offset],
                    importEdit.text,
                  ),
                  replacement,
                ]
              : replacement;
          },
        ],
      ];
    }),
  );
}

function _getImportEditForPlans({ sourceCode, plans }) {
  const names = plans
    .filter(({ binding }) => {
      return binding.isNew;
    })
    .map(({ binding }) => {
      return binding.localName;
    });
  return names.length
    ? _getImportEdit({ sourceCode, names: [...new Set(names)] })
    : undefined;
}

/**
 * Builds the `--fix` edit for each callback that can be replaced safely, keyed
 * by callback node. When the file already imports every helper, each callback
 * has its own edit. Otherwise every callback carries the same edit, which adds
 * the imports and replaces all of them, so a single pass can never leave a
 * helper without its import.
 *
 * A callback gets no edit when it contains a comment, when the helper's name
 * is taken in the file, or when the file has no safe place for the import.
 */
export function getPropertyHelperFixes({ sourceCode, sites }) {
  const plans = _getFixPlans({ sourceCode, sites });
  if (_needsIsolatedEdits(sourceCode)) {
    return _buildIsolatedFixes({ sourceCode, plans });
  }
  const importEdit = _getImportEditForPlans({ sourceCode, plans });
  const fixable = importEdit
    ? plans
    : plans.filter(({ binding }) => {
        return !binding.isNew;
      });
  const replaceCallback = ({ fixer, plan: { site, binding } }) => {
    return fixer.replaceText(
      site.callback,
      _getReplacementText({ sourceCode, site, localName: binding.localName }),
    );
  };
  return new Map(
    fixable.map((plan) => {
      return [
        plan.site.callback,
        (fixer) => {
          return importEdit
            ? [
                fixer.insertTextAfterRange(
                  [importEdit.offset, importEdit.offset],
                  importEdit.text,
                ),
                ...fixable.map((entry) => {
                  return replaceCallback({ fixer, plan: entry });
                }),
              ]
            : replaceCallback({ fixer, plan });
        },
      ];
    }),
  );
}
