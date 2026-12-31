import { prop } from "@avandar/utils";
import { msg } from "@lingui/core/macro";
import {
  formatValueList,
  isFewValues,
} from "@/views/DataPageView/page/filters/describeAppliedValues/describeAppliedValues";
import { formatFilterDays } from "@/views/DataPageView/page/filters/formatFilterDays";
import type { describeAppliedValues } from "@/views/DataPageView/page/filters/describeAppliedValues/describeAppliedValues";
import type { I18n } from "@lingui/core";

type Choice = ReturnType<typeof describeAppliedValues>[number];

/** The sentence for one filter, worded for its kind of choice. */
function _describeOne({
  choice: { label, test, value },
  i18n,
}: Readonly<{ choice: Choice; i18n: I18n }>): string {
  if ("in" in test) {
    const count = test.in.length;
    return isFewValues(test)
      ? i18n._(msg`Nothing for ${value}.`)
      : i18n._(msg`Nothing for the ${count} chosen in ${label}.`);
  }
  if ("contains" in test) {
    const text = test.contains;
    return i18n._(msg`Nothing for ${label} containing "${text}".`);
  }
  const { from, to: end } = formatFilterDays({ ...test, locale: i18n.locale });
  if (from && end) {
    const to = end;
    return i18n._(msg`Nothing for ${label} from ${from} to ${to}.`);
  }
  const to = end!;
  return from
    ? i18n._(msg`Nothing for ${label} from ${from} on.`)
    : i18n._(msg`Nothing for ${label} until ${to}.`);
}

/** Says, as a sentence, that what is chosen leaves no rows. */
export function describeNothingForChoice({
  choices,
  i18n,
}: Readonly<{ choices: readonly Choice[]; i18n: I18n }>): string {
  const [first] = choices;
  if (choices.length === 1 && first) {
    return _describeOne({ choice: first, i18n });
  }
  const values = formatValueList(choices.map(prop("value")));
  const areAllFewValues = choices.every(({ test }) => {
    return isFewValues(test);
  });
  return areAllFewValues
    ? i18n._(msg`Nothing for ${values}.`)
    : i18n._(msg`Nothing for this choice: ${values}.`);
}
