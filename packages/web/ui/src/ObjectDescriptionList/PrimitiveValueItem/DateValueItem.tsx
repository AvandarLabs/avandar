import {
  formatDate,
  isDate,
  isISODateString,
  isNullish,
  isValidDateValue,
} from "@avandar/utils";
import { Text } from "@mantine/core";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { NullOrUndefinedValueItem } from "./NullOrUndefinedValueItem";
import type { FormattableTimezone } from "@avandar/utils";
import type { ReactNode } from "react";

type Props = {
  /** The value to render. */
  value: string | number | Date | null | undefined;

  /** Whether to render the value in edit mode. */
  editMode?: boolean;

  /** Called when the value changes in edit mode. */
  onChange?: (value: Date) => void;

  /** What we display for null values. */
  renderNullString: NonNullable<ReactNode>;

  /** What we display for undefined values. */
  renderUndefinedString: NonNullable<ReactNode>;

  /** The format to use for dates. */
  dateFormat: string;

  /** The timezone to use for dates. */
  dateTimeZone: FormattableTimezone;
};

/** Renders date value item. */
export function DateValueItem({
  value,
  editMode,
  renderNullString,
  renderUndefinedString,
  dateFormat,
  dateTimeZone,
}: Props): JSX.Element {
  const i18n = useI18nMessages();
  if (editMode) {
    throw new Error("DateValueItem does not support edit mode yet");
  }

  if (isNullish(value)) {
    return (
      <NullOrUndefinedValueItem
        value={value}
        renderNullString={renderNullString}
        renderUndefinedString={renderUndefinedString}
      />
    );
  }

  if (isDate(value) || isISODateString(value) || isValidDateValue(value)) {
    return (
      <Text span>
        {formatDate(value, { format: dateFormat, zone: dateTimeZone })}
      </Text>
    );
  }

  return (
    <Text span c="red">
      {i18n.unsupportedDataType}
    </Text>
  );
}
