import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import { getDirectCallBindingFromDeclaration } from "./functionSafety.js";

const RULE_ID = "avlint-ts-033";
const RULE_PAGE_PATH = "packages/lint/docs/rules/no-jsx-render-helper.md";

function _isJsxNode(node) {
  return node && ["JSXElement", "JSXFragment"].includes(node.type);
}

function _isSimplePattern(node) {
  if (node.type === "Identifier") {
    return true;
  }
  if (node.type === "ObjectPattern") {
    return node.properties.every((property) => {
      return (
        property.type === "Property" &&
        !property.computed &&
        _isSimplePattern(property.value)
      );
    });
  }
  if (node.type === "ArrayPattern") {
    return node.elements.every((element) => {
      return element && _isSimplePattern(element);
    });
  }
  return false;
}

function _returnValue(fn) {
  if (fn.body.type !== "BlockStatement") {
    return fn.body;
  }
  const statements = fn.body.body;
  const last = statements.at(-1);
  if (!last || last.type !== "ReturnStatement") {
    return undefined;
  }
  const parameters = new Set(
    fn.params
      .filter((param) => {
        return param.type === "Identifier";
      })
      .map((param) => {
        return param.name;
      }),
  );
  const valid = statements.slice(0, -1).every((statement) => {
    return (
      statement.type === "VariableDeclaration" &&
      statement.kind === "const" &&
      statement.declarations.every((declarator) => {
        return (
          _isSimplePattern(declarator.id) &&
          declarator.init?.type === "Identifier" &&
          parameters.has(declarator.init.name)
        );
      })
    );
  });
  return valid ? last.argument : undefined;
}

function _getTopLevelComponentNode(node) {
  const statement =
    node.parent?.type === "VariableDeclarator" ? node.parent.parent : node;
  const declaration =
    statement.parent?.type === "ExportNamedDeclaration" ||
    statement.parent?.type === "ExportDefaultDeclaration"
      ? statement.parent
      : statement;
  if (declaration.parent?.type !== "Program") {
    return undefined;
  }
  const name =
    node.id?.name ??
    (node.parent?.type === "VariableDeclarator"
      ? node.parent.id.name
      : undefined);
  return name && /^[A-Z]/.test(name) ? node : undefined;
}

function _isOwnedByComponent(reference) {
  let node = reference.identifier.parent;
  const call = node;
  while (
    node &&
    ![
      "FunctionDeclaration",
      "FunctionExpression",
      "ArrowFunctionExpression",
    ].includes(node.type)
  ) {
    node = node.parent;
  }
  const owner = node ? _getTopLevelComponentNode(node) : undefined;
  if (!owner) {
    return false;
  }
  const returned =
    owner.body.type === "BlockStatement"
      ? owner.body.body
          .filter((entry) => {
            return entry.type === "ReturnStatement";
          })
          .map((entry) => {
            return entry.argument;
          })
      : [owner.body];
  return returned.some((value) => {
    return (
      value &&
      ((_isJsxNode(value) &&
        call.range[0] >= value.range[0] &&
        call.range[1] <= value.range[1]) ||
        value === call)
    );
  });
}

function _getHelperTarget(declaration) {
  if (declaration.type === "FunctionDeclaration") {
    return { fn: declaration, id: declaration.id };
  }
  if (
    declaration.type === "VariableDeclaration" &&
    declaration.kind === "const" &&
    declaration.declarations.length === 1
  ) {
    const item = declaration.declarations[0];
    if (
      item.id.type === "Identifier" &&
      ["ArrowFunctionExpression", "FunctionExpression"].includes(
        item.init?.type,
      )
    ) {
      return { fn: item.init, id: item.id };
    }
  }
  return undefined;
}

function _reportHelper({ context, declaration }) {
  const target = _getHelperTarget(declaration);
  if (!target) {
    return;
  }
  const { fn, id } = target;
  if (
    !id ||
    /^[A-Z]/.test(id.name) ||
    /^use[A-Z0-9]/.test(id.name) ||
    fn.async ||
    fn.generator ||
    !_isJsxNode(_returnValue(fn))
  ) {
    return;
  }
  const binding = getDirectCallBindingFromDeclaration(
    context.sourceCode,
    declaration,
    fn,
  );
  if (!binding || !binding.references.every(_isOwnedByComponent)) {
    return;
  }
  context.report({ node: id, messageId: "helper" });
}

/** Reports private top-level JSX helpers called directly from components. */
export const noJsxRenderHelper = {
  meta: {
    ...getRuleMetadataFromIdentity({
      ruleId: RULE_ID,
      documentationPath: `https://github.com/AvandarLabs/avandar/blob/develop/${RULE_PAGE_PATH}`,
    }),
    type: "suggestion",
    schema: [],
    messages: {
      helper: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Extract JSX-only helpers as components",
        fact: "This private helper only returns JSX and is called directly",
        objective: "Move it into a component file and render it as JSX",
        rulePagePath: RULE_PAGE_PATH,
      }),
    },
  },
  /** Creates the visitor for private JSX helper diagnostics. */
  createOnce: (context) => {
    return {
      "Program:exit": (program) => {
        if (!/\.[jt]sx$/.test(context.filename)) {
          return;
        }
        program.body.forEach((declaration) => {
          _reportHelper({ context, declaration });
        });
      },
    };
  },
};
