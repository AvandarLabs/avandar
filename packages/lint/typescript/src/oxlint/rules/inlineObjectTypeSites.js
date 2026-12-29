const FUNCTION_TYPES = new Set([
  "FunctionDeclaration",
  "TSDeclareFunction",
  "ArrowFunctionExpression",
  "FunctionExpression",
  "TSEmptyBodyFunctionExpression",
]);
const DECLARED_FUNCTION_TYPES = new Set([
  "FunctionDeclaration",
  "TSDeclareFunction",
]);
const EXPORT_TYPES = new Set([
  "ExportNamedDeclaration",
  "ExportDefaultDeclaration",
]);
const MODULE_MARKERS = new Set([
  "ImportDeclaration",
  "ExportNamedDeclaration",
  "ExportDefaultDeclaration",
  "ExportAllDeclaration",
  "TSExportAssignment",
  "TSImportEqualsDeclaration",
]);
const METHOD_TYPES = new Set([
  "MethodDefinition",
  "TSAbstractMethodDefinition",
]);
const FIELD_TYPES = new Set(["PropertyDefinition", "AccessorProperty"]);
const KEY_NAME_TYPES = new Set(["Identifier", "PrivateIdentifier"]);
const STATEMENT_LIST_TYPES = new Set([
  "Program",
  "BlockStatement",
  "StaticBlock",
  "TSModuleBlock",
]);
const PARAMETER_TYPES = new Set([
  "Identifier",
  "ObjectPattern",
  "ArrayPattern",
]);
const NULLISH_TYPES = new Set(["TSNullKeyword", "TSUndefinedKeyword"]);
// Wrapping the object in these keeps it the options object or the result.
const PARAMETER_WRAPPERS = new Set(["Readonly", "Partial", "Required"]);
const RESULT_WRAPPERS = new Set([...PARAMETER_WRAPPERS, "Promise"]);

/**
 * Climbs from a literal through single-argument generic wrappers and unions
 * with `null` or `undefined` to the type a signature annotates.
 */
function _climbToAnnotatedType({ node, wrapperNames }) {
  const parent = node.parent;
  if (
    parent.type === "TSUnionType" &&
    parent.types.every((member) => {
      return member === node || NULLISH_TYPES.has(member.type);
    })
  ) {
    return _climbToAnnotatedType({ node: parent, wrapperNames });
  }
  const reference =
    parent.type === "TSTypeParameterInstantiation" && parent.params.length === 1
      ? parent.parent
      : undefined;
  if (
    reference?.type === "TSTypeReference" &&
    reference.typeName.type === "Identifier"
  ) {
    return _climbToAnnotatedType({
      node: reference,
      wrapperNames: [...wrapperNames, reference.typeName.name],
    });
  }
  return { annotatedType: node, wrapperNames };
}

function _getSignaturePosition({ annotation, wrapperNames }) {
  const owner = annotation.parent;
  if (FUNCTION_TYPES.has(owner.type) && owner.returnType === annotation) {
    return wrapperNames.every((name) => {
      return RESULT_WRAPPERS.has(name);
    })
      ? { functionNode: owner, isResult: true }
      : undefined;
  }
  const assigned =
    owner.parent?.type === "AssignmentPattern" && owner.parent.left === owner
      ? owner.parent
      : owner;
  const parameter =
    assigned.parent?.type === "TSParameterProperty"
      ? assigned.parent
      : assigned;
  const functionNode = parameter.parent;
  return PARAMETER_TYPES.has(owner.type) &&
    owner.name !== "this" &&
    FUNCTION_TYPES.has(functionNode?.type) &&
    functionNode.params.includes(parameter) &&
    wrapperNames.every((name) => {
      return PARAMETER_WRAPPERS.has(name);
    })
    ? {
        functionNode,
        isResult: false,
        isFirstParameter: functionNode.params[0] === parameter,
      }
    : undefined;
}

function _getMemberName(member) {
  const key = member.key;
  if (member.computed) {
    return undefined;
  }
  if (KEY_NAME_TYPES.has(key.type)) {
    return key.name;
  }
  return key.type === "Literal" && typeof key.value === "string"
    ? key.value
    : undefined;
}

function _getClassName(classNode) {
  const declarator = classNode.parent;
  if (classNode.id) {
    return classNode.id.name;
  }
  return declarator.type === "VariableDeclarator" &&
    declarator.init === classNode &&
    declarator.id.type === "Identifier"
    ? declarator.id.name
    : undefined;
}

/**
 * Finds a method's name and the class or object literal holding it. A
 * constructor's options take the class's name, from its declaration or the
 * variable it is assigned to. An accessor has no name the convention can
 * build on.
 */
function _getMemberBinding(functionNode) {
  const member = functionNode.parent;
  if (METHOD_TYPES.has(member.type) && member.kind === "constructor") {
    const name = _getClassName(member.parent.parent);
    return name && { name, declaration: member.parent.parent, isClass: true };
  }
  const isMember =
    member.value === functionNode &&
    ((METHOD_TYPES.has(member.type) && member.kind === "method") ||
      FIELD_TYPES.has(member.type) ||
      (member.type === "Property" && member.kind === "init"));
  const name = isMember ? _getMemberName(member) : undefined;
  const owner =
    member.type === "Property" ? member.parent : member.parent.parent;
  return name && { name, declaration: owner, isMember: true };
}

