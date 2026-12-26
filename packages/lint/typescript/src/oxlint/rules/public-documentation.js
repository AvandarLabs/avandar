import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getAttachedDocumentation } from "./attachedDocumentation.js";
import {
  getCommentDiagnosticMetadata,
  PUBLIC_DOCUMENTATION_PATH,
} from "./commentDiagnosticMetadata.js";
import { getContractDocumentation } from "./publicContractOwners.js";
import {
  forEachPublicExportGroup,
  getStaticMemberName,
} from "./publicExports.js";

const RULE_ID = "avlint-common-005";

function _hasEntryDocumentation({ sourceCode, entry }) {
  if (entry.declaration.type !== "VariableDeclarator") {
    return getAttachedDocumentation(sourceCode, entry.anchor);
  }
  return (
    (entry.ownsStatementDoc &&
      getAttachedDocumentation(sourceCode, entry.anchor)) ||
    getAttachedDocumentation(sourceCode, entry.identifier)
  );
}

function _reportUndocumentedClassMethods({ context, declaration, scope }) {
  const { sourceCode } = context;
  const { documentedKeys } = getContractDocumentation({
    sourceCode,
    scope,
    owners: declaration.implements ?? [],
  });
  const methodGroups = new Map();
  declaration.body.body.forEach((method) => {
    const name = getStaticMemberName(method);
    if (
      name === undefined ||
      !/MethodDefinition$/.test(method.type) ||
      method.kind === "constructor" ||
      /^(private|protected)$/.test(method.accessibility)
    ) {
      return;
    }
    if (!method.static && documentedKeys.has(name)) {
      return;
    }
    const groupKey = `${Boolean(method.static)}:${name}`;
    if (!methodGroups.has(groupKey)) {
      methodGroups.set(groupKey, []);
    }
    methodGroups.get(groupKey).push({ name, method });
  });
  methodGroups.forEach((entries) => {
    const hasDocumentation = entries.some(({ method }) => {
      return getAttachedDocumentation(sourceCode, method);
    });
    if (!hasDocumentation) {
      const { method, name } = entries[0];
      context.report({
        node: method.key,
        messageId: "missing",
        data: { name },
      });
    }
  });
}

function _reportUndocumentedObjectMethods({ context, object }) {
  const { sourceCode } = context;
  const methodGroups = new Map();
  object.properties.forEach((property) => {
    const name = getStaticMemberName(property);
    const isMethod =
      property.method ||
      property.kind === "get" ||
      property.kind === "set" ||
      /^(?:Arrow)?FunctionExpression$/.test(property.value?.type);
    if (name === undefined || !isMethod) {
      return;
    }
    if (!methodGroups.has(name)) {
      methodGroups.set(name, []);
    }
    methodGroups.get(name).push(property);
  });
  methodGroups.forEach((methods, name) => {
    const hasDocumentation = methods.some((method) => {
      return getAttachedDocumentation(sourceCode, method);
    });
    if (!hasDocumentation) {
      context.report({
        node: methods[0].key,
        messageId: "missing",
        data: { name },
      });
    }
  });
}

function _reportUndocumentedExportMembers({ context, declaration, scope }) {
  const value =
    declaration.type === "VariableDeclarator" ? declaration.init : declaration;
  if (/^Class(?:Declaration|Expression)$/.test(value?.type)) {
    _reportUndocumentedClassMethods({ context, declaration: value, scope });
  }
  // TypeScript literals have their own key rule, which includes methods.
  if (
    /\.(?:[cm]?js|jsx)$/.test(context.filename) &&
    declaration.id?.type !== "ObjectPattern" &&
    declaration.id?.type !== "ArrayPattern" &&
    value?.type === "ObjectExpression"
  ) {
    _reportUndocumentedObjectMethods({ context, object: value });
  }
}

/** Reports each local public declaration or public method missing JSDoc. */
export const publicDocumentation = {
  meta: {
    ...getCommentDiagnosticMetadata({
      ruleId: RULE_ID,
      rulePagePath: PUBLIC_DOCUMENTATION_PATH,
    }),
    messages: {
      missing: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Public declarations need JSDoc",
        fact: "`{{name}}` lacks attached documentation",
        objective: "Document the declaration or its owning contract",
        rulePagePath: PUBLIC_DOCUMENTATION_PATH,
      }),
    },
  },
  /** Checks locally declared exports for attached JSDoc. */
  createOnce(context) {
    return {
      Program(program) {
        forEachPublicExportGroup(program, (entries, scope) => {
          const { identifier, name, anchor } = entries[0];
          const hasDocumentation = entries.some((entry) => {
            return _hasEntryDocumentation({
              sourceCode: context.sourceCode,
              entry,
            });
          });
          if (!hasDocumentation) {
            context.report({
              node: identifier ?? anchor,
              messageId: "missing",
              data: { name },
            });
          }
          entries.forEach(({ declaration }) => {
            _reportUndocumentedExportMembers({ context, declaration, scope });
          });
        });
      },
    };
  },
};
