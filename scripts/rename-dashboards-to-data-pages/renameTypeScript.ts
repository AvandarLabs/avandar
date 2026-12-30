import ts from "typescript";
import {
  renameComment,
  renameNamesInSentence,
  renameTables,
  renamePath,
  renameValue,
  renameWords,
} from "./renameWords.ts";

type Edit = { start: number; end: number; text: string };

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

/** Written by the database's own tool, so every name in it is a value. */
const DATABASE_TYPES_PATH = "shared/types/database.types.ts";

function _isLinguiNode(node: ts.Node): boolean {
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

function _isImportPath(node: ts.StringLiteralLike): boolean {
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
function _isValueKey(node: ts.Identifier, fileName: string): boolean {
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
function _isToolParameter(node: ts.Node): boolean {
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
function _isModelName(node: ts.StringLiteralLike): boolean {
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
function _isShownWord(node: ts.StringLiteralLike): boolean {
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

/** An escape such as `\n` or `\b` is not part of the name after it. */
function _renameBetweenEscapes(
  text: string,
  rename: (part: string) => string,
): string {
  return text
    .split(/(\\[A-Za-z])/u)
    .map((part) => {
      return /^\\[A-Za-z]$/u.test(part) ? part : rename(part);
    })
    .join("");
}

/** A call of the tool written as JSON, and the key of its argument in it. */
const TOOL_CALL_REGEX = /add_dashboard_block|\\*"summary\\*"\s*:/u;
const TOOL_KEY_REGEX = /(\\*"dashboard\\*"\s*:)/u;

/**
 * Renames a string. `whole` is all of it, when `text` is one part of a template.
 */
function _renameString(text: string, whole: string = text): string {
  if (TOOL_CALL_REGEX.test(whole) && TOOL_KEY_REGEX.test(text)) {
    return text
      .split(TOOL_KEY_REGEX)
      .map((part, index) => {
        return index % 2 === 1 ? part : _renameString(part);
      })
      .join("");
  }
  const withTables = renameTables(text);
  if (/\s|\\n/u.test(text.trim())) {
    return _renameBetweenEscapes(withTables, renameNamesInSentence);
  }
  return /^(?:Dashboards?|DASHBOARDS)$/u.test(text)
    ? text
    : renameValue(withTables);
}

/** A pattern often looks for the word people type, so that word stays. */
function _renamePattern(text: string): string {
  const end = text.lastIndexOf("/");
  return (
    _renameBetweenEscapes(text.slice(0, end), (part) => {
      return part.split("$").map(renameNamesInSentence).join("$");
    }) + text.slice(end)
  );
}

/** Renames the code, stored values and comments of one TypeScript file. */
export function renameTypeScript(fileName: string, source: string): string {
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const edits: Edit[] = [];
  const comments = new Map<number, number>();
  const screenTexts: ts.JsxText[] = [];

  function _edit(start: number, end: number, rename: (text: string) => string) {
    const before = source.slice(start, end);
    const text = rename(before);
    if (text !== before) {
      edits.push({ start, end, text });
    }
  }

  /**
   * Walks every token, braces and bars included, because a comment may stand
   * before any of them.
   */
  function _collectComments(node: ts.Node): void {
    // Text on the screen holds no comments, whatever it looks like.
    if (ts.isJsxText(node)) {
      screenTexts.push(node);
      return;
    }
    [
      ...(ts.getLeadingCommentRanges(source, node.getFullStart()) ?? []),
      ...(ts.getTrailingCommentRanges(source, node.getEnd()) ?? []),
    ].forEach(({ pos, end }) => {
      comments.set(pos, end);
    });
    node.getChildren(file).forEach((child) => {
      // What looks like a comment inside a doc comment is a part of it.
      if (!ts.isJSDoc(child)) {
        _collectComments(child);
      }
    });
  }

  function _visit(node: ts.Node, isTranslated: boolean): void {
    if (_isToolParameter(node)) {
      return;
    }
    if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) {
      const context =
        fileName === DATABASE_TYPES_PATH ||
        (ts.isIdentifier(node) && _isValueKey(node, fileName))
          ? "value"
          : "code";
      _edit(node.getStart(file), node.getEnd(), (text) => {
        return renameWords(text, context);
      });
    } else if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node)
    ) {
      if (!isTranslated && !_isShownWord(node)) {
        const isPath = _isImportPath(node);
        _edit(node.getStart(file) + 1, node.getEnd() - 1, (text) => {
          return isPath
            ? renamePath(text)
            : text === "Dashboard" && _isModelName(node)
              ? "DataPage"
              : _renameString(text);
        });
      }
    } else if (
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      if (!isTranslated) {
        const template = ts.isTemplateHead(node)
          ? node.parent
          : node.parent.parent;
        _edit(node.getStart(file), node.getEnd(), (text) => {
          return _renameString(text, template.getText(file));
        });
      }
    } else if (node.kind === ts.SyntaxKind.RegularExpressionLiteral) {
      _edit(node.getStart(file), node.getEnd(), _renamePattern);
    }
    const isChildTranslated = isTranslated || _isLinguiNode(node);
    ts.forEachChild(node, (child) => {
      _visit(child, isChildTranslated);
    });
  }

  _visit(file, false);
  _collectComments(file);
  comments.forEach((end, start) => {
    const isOnScreen = screenTexts.some((node) => {
      return start >= node.pos && start < node.end;
    });
    if (!isOnScreen) {
      _edit(start, end, renameComment);
    }
  });
  return edits
    .toSorted((a, b) => {
      return b.start - a.start;
    })
    .reduce((text, edit) => {
      return text.slice(0, edit.start) + edit.text + text.slice(edit.end);
    }, source);
}
