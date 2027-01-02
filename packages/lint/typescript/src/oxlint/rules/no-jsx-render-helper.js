import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import { getDirectCallBindingFromDeclaration } from "./functionSafety.js";

const ruleId = "avlint-ts-033";
const rulePagePath = "packages/lint/docs/rules/no-jsx-render-helper.md";

function _jsx(node) {
  return node && ["JSXElement", "JSXFragment"].includes(node.type);
}

function _simplePattern(node) {
  if (node.type === "Identifier") {return true;}
  if (node.type === "ObjectPattern") {
    return node.properties.every((property) => {
      return property.type === "Property" && !property.computed &&
        _simplePattern(property.value);
    });
  }
  if (node.type === "ArrayPattern") {
    return node.elements.every((element) => {
      return element && _simplePattern(element);
    });
  }
  return false;
}

function _returnValue(fn) {
  if (fn.body.type !== "BlockStatement") {return fn.body;}
  const statements = fn.body.body;
  const last = statements.at(-1);
  if (!last || last.type !== "ReturnStatement") {return undefined;}
  const parameters = new Set(fn.params.filter((param) => {return param.type === "Identifier"}).map((param) => {return param.name}));
  const valid = statements.slice(0, -1).every((statement) => {
    return statement.type === "VariableDeclaration" &&
      statement.kind === "const" && statement.declarations.every((decl) => {
        return _simplePattern(decl.id) && decl.init?.type === "Identifier" &&
          parameters.has(decl.init.name);
      });
  });
  return valid ? last.argument : undefined;
}

function _owner(reference) {
  let node = reference.identifier.parent;
  const call = node;
  while (node && !["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"].includes(node.type)) {node = node.parent;}
  if (!node) {return false;}
  let declaration = node;
  if (node.parent?.type === "VariableDeclarator") {declaration = node.parent.parent;}
  if (declaration.parent?.type === "ExportNamedDeclaration" || declaration.parent?.type === "ExportDefaultDeclaration") {declaration = declaration.parent;}
  if (declaration.parent?.type !== "Program") {return false;}
  const name = node.id?.name ?? (node.parent?.type === "VariableDeclarator" ? node.parent.id.name : undefined);
  if (!name || !/^[A-Z]/.test(name)) {return false;}
  const returned = node.body.type === "BlockStatement" ? node.body.body.filter((statement) => {return statement.type === "ReturnStatement"}).map((statement) => {return statement.argument}) : [node.body];
  return returned.some((value) => {
    return value && (
      (_jsx(value) && call.range[0] >= value.range[0] &&
        call.range[1] <= value.range[1]) || value === call
    );
  });
}

function _reportHelper({ context, declaration }) {
  let fn;
  let id;
  if (declaration.type === "FunctionDeclaration") {
    fn = declaration;
    id = fn.id;
  } else if (
    declaration.type === "VariableDeclaration" &&
    declaration.kind === "const" && declaration.declarations.length === 1
  ) {
    const item = declaration.declarations[0];
    if (
      item.id.type !== "Identifier" ||
      !["ArrowFunctionExpression", "FunctionExpression"].includes(item.init?.type)
    ) {
      return;
    }
    fn = item.init;
    id = item.id;
  } else {
    return;
  }
  if (
    !id || /^[A-Z]/.test(id.name) || /^use[A-Z0-9]/.test(id.name) ||
    fn.async || fn.generator || !_jsx(_returnValue(fn))
  ) {
    return;
  }
  const binding = getDirectCallBindingFromDeclaration(
    context.sourceCode, declaration, fn,
  );
  if (!binding || !binding.references.every(_owner)) {
    return;
  }
  context.report({ node: id, messageId: "helper" });
}

/** Reports private top-level JSX helpers called directly from components. */
export const noJsxRenderHelper = {
  meta: {
    ...getRuleMetadataFromIdentity({ ruleId, documentationPath: `https://github.com/AvandarLabs/avandar/blob/develop/${rulePagePath}` }),
    type: "suggestion",
    schema: [],
    messages: { helper: buildDiagnosticMessage({ ruleId, requirement: "Extract JSX-only helpers as components", fact: "This private helper only returns JSX and is called directly", objective: "Move it into a component file and render it as JSX", rulePagePath }) },
  },
  /** Creates the visitor for private JSX helper diagnostics. */
  createOnce: (context) => {
    return {
      "Program:exit"(program) {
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
