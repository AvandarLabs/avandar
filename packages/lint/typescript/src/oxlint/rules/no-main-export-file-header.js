import { basename } from "node:path";
import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import {
  hasBlankLineBetween,
  isToolOrLegalComment,
  startsOnOwnLine,
} from "./attachedDocumentation.js";
import {
  getCommentDiagnosticMetadata,
  PUBLIC_DOCUMENTATION_PATH,
} from "./commentDiagnosticMetadata.js";
import { forEachPublicExportGroup } from "./publicExports.js";

const RULE_ID = "avlint-ts-018";

function _isPreambleStatement(statement) {
  return (
    statement.type === "ImportDeclaration" ||
    statement.type === "TSImportEqualsDeclaration" ||
    Boolean(statement.directive)
  );
}

function _findDetachedHeaders({ program, sourceCode }) {
  const boundaryIndex = program.body.findIndex((statement) => {
    return !_isPreambleStatement(statement);
  });
  const boundary = program.body[boundaryIndex];
  if (!boundary) {
    return [];
  }
  const preamble = program.body.slice(0, boundaryIndex);
  return sourceCode.getAllComments().filter((comment) => {
    if (
      comment.range[1] > boundary.range[0] ||
      comment.type !== "Block" ||
      isToolOrLegalComment(comment) ||
      !startsOnOwnLine(sourceCode, comment)
    ) {
      return false;
    }
    const isInsidePreambleStatement = preamble.some((statement) => {
      return (
        statement.range[0] < comment.range[0] &&
        statement.range[1] > comment.range[1]
      );
    });
    const following = sourceCode.getTokenAfter(comment, {
      includeComments: true,
    });
    return (
      !isInsidePreambleStatement &&
      following &&
      hasBlankLineBetween(sourceCode, comment, following)
    );
  });
}

/** Reports a detached preamble block when a local export names the file. */
export const noMainExportFileHeader = {
  meta: {
    ...getCommentDiagnosticMetadata({
      ruleId: RULE_ID,
      rulePagePath: PUBLIC_DOCUMENTATION_PATH,
    }),
    messages: {
      header: buildDiagnosticMessage({
        ruleId: RULE_ID,
        requirement: "Document a main export on its declaration",
        fact: "This detached file header precedes the main export `{{name}}`",
        objective: "Fold the relevant context into the main export's JSDoc",
        rulePagePath: PUBLIC_DOCUMENTATION_PATH,
      }),
    },
  },
  /** Checks the preamble for detached file documentation. */
  createOnce(context) {
    return {
      Program(program) {
        const { sourceCode } = context;
        const name = basename(context.filename).replace(
          /(?:\.d)?\.[cm]?[jt]sx?$/,
          "",
        );
        if (/\.(?:test|spec)$/.test(name)) {
          return;
        }
        const headers = _findDetachedHeaders({ program, sourceCode });
        if (headers.length === 0) {
          return;
        }
        let hasMainExport = false;
        forEachPublicExportGroup(program, (entries, scope) => {
          hasMainExport ||=
            scope === program &&
            entries.some((entry) => {
              return entry.exportNames.includes(name);
            });
        });
        if (hasMainExport) {
          headers.forEach((comment) => {
            context.report({
              loc: comment.loc,
              messageId: "header",
              data: { name },
            });
          });
        }
      },
    };
  },
};
