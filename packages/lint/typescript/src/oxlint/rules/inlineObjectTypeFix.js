import {
  getAttachedDocumentation,
  startsOnOwnLine,
} from "./attachedDocumentation.js";
import {
  countObjectTypeProperties,
  getWrappedTypeFromTypeNode,
  MINIMUM_NAMED_PROPERTIES,
} from "./objectTypeShapes.js";

const PRIMITIVE_TYPES = new Set([
  "TSBigIntKeyword",
  "TSBooleanKeyword",
  "TSNeverKeyword",
  "TSNullKeyword",
  "TSNumberKeyword",
  "TSStringKeyword",
  "TSSymbolKeyword",
  "TSUndefinedKeyword",
  "TSUnknownKeyword",
]);
const MODULE_MARKERS = new Set([
  "ImportDeclaration",
  "ExportNamedDeclaration",
  "ExportDefaultDeclaration",
  "ExportAllDeclaration",
]);
const PARAMETER_TYPES = new Set(["Identifier", "ObjectPattern"]);

function _isClosedType(node) {
  // These types contain no name lookups and introduce no infer bindings.
  if (PRIMITIVE_TYPES.has(node?.type)) {
    return true;
  }
  switch (node?.type) {
    case "TSLiteralType":
      return (
        node.literal.type === "Literal" &&
        ["string", "number", "boolean", "bigint"].includes(
          typeof node.literal.value,
        )
      );
    case "TSArrayType":
      return _isClosedType(node.elementType);
    case "TSUnionType":
      return node.types.every(_isClosedType);
    default:
      return false;
  }
}

function _isClosedObject(node) {
  return node.members.every((member) => {
    return (
      member.type === "TSPropertySignature" &&
      !member.computed &&
      ["Identifier", "Literal"].includes(member.key.type) &&
      _isClosedType(member.typeAnnotation?.typeAnnotation)
    );
  });
}

function _unwrapReadonly(node) {
  return node?.type === "TSTypeReference" && node.typeName.name === "Readonly"
    ? getWrappedTypeFromTypeNode(node)
    : node;
}

function _getFunctionSite(node) {
  const annotation =
    node.parent.type === "TSTypeParameterInstantiation"
      ? node.parent.parent.parent
      : node.parent;
  if (
    annotation.type !== "TSTypeAnnotation" ||
    _unwrapReadonly(annotation.typeAnnotation) !== node
  ) {
    return undefined;
  }
  const owner = annotation.parent;
  if (owner.type === "FunctionDeclaration" && owner.returnType === annotation) {
    return { functionNode: owner, suffix: "Result" };
  }
  if (
    PARAMETER_TYPES.has(owner.type) &&
    owner.parent.type === "FunctionDeclaration" &&
    owner.parent.params.includes(owner)
  ) {
    return { functionNode: owner.parent, suffix: "Options" };
  }
  return undefined;
}

function _getDeclaration(statement) {
  return ["ExportNamedDeclaration", "ExportDefaultDeclaration"].includes(
    statement.type,
  )
    ? statement.declaration
    : statement;
}

function _isUniqueModuleFunction({ statement, name }) {
  const program = statement.parent;
  return (
    program.type === "Program" &&
    program.body.some((part) => {
      return MODULE_MARKERS.has(part.type);
    }) &&
    program.body.filter((part) => {
      const declaration = _getDeclaration(part);
      return (
        ["FunctionDeclaration", "TSDeclareFunction"].includes(
          declaration?.type,
        ) && declaration.id?.name === name
      );
    }).length === 1
  );
}

function _hasSingleExtractionSite(functionNode) {
  const annotations = [
    functionNode.returnType,
    ...functionNode.params.map((parameter) => {
      return parameter.typeAnnotation;
    }),
  ];
  return (
    annotations.filter((annotation) => {
      const literal = _unwrapReadonly(annotation?.typeAnnotation);
      return (
        literal?.type === "TSTypeLiteral" &&
        countObjectTypeProperties(literal) >= MINIMUM_NAMED_PROPERTIES
      );
    }).length === 1
  );
}

function _hasAliasCollision({ sourceCode, name }) {
  return sourceCode.scopeManager.scopes.some((scope) => {
    return (
      scope.set.has(name) ||
      scope.through.some((reference) => {
        return reference.identifier.name === name;
      })
    );
  });
}

function _getInsertionAnchor({ sourceCode, statement, functionNode }) {
  const leadingComments = sourceCode.getCommentsBefore(statement);
  const [leadingComment] = leadingComments;
  // An ordinary JSDoc moves down with its function. Skip directive and
  // comment clusters whose attachment might change when an alias is inserted.
  if (
    leadingComment &&
    (leadingComments.length !== 1 ||
      /@/.test(leadingComment.value) ||
      getAttachedDocumentation(sourceCode, statement) !== leadingComment)
  ) {
    return undefined;
  }

  const anchor = leadingComment ?? statement;
  return anchor.loc.start.column === 0 &&
    startsOnOwnLine(sourceCode, anchor) &&
    !sourceCode.getAllComments().some((comment) => {
      return (
        comment.range[0] >= statement.range[0] &&
        comment.range[0] < functionNode.body.range[0]
      );
    })
    ? anchor
    : undefined;
}

/**
 * Builds the safe extraction for a reported inline object type, when one is
 * available. The rule can still guide manual repair when this returns nothing.
 */
export function getInlineObjectTypeFix(context, node) {
  // Leave JSX files and component-style names to the props convention.
  if (!/\.[cm]?ts$/.test(context.filename)) {
    return undefined;
  }
  const site = _getFunctionSite(node);
  const functionNode = site?.functionNode;
  const name = functionNode?.id?.name;
  if (
    !name ||
    !/^[a-z][a-zA-Z0-9]*$/.test(name) ||
    functionNode.typeParameters
  ) {
    return undefined;
  }
  const statement =
    _getDeclaration(functionNode.parent) === functionNode
      ? functionNode.parent
      : functionNode;
  const sourceCode = context.sourceCode;
  // With unique function names, uppercasing the first letter and appending
  // the site suffix also gives each generated name a unique spelling.
  const alias = `${name[0].toUpperCase()}${name.slice(1)}${site.suffix}`;
  if (
    !functionNode.body ||
    !_isUniqueModuleFunction({ statement, name }) ||
    !_hasSingleExtractionSite(functionNode) ||
    !_isClosedObject(node) ||
    _hasAliasCollision({ sourceCode, name: alias })
  ) {
    return undefined;
  }
  const anchor = _getInsertionAnchor({ sourceCode, statement, functionNode });
  if (!anchor) {
    return undefined;
  }
  const newline = sourceCode.text.match(/\r\n|[\n\r\u2028\u2029]/)?.[0] ?? "\n";
  const declaration = `type ${alias} = ${sourceCode.getText(node)};`;
  return (fixer) => {
    return [
      fixer.insertTextBefore(anchor, `${declaration}${newline}${newline}`),
      fixer.replaceText(node, alias),
    ];
  };
}
