import { Group, Text } from "@mantine/core";
import { EditButton } from "../../buttons/EditButton";
import { EditableDisplayTextSingleLine } from "./EditableDisplayTextSingleLine";
import type { TextProps } from "@mantine/core";

type Props = {
  name?: string;
  value: string;
  emptyDisplayText: string;
  disabled: boolean;
  isTextarea: boolean;
  displayTextProps?: TextProps;
  onStartEditing: () => void;
};

/** Read-only display state for `EditableDisplayText` with an edit trigger. */
export function EditableDisplayTextView({
  name,
  value,
  emptyDisplayText,
  disabled,
  isTextarea,
  displayTextProps,
  onStartEditing,
}: Readonly<Props>): JSX.Element {
  const hasText = value.trim().length > 0;
  const shownText = hasText ? value : emptyDisplayText;
  const color = hasText ? undefined : "dimmed";
  const fontStyle = hasText ? undefined : "italic";

  if (isTextarea) {
    return (
      <Group gap="xxs" align="center" wrap="nowrap" justify="space-between">
        <Text
          style={{ whiteSpace: "pre-wrap" }}
          c={color}
          fs={fontStyle}
          {...displayTextProps}
        >
          {shownText}
        </Text>
        <EditButton onClick={onStartEditing} disabled={disabled} name={name} />
      </Group>
    );
  }

  return (
    <EditableDisplayTextSingleLine
      name={name}
      shownText={shownText}
      color={color}
      fontStyle={fontStyle}
      disabled={disabled}
      displayTextProps={displayTextProps}
      onStartEditing={onStartEditing}
    />
  );
}
