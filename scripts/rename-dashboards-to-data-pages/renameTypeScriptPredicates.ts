import ts from "typescript";

/** Texts written with these are translated, so their words stay. */
const LINGUI_TAGS = new Set(["t", "msg", "defineMessage"]);
const LINGUI_CALLS = new Set(["plural", "select", "selectOrdinal", "t", "msg"]);
const LINGUI_ELEMENTS = new Set(["Trans", "Plural", "Select", "SelectOrdinal"]);

/** Names that stand beside `dashboard` when a key is a stored value. */
const VALUE_SIBLINGS = new Set([
  "dataset",
  "data_sources",
  "data-sources",
  "data_explorer",
  "data-explorer",
  "gis",
  "case_types",
  "case_records",
  "dashboard_tile",
]);

/**
 * Files where `dashboard` or `dashboards` behind a dot, or as a key, is a
 * stored value although nothing beside it shows that.
 */
const VALUE_NAME_PATHS = new Set([
  "shared/models/Permissions/PermissionsModule/__tests__/PermissionsModule.test.ts",
  "src/components/ChatPanel/ChatThread/Composer/Composer.tsx",
  "src/components/ChatPanel/useAvandarChatRuntime/agentMentions/createAgentGadgetContextLoader.test.ts",
  "src/components/RichText/MentionMenu/MentionMenuList/MentionMenuGroupTitle.tsx",
  "src/hooks/permissions/useUserAppRoles/useUserAppRoles.test.tsx",
]);

/** Whether a node is a Lingui translation call or JSX element. */
export function isLinguiNode(node: ts.Node): boolean {
  if (ts.isTaggedTemplateExpression(node)) {
    return ts.isIdentifier(node.tag) && LINGUI_TAGS.has(node.tag.text);
  }
  if (ts.isCallExpression(node)) {
    return (
      ts.isIdentifier(node.expression) && LINGUI_CALLS.has(node.expression.text)
    );
  }
  return (
    (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) &&
    LINGUI_ELEMENTS.has(
      (ts.isJsxElement(node)
        ? node.openingElement.tagName
        : node.tagName
      ).getText(),
    )
  );
}

/** Whether a string literal is an import or module path. */
export function isImportPath(node: ts.StringLiteralLike): boolean {
  const { parent } = node;
  return (
    ts.isImportDeclaration(parent) ||
    ts.isExportDeclaration(parent) ||
    ts.isExternalModuleReference(parent) ||
    (ts.isLiteralTypeNode(parent) && ts.isImportTypeNode(parent.parent)) ||
    /^(?:\.{1,2}|@|@sbfn|@utils|\$|~)\//u.test(node.text)
  );
}

function _getMemberNames(node: ts.Node): string[] {
  const members = ts.isObjectLiteralExpression(node)
    ? node.properties
    : ts.isTypeLiteralNode(node) || ts.isInterfaceDeclaration(node)
      ? node.members
      : undefined;
  return (members ?? []).flatMap((member) => {
    return member.name === undefined
      ? []
      : [member.name.getText().replaceAll('"', "")];
  });
}

/** Whether a key such as `dashboard:` is a stored value and not a variable. */
export function isValueKey(
  options: Readonly<{ node: ts.Identifier; fileName: string }>,
): boolean {
  const { fileName, node } = options;
  const { parent } = node;
  const isKey =
    (ts.isPropertyAssignment(parent) ||
      ts.isPropertySignature(parent) ||
      ts.isMethodDeclaration(parent)) &&
    parent.name === node;
  if (VALUE_NAME_PATHS.has(fileName)) {
    return (
      isKey || (ts.isPropertyAccessExpression(parent) && parent.name === node)
    );
  }
  const siblings = isKey ? _getMemberNames(parent.parent) : [];
  // What the chat knows about the screen has a field per kind of thing.
  return (
    !siblings.includes("app") &&
    siblings.some((name) => {
      return VALUE_SIBLINGS.has(name);
    })
  );
}

/** Whether an object holds the arguments of a call of `add_dashboard_block`. */
function _isToolArguments(object: ts.Node): boolean {
  const property = object.parent;
  return (
    ts.isPropertyAssignment(property) &&
    ["args", "arguments"].includes(property.name.getText()) &&
    property.parent.properties.some((sibling) => {
      return (
        ts.isPropertyAssignment(sibling) &&
        ts.isStringLiteralLike(sibling.initializer) &&
        sibling.initializer.text === "add_dashboard_block"
      );
    })
  );
}

/**
 * Whether `dashboard` is the parameter of the assistant's tool
 * `add_dashboard_block`. The assistant's instructions name it, so it stays
 * together with the tool's name. Only that tool has it beside `summary`.
 */
export function isToolParameter(node: ts.Node): boolean {
  const { parent } = node;
  if (!ts.isIdentifier(node) || node.text !== "dashboard") {
    return false;
  }
  return (ts.isPropertyAssignment(parent) || ts.isPropertySignature(parent)) &&
    parent.name === node
    ? _getMemberNames(parent.parent).includes("summary") ||
        _isToolArguments(parent.parent)
    : ts.isPropertyAccessExpression(parent) &&
        parent.name === node &&
        parent.expression.getText() === "params";
}

/** Whether `"Dashboard"` is the name of our model and not a label. */
export function isModelName(node: ts.StringLiteralLike): boolean {
  const { parent } = node;
  return (
    ts.isLiteralTypeNode(parent) ||
    (ts.isPropertyAssignment(parent) &&
      ["__type", "modelName"].includes(parent.name.getText())) ||
    (ts.isCallExpression(parent) &&
      parent.expression.getText().startsWith("Model."))
  );
}

/**
 * Whether a lone `"dashboard"` is a word people get: the noun of a gadget in
 * plain text, or the name of a PDF when the page has none.
 */
export function isShownWord(node: ts.StringLiteralLike): boolean {
  if (node.text !== "dashboard") {
    return false;
  }
  return (
    ts.findAncestor(node.parent, (ancestor) => {
      return (
        (ts.isVariableDeclaration(ancestor) &&
          ancestor.name.getText() === "GADGET_PLAIN_TEXT_NOUNS") ||
        (ts.isFunctionDeclaration(ancestor) &&
          /PdfFilename/u.test(ancestor.name?.text ?? ""))
      );
    }) !== undefined
  );
}
