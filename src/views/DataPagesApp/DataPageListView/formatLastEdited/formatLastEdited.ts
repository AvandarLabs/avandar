import { msg } from "@lingui/core/macro";
import type { I18n } from "@lingui/core";

/** Formats a date relative to the person's local calendar day. */
export function formatLastEdited({
  value,
  i18n,
  now = new Date(),
}: Readonly<{ value: string; i18n: I18n; now?: Date }>): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return i18n._(msg`recently`);
  }
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (day.getTime() === today.getTime()) {
    return i18n._(msg`Today`);
  }
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (day.getTime() === yesterday.getTime()) {
    return i18n._(msg`Yesterday`);
  }
  return new Intl.DateTimeFormat(i18n.locale, {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  }).format(date);
}
