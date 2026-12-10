import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";

const RULE_ID = "avlint-ts-022";
const FUNCTION_INIT_TYPES = new Set([
  "ArrowFunctionExpression",
  "FunctionExpression",
]);
const VALUE_EXPORT_TYPES = new Set([
  "FunctionDeclaration",
  "ClassDeclaration",
  "TSEnumDeclaration",
  "TSModuleDeclaration",
  "TSDeclareFunction",
]);

/** Reads the file name up to its first dot, as `run` in `run.test.ts`. */
function _getFileStem(filename) {
  return filename.split(/[\\/]/).pop().split(".")[0];
}

/**
 * Lists the declarations a top-level statement makes, each with its name,
 * the node whose position counts, and whether it is a helper: a
 * module-private function declaration, or a `const` bound to an arrow
 * function or function expression.
 */
function _getStatementUnits({ statement, isExport }) {
  if (statement?.type === "FunctionDeclaration" && statement.id) {
    const isHelper = !isExport && Boolean(statement.body);
    return [{ node: statement, id: statement.id, isExport, isHelper }];
  }
  if (statement?.type === "VariableDeclaration") {
    return statement.declarations
      .filter((declarator) => {
        return declarator.id.type === "Identifier";
      })
      .map((declarator) => {
        const isHelper =
          !isExport &&
          statement.kind === "const" &&
          FUNCTION_INIT_TYPES.has(declarator.init?.type);
        return { node: declarator, id: declarator.id, isExport, isHelper };
      });
  }
  if (statement?.type === "ClassDeclaration" && statement.id) {
    return [{ node: statement, id: statement.id, isExport, isHelper: false }];
  }
  return [];
}

/**
 * Adds the units an `export` declaration or list makes to `units`, the value
 * names it exports to `exportNames`, and the local names an `export { ... }`
 * list exports to `localExportNames`.
 */
function _collectNamedExport({
  statement,
  units,
  exportNames,
  localExportNames,
}) {
  const declaration = statement.declaration;
  if (declaration) {
    const declaredUnits = _getStatementUnits({
      statement: declaration,
      isExport: true,
    });
    units.push(...declaredUnits);
    declaredUnits.forEach((unit) => {
      exportNames.add(unit.id.name);
    });
    if (VALUE_EXPORT_TYPES.has(declaration.type) && declaration.id?.name) {
      exportNames.add(declaration.id.name);
    }
    return;
  }
  if (statement.exportKind === "type") {
    return;
  }
  statement.specifiers
    .filter((specifier) => {
      return specifier.exportKind !== "type";
    })
    .forEach((specifier) => {
      exportNames.add(specifier.exported.name ?? specifier.exported.value);
      if (!statement.source) {
        localExportNames.add(specifier.local.name);
      }
    });
}

/**
 * Adds the unit an `export default` makes to `units` and the name it exports
 * to `exportNames`, or, for `export default <name>`, adds that name to both
 * `exportNames` and `localExportNames`.
 */
function _collectDefaultExport({
  statement,
  units,
  exportNames,
  localExportNames,
}) {
  const declaration = statement.declaration;
  if (declaration.type === "Identifier") {
    exportNames.add(declaration.name);
    localExportNames.add(declaration.name);
    return;
  }
  const declaredUnits = _getStatementUnits({
    statement: declaration,
    isExport: true,
  });
  units.push(
    ...(declaredUnits.length
      ? declaredUnits
      : [{ node: declaration, isExport: true, isHelper: false }]),
  );
  exportNames.add(declaredUnits[0]?.id.name ?? "default");
}

/**
 * Reads a module's top-level declarations, the names it exports as values
 * and whether it re-exports a whole module with `export *`. A declaration
 * exported by an `export { ... }` list or `export default <name>` counts as
 * an export, not a helper.
 */
function _readModule(program) {
  const units = [];
  const names = { exportNames: new Set(), localExportNames: new Set() };
  program.body.forEach((statement) => {
    if (statement.type === "ExportNamedDeclaration") {
      _collectNamedExport({ statement, units, ...names });
    } else if (statement.type === "ExportDefaultDeclaration") {
      _collectDefaultExport({ statement, units, ...names });
    } else {
      units.push(..._getStatementUnits({ statement, isExport: false }));
    }
  });
  const hasStarExport = program.body.some((statement) => {
    return (
      statement.type === "ExportAllDeclaration" &&
      statement.exportKind !== "type"
    );
  });
  const exportNames = names.exportNames;
  const localExportedUnits = units.filter((unit) => {
    return !unit.isExport && names.localExportNames.has(unit.id.name);
  });
  localExportedUnits.forEach((unit) => {
    Object.assign(unit, { isExport: true, isHelper: false });
  });
  return { units, exportNames, hasStarExport };
}

