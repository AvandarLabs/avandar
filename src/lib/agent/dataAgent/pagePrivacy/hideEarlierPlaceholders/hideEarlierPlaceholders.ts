import { PLACEHOLDER_LIKE } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";

/**
 * What a placeholder from a closed vault reads as in a model's recap. No
 * vault ever issues or unmasks it, so it can never stand for a value.
 */
export const EARLIER_VALUE_TEXT = "[earlier value]";

/** Inert hosted recap marker for a dashboard from a closed conversation. */
export const EARLIER_DASHBOARD_TEXT = "[earlier dashboard]";

/**
 * Reserved spans kept inert by `maskRegisteredDashboardNames` when concealing
 * dashboard names in hosted assistant history and title text.
 */
export const RESERVED_DASHBOARD_TOKENS =
  /\[\s*(?:earlier\s+dashboard|earlier\s+value|dashboard)\s*\]/gi;

/**
 * Numbered dashboard references (`[dashboard 1]`, in any case or spacing).
 * `maskRegisteredDashboardNames` keeps them intact inside the text it masks,
 * and `hideEarlierDashboardRefs` neutralizes them in a closed conversation.
 */
export const NUMERIC_DASHBOARD_REF_TOKENS = /\[\s*dashboard\s+\d+\s*\]/gi;

const EVERY_PLACEHOLDER_LIKE = new RegExp(PLACEHOLDER_LIKE.source, "gi");

/**
 * Neutralizes dashboard references before a new conversation reads stored
 * history, so its fresh alias numbers cannot select an earlier target.
 */
export function hideEarlierDashboardRefs(text: string): string {
  return text.replace(NUMERIC_DASHBOARD_REF_TOKENS, EARLIER_DASHBOARD_TEXT);
}

/**
 * True when text still holds a numbered dashboard reference or the
 * `[earlier dashboard]` marker. Use it before text from the model reaches
 * the user or a dashboard, for example to reject a new title that contains
 * a reference no current dashboard matches.
 */
export function hasDashboardRefsToHide(text: string): boolean {
  return (
    hideEarlierDashboardRefs(text) !== text ||
    text.includes(EARLIER_DASHBOARD_TEXT)
  );
}

/**
 * Text with every placeholder (`<value 1>`, in any case, spacing, or zero
 * padding) replaced by {@link EARLIER_VALUE_TEXT}.
 *
 * Use it on the text of an earlier chat before a new conversation's model
 * reads it, for example a recap of a thread the agent has not seen. A
 * placeholder's number means a value only inside the vault that issued it,
 * and a new conversation's vault numbers other values from `<value 1>`
 * again, so an old placeholder left in the text could be read as one of
 * them and unmasked to someone else's value.
 */
export function hideEarlierPlaceholders(text: string): string {
  return text.replace(EVERY_PLACEHOLDER_LIKE, EARLIER_VALUE_TEXT);
}
