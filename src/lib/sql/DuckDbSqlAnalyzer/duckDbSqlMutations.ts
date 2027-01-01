import { prop } from "@avandar/utils";
import { isStagingIndividualsTableName } from "@/clients/DuckDbClient/duckDbSqlText";
import { getCopyDirection } from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlCopyStatements";
import {
  getDatasetIdFromRelationAtIndex,
  getIdentifierParts,
  isRejectInternalTableName,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlIdentifiers";
import {
  getTopLevelMutationIndexes,
  getTopLevelMutationStatementAnalysis,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlStatements";
import {
  getKeywordIndex,
  getParenthesisDepths,
  getStatementEndIndex,
  isKeywordToken,
  isSymbolToken,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlTokens";
import type {
  MutationTargetAnalysis,
  SqlToken,
} from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer.types";

type NonCopyMutationTargetOptions = {
  endIndex: number;
  mutationIndex: number;
  mutationKeyword: string;
  tokens: readonly SqlToken[];
};

type BuildMutationTargetOptions = NonCopyMutationTargetOptions & {
  relationIndex: number | undefined;
};

/** Returns the `USING` keyword indexes of top-level DELETE and MERGE. */
export function getDmlUsingKeywordIndexes(
  tokens: readonly SqlToken[],
): number[] {
  return getTopLevelMutationIndexes(tokens).flatMap((mutationIndex) => {
    if (
      !isKeywordToken({
        token: tokens[mutationIndex],
        keywords: new Set(["DELETE", "MERGE"]),
      })
    ) {
      return [];
    }
    const usingIndex = getKeywordIndex({
      tokens,
      startIndex: mutationIndex + 1,
      endIndex: getStatementEndIndex({
        tokens,
        statementIndex: mutationIndex,
      }),
      keyword: "USING",
      depth: 0,
    });
    return usingIndex === undefined ? [] : [usingIndex];
  });
}

function _getRelationIndexAfterKeyword(
  options: Readonly<{
    endIndex: number;
    keyword: string;
    startIndex: number;
    tokens: readonly SqlToken[];
  }>,
): number | undefined {
  const keywordIndex = getKeywordIndex({ ...options, depth: 0 });
  if (keywordIndex === undefined) {
    return undefined;
  }
  const modifiers = new Set(["EXISTS", "IF", "NOT", "OR", "REPLACE"]);
  const modifierOffset = options.tokens
    .slice(keywordIndex + 1, options.endIndex)
    .findIndex((token) => {
      return !isKeywordToken({ token, keywords: modifiers });
    });
  const relationIndex =
    modifierOffset === -1
      ? options.endIndex
      : keywordIndex + modifierOffset + 1;
  return options.tokens[relationIndex]?.kind === "identifier"
    ? relationIndex
    : undefined;
}

function _hasUnsupportedTargetComma(
  options: Readonly<{
    endIndex: number;
    relationIndex: number;
    tokens: readonly SqlToken[];
  }>,
): boolean {
  const depths = getParenthesisDepths(options.tokens);
  return options.tokens
    .slice(options.relationIndex + 1, options.endIndex)
    .some((token, relativeIndex) => {
      const tokenIndex = options.relationIndex + relativeIndex + 1;
      return isSymbolToken({ token, value: "," }) && depths[tokenIndex] === 0;
    });
}

function _getAlterRenameDestinationIndex(
  options: Readonly<{
    endIndex: number;
    relationIndex: number;
    tokens: readonly SqlToken[];
  }>,
): number | undefined {
  const renameIndex = getKeywordIndex({
    ...options,
    startIndex: options.relationIndex + 1,
    keyword: "RENAME",
    depth: 0,
  });
  if (
    renameIndex === undefined ||
    !isKeywordToken({ token: options.tokens[renameIndex + 1], keywords: "TO" })
  ) {
    return undefined;
  }
  return options.tokens[renameIndex + 2]?.kind === "identifier"
    ? renameIndex + 2
    : undefined;
}

const DDL_OBJECT_MODIFIERS = new Set([
  "GLOBAL",
  "LOCAL",
  "OR",
  "PERSISTENT",
  "REPLACE",
  "TEMP",
  "TEMPORARY",
  "UNLOGGED",
]);

const DDL_OBJECT_TYPES = new Set(["TABLE", "VIEW"]);

/**
 * Parses an `ALTER`/`CREATE`/`DROP` header immediately after the verb:
 * optional object modifiers, then `TABLE` or `VIEW`, then optional
 * `IF [NOT] EXISTS`, then the target identifier. Returns undefined for any
 * other object type or malformed header so mutation analysis fails closed.
 */
function _getDdlRelationIndex(
  options: Readonly<{
    endIndex: number;
    mutationIndex: number;
    tokens: readonly SqlToken[];
  }>,
): number | undefined {
  const { endIndex, mutationIndex, tokens } = options;
  const headerStart = mutationIndex + 1;
  const objectTypeOffset = tokens
    .slice(headerStart, endIndex)
    .findIndex((token) => {
      return !isKeywordToken({ token, keywords: DDL_OBJECT_MODIFIERS });
    });
  if (objectTypeOffset === -1) {
    return undefined;
  }
  const objectTypeIndex = headerStart + objectTypeOffset;
  if (
    !isKeywordToken({
      token: tokens[objectTypeIndex],
      keywords: DDL_OBJECT_TYPES,
    })
  ) {
    return undefined;
  }
  let targetIndex = objectTypeIndex + 1;
  if (isKeywordToken({ token: tokens[targetIndex], keywords: "IF" })) {
    if (
      isKeywordToken({ token: tokens[targetIndex + 1], keywords: "NOT" }) &&
      isKeywordToken({ token: tokens[targetIndex + 2], keywords: "EXISTS" })
    ) {
      targetIndex += 3;
    } else if (
      isKeywordToken({ token: tokens[targetIndex + 1], keywords: "EXISTS" })
    ) {
      targetIndex += 2;
    } else {
      return undefined;
    }
  }
  return targetIndex < endIndex && tokens[targetIndex]?.kind === "identifier"
    ? targetIndex
    : undefined;
}

function _getNonCopyRelationIndex(
  options: Readonly<NonCopyMutationTargetOptions>,
): number | undefined {
  const { endIndex, mutationIndex, mutationKeyword, tokens } = options;
  if (mutationKeyword === "UPDATE") {
    return mutationIndex + 1;
  }
  if (mutationKeyword === "TRUNCATE") {
    return isKeywordToken({
      token: tokens[mutationIndex + 1],
      keywords: "TABLE",
    })
      ? mutationIndex + 2
      : mutationIndex + 1;
  }
  if (["DELETE", "INSERT", "MERGE"].includes(mutationKeyword)) {
    return _getRelationIndexAfterKeyword({
      tokens,
      startIndex: mutationIndex + 1,
      endIndex,
      keyword: mutationKeyword === "DELETE" ? "FROM" : "INTO",
    });
  }
  if (["ALTER", "CREATE", "DROP"].includes(mutationKeyword)) {
    return _getDdlRelationIndex({ tokens, mutationIndex, endIndex });
  }
  return undefined;
}

const STAGING_MUTATION_VERBS = new Set(["CREATE", "DROP"]);

/**
 * Reports whether the mutation target at `relationIndex` is a dataset UUID or
 * a bare single-part inspectable internal table allowed for `mutationKeyword`.
 * Any other target fails closed as `uninspectable-source`.
 */
function _isInspectableMutationTarget(
  options: Readonly<{
    mutationKeyword: string;
    relationIndex: number;
    tokens: readonly SqlToken[];
  }>,
): boolean {
  const { mutationKeyword, relationIndex, tokens } = options;
  if (
    getDatasetIdFromRelationAtIndex({ tokens, relationIndex }) !== undefined
  ) {
    return true;
  }
  const identifier = getIdentifierParts({ tokens, startIndex: relationIndex });
  const tableName = identifier?.parts[0]?.toLowerCase();
  if (identifier?.parts.length !== 1 || tableName === undefined) {
    return false;
  }
  if (isRejectInternalTableName(tableName)) {
    return mutationKeyword === "DROP";
  }
  return (
    isStagingIndividualsTableName(tableName) &&
    STAGING_MUTATION_VERBS.has(mutationKeyword)
  );
}

function _buildMutationTargetAnalysis(
  options: Readonly<BuildMutationTargetOptions>,
): MutationTargetAnalysis {
  const { endIndex, mutationKeyword, relationIndex, tokens } = options;
  if (
    relationIndex === undefined ||
    tokens[relationIndex]?.kind !== "identifier"
  ) {
    return { indexes: [], isComplete: false };
  }
  if (
    ["DROP", "TRUNCATE"].includes(mutationKeyword) &&
    _hasUnsupportedTargetComma({ tokens, relationIndex, endIndex })
  ) {
    return { indexes: [relationIndex], isComplete: false };
  }
  const renameDestinationIndex =
    mutationKeyword === "ALTER"
      ? _getAlterRenameDestinationIndex({ tokens, relationIndex, endIndex })
      : undefined;
  const targetIndexes = [
    relationIndex,
    ...(renameDestinationIndex === undefined ? [] : [renameDestinationIndex]),
  ];
  return {
    indexes: targetIndexes,
    isComplete: targetIndexes.every((targetIndex) => {
      return _isInspectableMutationTarget({
        mutationKeyword,
        relationIndex: targetIndex,
        tokens,
      });
    }),
  };
}

function _getNonCopyMutationTargets(
  options: Readonly<NonCopyMutationTargetOptions>,
): MutationTargetAnalysis {
  const relationIndex = _getNonCopyRelationIndex(options);
  return _buildMutationTargetAnalysis({ ...options, relationIndex });
}

function _getCopyMutationTargets(
  options: Readonly<{ tokens: readonly SqlToken[]; mutationIndex: number }>,
): MutationTargetAnalysis {
  const { mutationIndex, tokens } = options;
  const copyDirection = getCopyDirection({ mutationIndex, tokens });
  if (copyDirection === undefined) {
    return { indexes: [], isComplete: false };
  }
  const hasQueryRelation = isSymbolToken({
    token: tokens[mutationIndex + 1],
    value: "(",
  });
  const isComplete =
    copyDirection.relationIndex !== undefined ||
    (copyDirection.direction === "TO" && hasQueryRelation);
  const indexes =
    copyDirection.direction === "FROM" &&
    copyDirection.relationIndex !== undefined
      ? [copyDirection.relationIndex]
      : [];
  return { indexes, isComplete };
}

function _getMutationTargetsForIndex(
  options: Readonly<{ tokens: readonly SqlToken[]; mutationIndex: number }>,
): MutationTargetAnalysis {
  const { mutationIndex, tokens } = options;
  const mutationKeyword = tokens[mutationIndex]?.value.toUpperCase() ?? "";
  if (mutationKeyword === "COPY") {
    return _getCopyMutationTargets(options);
  }
  return _getNonCopyMutationTargets({
    tokens,
    mutationIndex,
    mutationKeyword,
    endIndex: getStatementEndIndex({ tokens, statementIndex: mutationIndex }),
  });
}

/** Returns every top-level mutation target index across all statements. */
export function getMutationTargetAnalysis(
  tokens: readonly SqlToken[],
): MutationTargetAnalysis {
  const { hasUnresolvedMutation, indexes } =
    getTopLevelMutationStatementAnalysis(tokens);
  const targetAnalyses = indexes.map((mutationIndex) => {
    return _getMutationTargetsForIndex({ tokens, mutationIndex });
  });
  return {
    indexes: targetAnalyses.flatMap(prop("indexes")),
    isComplete:
      !hasUnresolvedMutation && targetAnalyses.every(prop("isComplete")),
  };
}