/** Finds the top-level declaration that holds `identifier`, if any. */
function _findUnit({ identifier, unitsByNode }) {
  let statement = identifier;
  while (statement.parent && statement.parent.type !== "Program") {
    statement = statement.parent;
  }
  const declaration = statement.declaration ?? statement;
  if (declaration.type !== "VariableDeclaration") {
    return unitsByNode.get(declaration);
  }
  const declarator = declaration.declarations.find((candidate) => {
    return (
      identifier.range[0] >= candidate.range[0] &&
      identifier.range[1] <= candidate.range[1]
    );
  });
  return unitsByNode.get(declarator);
}

/**
 * Maps each top-level declaration to the named declarations its code refers
 * to, ignoring a declaration's references to itself.
 */
function _getUsesByUnit({ sourceCode, units }) {
  const unitsByNode = new Map(
    units.map((unit) => {
      return [unit.node, unit];
    }),
  );
  const usesByUnit = new Map(
    units.map((unit) => {
      return [unit, new Set()];
    }),
  );
  units
    .filter((unit) => {
      return unit.id;
    })
    .forEach((target) => {
      const variable = sourceCode
        .getDeclaredVariables(target.node)
        .find((candidate) => {
          return candidate.identifiers.includes(target.id);
        });
      (variable?.references ?? []).forEach((reference) => {
        const user = _findUnit({
          identifier: reference.identifier,
          unitsByNode,
        });
        if (user && user !== target) {
          usesByUnit.get(user).add(target);
        }
      });
    });
  return usesByUnit;
}

/**
 * Collects every declaration `start` reaches through its uses, passing only
 * through helpers, into `reached`. The result holds helpers and the exports
 * they reach.
 */
function _getReachable({ start, usesByUnit, reached = new Set() }) {
  usesByUnit.get(start).forEach((unit) => {
    if (!reached.has(unit)) {
      reached.add(unit);
      if (unit.isHelper) {
        _getReachable({ start: unit, usesByUnit, reached });
      }
    }
  });
  return reached;
}

/**
 * Finds the first export that uses `helper`, directly or through other
 * helpers, leaving out exports it is mutually recursive with.
 */
function _findFirstUser({ helper, reachedByExport, usesByUnit }) {
  const reachedFromHelper = _getReachable({ start: helper, usesByUnit });
  return [...reachedByExport.keys()].find((exportUnit) => {
    return (
      reachedByExport.get(exportUnit).has(helper) &&
      !reachedFromHelper.has(exportUnit)
    );
  });
}

function _describeUnit(unit) {
  return unit.id ? `\`${unit.id.name}\`` : "the default export";
}

/** Reports each helper declared below the first export that uses it. */
function _reportHelpersBelowUsers({ context, units }) {
  const usesByUnit = _getUsesByUnit({ sourceCode: context.sourceCode, units });
  const reachedByExport = new Map(
    units
      .filter((unit) => {
        return unit.isExport;
      })
      .map((exportUnit) => {
        return [exportUnit, _getReachable({ start: exportUnit, usesByUnit })];
      }),
  );
  units
    .filter((unit) => {
      return unit.isHelper;
    })
    .forEach((helper) => {
      const user = _findFirstUser({ helper, reachedByExport, usesByUnit });
      if (user && helper.node.range[0] > user.node.range[0]) {
        context.report({
          node: helper.id,
          messageId: "helperBelowExport",
          data: { helper: _describeUnit(helper), user: _describeUnit(user) },
        });
      }
    });
}

/**
 * Reports a helper declared below the first export that uses it, directly or
 * through other helpers, when the file has a single entry point: an export
 * named after the file, or a single value export. A file with several
 * exports and none named after it is left alone, so each helper may sit
 * beside the export it serves, and so is a helper that is mutually
 * recursive with the export.
 */
export const helperDeclarationOrder = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath:
        "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/helper-declaration-order.md",
    }),
    type: "suggestion",
    schema: [],
    messages: {
      helperBelowExport: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Declare a helper above the first export that uses it",
        fact: "{{helper}} is declared below {{user}}, which uses it",
        objective: "Move {{helper}} above {{user}}",
        rulePagePath: "packages/lint/docs/rules/helper-declaration-order.md",
      }),
    },
  },
  /** Registers a program visitor that checks where each helper is declared. */
  createOnce: (context) => {
    return {
      Program: (program) => {
        const { units, exportNames, hasStarExport } = _readModule(program);
        const hasEntryPoint =
          exportNames.has(_getFileStem(context.filename)) ||
          (exportNames.size === 1 && !hasStarExport);
        if (!hasEntryPoint) {
          return;
        }
        _reportHelpersBelowUsers({ context, units });
      },
    };
  },
};
