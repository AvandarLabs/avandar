import type { ChatModelRunResult } from "@assistant-ui/react";

/**
 * The text a hosted model reads in place of an offline answer. Model-facing
 * English, never translated.
 */
const HOSTED_CONTENT = "[An answer from the offline model, not shown]";

/**
 * Historical offline phase labels written as leading `_(...)_` paragraphs in
 * saved offline replies, across every locale the app has shipped.
 */
const LEGACY_STATUS_LINES: ReadonlySet<string> = new Set(
  [
    // en
    "Replying…",
    "Understanding your question…",
    "Writing query…",
    "Generating SQL…",
    "Repairing query…",
    "Fixing query…",
    // ar
    "جارٍ الرد…",
    "جارٍ فهم سؤالك…",
    "جارٍ كتابة الاستعلام…",
    "جارٍ إنشاء SQL…",
    "جارٍ إصلاح الاستعلام…",
    // es
    "Respondiendo…",
    "Entendiendo su pregunta…",
    "Escribiendo la consulta…",
    "Generando SQL…",
    "Reparando la consulta…",
    "Corrigiendo la consulta…",
    // fr
    "Réponse en cours…",
    "Compréhension de votre question…",
    "Génération de la requête…",
    "Génération de SQL…",
    "Réparation de la requête…",
    "Correction de la requête…",
    // pt
    "Respondendo…",
    "Entendendo sua pergunta…",
    "Escrevendo a consulta…",
    "Gerando SQL…",
    "Reparando a consulta…",
    "Corrigindo a consulta…",
    // sw
    "Inajibu…",
    "Inaelewa swali lako…",
    "Inaandika swali…",
    "Inazalisha SQL…",
    "Inarekebisha hoja…",
    "Inarekebisha swali…",
    // zh-Hans
    "正在回复…",
    "正在理解你的问题…",
    "正在编写查询…",
    "正在生成 SQL…",
    "正在修复查询…",
    // zh-Hant
    "回覆中…",
    "正在了解您的問題…",
    "正在撰寫查詢…",
    "正在產生 SQL…",
    "正在修復查詢…",
    "修正查詢中…",
  ].map((label) => {
    return `_(${label})_`;
  }),
);

/**
 * Marks the assistant messages an offline turn produces. An offline model
 * reads real gadget names on the device, so its answer may quote one; a
 * hosted request (today's chat, or the agent's recap after a reload) reads
 * a fixed line in its place. The mark lives in the message's
 * `metadata.custom`, which the stored thread keeps.
 */
export const OfflineAnswerMessage = {
  /** What a hosted model reads instead of an offline answer. */
  hostedContent: HOSTED_CONTENT,

  /** The run result with its message marked as an offline answer. */
  mark: (result: ChatModelRunResult): ChatModelRunResult => {
    return {
      ...result,
      metadata: {
        ...result.metadata,
        custom: { ...result.metadata?.custom, isOfflineAnswer: true },
      },
    };
  },

  /** Whether a message's metadata marks it as an offline answer. */
  isOfflineAnswer: (
    messageMetadata: Readonly<{ custom?: Record<string, unknown> }> | undefined,
  ): boolean => {
    return messageMetadata?.custom?.isOfflineAnswer === true;
  },

  /**
   * An offline answer's text without the status lines it may start with.
   * Call it only for messages `isOfflineAnswer` accepts, because a hosted
   * reply may start with a line that only looks like one.
   */
  getTextWithoutStatusLines: (text: string): string => {
    const paragraphs = text.split("\n\n");
    const firstBodyIndex = paragraphs.findIndex((part, index) => {
      return index === paragraphs.length - 1 || !LEGACY_STATUS_LINES.has(part);
    });
    return firstBodyIndex <= 0
      ? text
      : paragraphs.slice(firstBodyIndex).join("\n\n");
  },
};
