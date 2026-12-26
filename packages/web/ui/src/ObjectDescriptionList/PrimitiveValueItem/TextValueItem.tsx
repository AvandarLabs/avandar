import { isNullish } from "@avandar/utils";
import { Text } from "@mantine/core";
import { isStringOrNumber } from "../guards";
import { EditableTextValueItem } from "./EditableTextValueItem";
import { NullOrUndefinedValueItem } from "./NullOrUndefinedValueItem";
import type { SelectData } from "../../inputs/Select/Select";
import type { ReactNode } from "react";

type Props = {
  /** Whether to render the value in edit mode. */
  editMode: boolean;

  /** The value to render. */
  value: string | null | undefined;

  /** Called when the value changes in edit mode. */
  onChange: (value: string) => void;

  /** What we display for null values. */
  renderNullString: NonNullable<ReactNode>;

  /** What we display for undefined values. */
  renderUndefinedString: NonNullable<ReactNode>;

  /** What we display for empty strings. */
  renderEmptyString: NonNullable<ReactNode>;

  /**
   * The choices to render. If provided, the editable mode will be a Select
   * instead of a text input.
   */
  choices?: SelectData<string>;
};

/** Renders text value item. */
export function TextValueItem({
  editMode,
  value,
  onChange,
  choices,
  renderNullString,
  renderUndefinedString,
  renderEmptyString,
}: Props): JSX.Element {
  if (editMode) {
    return (
      <EditableTextValueItem
        value={value}
        choices={choices}
        onChange={onChange}
      />
    );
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

  if (value === "") {
    if (isStringOrNumber(renderEmptyString)) {
      return (
        <Text span fs="italic">
          {renderEmptyString}
        </Text>
      );
    }
    return <>{renderEmptyString}</>;
  }

  return <Text span>{value}</Text>;
}
