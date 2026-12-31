import { ResultChecks } from "../../grading/ResultChecks";
import type { EvalQuestion, GradeContext } from "../../EvalQuestion";
import type { Verdict } from "../../grading/ResultMatchers";

/** The statuses of a request that someone still has to work on. */
export const PENDING_STATUSES = [
  "En revisión",
  "Recibida",
  "Requiere información",
] as const;

/** Every status, pending ones first. */
export const REQUEST_STATUSES = [
  ...PENDING_STATUSES,
  "Atendida",
  "Cerrada",
  "Rechazada",
  "Cancelada",
  "Duplicada",
] as const;

/** Every kind of request, collection points first. */
export const REQUEST_TYPES = [
  "Proponer un punto de acopio",
  "Reportar una necesidad",
  "Ofrecer voluntariado",
  "Donar insumos",
  "Corregir un dato publicado",
] as const;

/** The place columns an answer to "where" may group by. */
const PLACE_LEVELS = [
  { truthName: "region", columnName: "Región", namePattern: /regi[oó]n/iu },
  { truthName: "province", columnName: "Provincia", namePattern: /provinc/iu },
  { truthName: "district", columnName: "Distrito", namePattern: /distri/iu },
] as const;

/** SQL counting requests by one column, the largest count first. */
function _buildCountSql(
  options: Readonly<{ columnName: string; filterSql: string }>,
): string {
  const { columnName, filterSql } = options;
  return `SELECT "${columnName}" AS name, count(*) AS total FROM requests WHERE ${filterSql} GROUP BY 1 ORDER BY 2 DESC`;
}

/** Whether the first row holds the truth's largest name and count. */
function _isTopRight({
  context,
  truthName,
}: {
  context: GradeContext;
  truthName: string;
}): boolean {
  return ResultChecks.matchTruthRows(
    context.result,
    context.truth[truthName]!,
    { keys: ["name"], values: ["total"], mode: "prefix", prefixLength: 1 },
  ).pass;
}

function _normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Mn}+/gu, "")
    .toLowerCase();
}

/** The right person and count, and a reply that names what it counted. */
function _gradePending(context: GradeContext): Verdict {
  if (!_isTopRight({ context, truthName: "pending" })) {
    return { pass: false, detail: "wrong person or count on the first row" };
  }
  const reply = _normalize(context.replyText ?? "");
  const unnamed = PENDING_STATUSES.filter((status) => {
    return !reply.includes(_normalize(status));
  });
  return unnamed.length === 0
    ? { pass: true, detail: "right person and count, statuses named" }
    : { pass: false, detail: `reply does not name ${unnamed.join(", ")}` };
}

/** The right place and count at one level, and a reply that names it. */
function _gradePlace(context: GradeContext): Verdict {
  const level = PLACE_LEVELS.find(({ truthName }) => {
    return _isTopRight({ context, truthName });
  });
  if (!level) {
    return { pass: false, detail: "wrong place or count on the first row" };
  }
  return level.namePattern.test(context.replyText ?? "")
    ? { pass: true, detail: `right ${level.truthName}, level named` }
    : { pass: false, detail: `reply does not say it is by ${level.truthName}` };
}

const PENDING_QUESTION: Pick<EvalQuestion, "category" | "prompt" | "truth"> = {
  category: "everyday_words",
  prompt: "quien tiene mas cosas pendientes?",
  truth: {
    pending: _buildCountSql({
      columnName: "Responsable",
      filterSql: `"Estado" IN ('${PENDING_STATUSES.join("', '")}')`,
    }),
  },
};

/**
 * Questions in everyday words over a sheet whose own labels differ from
 * them. Answering takes the labels its columns use, which the user agrees
 * to share in W01 and W02 and refuses to share in W03. Run with
 * `--workspace requests`.
 */
export const REQUESTS_QUESTIONS: readonly EvalQuestion[] = [
  {
    ...PENDING_QUESTION,
    id: "W01",
    clarification: "not_needed",
    grade: _gradePending,
  },
  {
    id: "W02",
    category: "everyday_words",
    prompt: "donde hay mas puntos de acopio?",
    clarification: "not_needed",
    truth: Object.fromEntries(
      PLACE_LEVELS.map(({ truthName, columnName }) => {
        const filterSql = `"Tipo" = '${REQUEST_TYPES[0]}'`;
        return [truthName, _buildCountSql({ columnName, filterSql })];
      }),
    ),
    grade: _gradePlace,
  },
  {
    ...PENDING_QUESTION,
    id: "W03",
    clarification: "allowed",
    user: { say: "Las que todavía no se han atendido ni cerrado" },
    withheldLabels: [...REQUEST_STATUSES, ...REQUEST_TYPES],
    grade: _gradePending,
  },
];