/** Finds the name callers use for a function and the node declaring it. */
function _getFunctionBinding(functionNode) {
  if (DECLARED_FUNCTION_TYPES.has(functionNode.type)) {
    return functionNode.id
      ? { name: functionNode.id.name, declaration: functionNode }
      : undefined;
  }
  const declarator = functionNode.parent;
  return declarator.type === "VariableDeclarator" &&
    declarator.init === functionNode &&
    declarator.id.type === "Identifier"
    ? { name: declarator.id.name, declaration: declarator.parent }
    : _getMemberBinding(functionNode);
}

/**
 * Builds the alias name the convention gives the literal: `Props` for a
 * component's props, `<Class>Options` for a constructor's options, otherwise
 * `<Function>Options` or `<Function>Result`, where a method's name stands
 * for the function's. A leading `_` only marks a private helper, so the
 * name drops it.
 */
function _buildAliasName({ context, name, position, isMember, isClass }) {
  const stem = name.replace(/^_+/, "");
  if (!/^[A-Za-z][A-Za-z0-9]*$/.test(stem)) {
    return undefined;
  }
  if (isClass) {
    return `${stem[0].toUpperCase()}${stem.slice(1)}Options`;
  }
  // A PascalCase function in TSX is a component. Elsewhere, and for a
  // member, its role, and so its alias name, cannot be told from syntax.
  if (/^[A-Z]/.test(stem)) {
    return !isMember &&
      /\.tsx$/.test(context.filename) &&
      position.isFirstParameter
      ? "Props"
      : undefined;
  }
  const suffix = position.isResult ? "Result" : "Options";
  return `${stem[0].toUpperCase()}${stem.slice(1)}${suffix}`;
}

function _getStatementList(statement) {
  const parent = statement.parent;
  const list =
    parent?.type === "SwitchCase"
      ? parent.consequent
      : STATEMENT_LIST_TYPES.has(parent?.type)
        ? parent.body
        : undefined;
  return list?.includes(statement) ? list : undefined;
}

/**
 * Returns the nearest statement, starting at `node`, that sits directly in a
 * statement list. A declaration in a `for` initializer gets its alias above
 * the loop, and an object in a class field above the class, where scope
 * analysis still checks every name the literal uses.
 */
function _getListedStatement(node) {
  if (!node.parent) {
    return undefined;
  }
  return _getStatementList(node) ? node : _getListedStatement(node.parent);
}

function _getDeclaredFunctionName(statement) {
  const declaration = EXPORT_TYPES.has(statement.type)
    ? statement.declaration
    : statement;
  return DECLARED_FUNCTION_TYPES.has(declaration?.type)
    ? declaration.id?.name
    : undefined;
}

/**
 * Returns the statement an alias goes above: the first signature of an
 * overload group, since nothing may separate overloads, or the statement.
 */
function _getAnchorStatement({ list, statement }) {
  const name = _getDeclaredFunctionName(statement);
  if (!name) {
    return statement;
  }
  const indexes = list.flatMap((candidate, index) => {
    return _getDeclaredFunctionName(candidate) === name ? [index] : [];
  });
  return indexes.at(-1) - indexes[0] === indexes.length - 1
    ? list[indexes[0]]
    : undefined;
}

/**
 * A top-level declaration in a script is global, so a new alias there could
 * collide with a declaration in another file that this lint cannot see.
 * The `moduleDetection: "force"` option says every file is a module, as
 * TypeScript's option of the same name does.
 */
function _isPrivateToFile({ context, statement }) {
  const parent = statement.parent;
  return (
    parent.type !== "Program" ||
    context.options[0]?.moduleDetection === "force" ||
    /\.[cm]ts$/.test(context.filename) ||
    parent.body.some((sibling) => {
      return MODULE_MARKERS.has(sibling.type);
    })
  );
}

/**
 * Finds where `--fix` can name a reported literal: the whole parameter or
 * return annotation of a named function or of a class or object literal
 * method, perhaps wrapped in `Readonly`,
 * `Partial`, `Required`, a result's `Promise`, or a union with `null` or
 * `undefined`. Returns the alias name, the enclosing statement for scope
 * analysis, and the insertion statement (the first signature for overloads).
 * Returns undefined when the convention gives no name for the position.
 */
export function getInlineObjectTypeSite({ context, node }) {
  const { annotatedType, wrapperNames } = _climbToAnnotatedType({
    node,
    wrapperNames: [],
  });
  const annotation = annotatedType.parent;
  const position =
    annotation.type === "TSTypeAnnotation" &&
    annotation.typeAnnotation === annotatedType
      ? _getSignaturePosition({ annotation, wrapperNames })
      : undefined;
  const binding = position && _getFunctionBinding(position.functionNode);
  const alias = binding && _buildAliasName({ context, ...binding, position });
  if (!alias) {
    return undefined;
  }
  const statement = _getListedStatement(binding.declaration);
  const list = statement && _getStatementList(statement);
  const anchorStatement =
    list && _isPrivateToFile({ context, statement })
      ? _getAnchorStatement({ list, statement })
      : undefined;
  return anchorStatement && { alias, statement, anchorStatement };
}
