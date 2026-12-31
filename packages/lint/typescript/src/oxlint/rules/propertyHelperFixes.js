import { getInsertionAnchor } from "./inlineObjectTypeComments.js";
import { isImportedOperand } from "./propertyHelperOperands.js";
import { findVariableFromName } from "./scopeLookup.js";

const UTILS_SOURCE = "@avandar/utils";
const DIRECTIVE_COMMENT =
  /^\s*(?:eslint|oxlint)-(disable(?:-next-line|-line)?|enable)(?=\s|$)([^]*)$/u;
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
 * `propGt("count", 0)`, using the helper's exported name even when imported
 * under an alias. Used by `propertyHelperCallbacks` for its diagnostic text.
 */
export function getHelperCallTextFromSite({ sourceCode, site }) {
  return _getReplacementText({ sourceCode, site, localName: site.helper });
}

/** Lists the disable and enable comments that apply to this rule. */
function _getRuleDirectives(sourceCode) {
  return sourceCode.getAllComments().flatMap((comment) => {
    const [, type, text] = DIRECTIVE_COMMENT.exec(comment.value) ?? [];
    if (!type) {
      return [];
    }
    const names = text
      .split("--", 1)[0]
      .split(/[\s,]+/)
      .filter(Boolean);
    const isBlanket = !names.length;
    return isBlanket || names.includes("avandar/property-helper-callbacks")
      ? [{ comment, type, isBlanket }]
      : [];
  });
}

/**
 * Tells whether a disable comment suppresses this rule on `node`. It follows
 * Oxlint's own matching rather than `sourceCode.getDisableDirectives`, which
 * drops a `disable-line` comment that spans lines although Oxlint honors it.
 */
function _isDisabled({ sourceCode, node }) {
  const [start] = node.range;
  const { line } = node.loc.start;
  const directives = _getRuleDirectives(sourceCode);
  const isLineDisabled = directives.some(({ comment, type }) => {
    if (type === "disable-line") {
      return start < comment.range[0] && line === comment.loc.start.line;
    }
    if (type === "disable-next-line") {
      // The comment also covers the code after it on its own last line.
      return (
        start >= comment.range[1] &&
        [0, 1].includes(line - comment.loc.end.line)
      );
    }
    return false;
  });
  // Oxlint tracks blanket and named regions independently.
  const regionDirectives = directives.filter(({ comment, type }) => {
    return ["disable", "enable"].includes(type) && comment.range[1] <= start;
  });
  const lastBlanket = regionDirectives.findLast(({ isBlanket }) => {
    return isBlanket;
  });
  const lastNamed = regionDirectives.findLast(({ isBlanket }) => {
    return !isBlanket;
  });
  return (
    isLineDisabled ||
    lastBlanket?.type === "disable" ||
    lastNamed?.type === "disable"
  );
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
 * by callback node. Omits callbacks that contain a comment, collide with a
 * local binding, or lack a safe place for a new import. Used by
 * `propertyHelperCallbacks`.
 */
export function makePropertyHelperFixesFromSites({ sourceCode, sites }) {
  const plans = _getFixPlans({ sourceCode, sites });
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
  // When new imports are needed, every callback carries the combined edit so a
  // single pass never leaves a helper call without its import.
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
