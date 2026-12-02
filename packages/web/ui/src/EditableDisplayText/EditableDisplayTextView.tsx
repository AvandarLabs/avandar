import { Box, Group, Text } from "@mantine/core";
import { EditButton } from "../buttons/EditButton";
import { TruncatedText } from "../text/TruncatedText";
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
export function EditableDisplayTextView(props: Props): JSX.Element {
  const { name, value, emptyDisplayText, disabled, isTextarea } = props;
  const { displayTextProps, onStartEditing } = props;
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
    <Group gap="xxs" align="center" wrap="nowrap" w="100%" miw={0}>
      <Box miw={0} style={{ flex: 1 }}>
        <TruncatedText
          c={color}
          fs={fontStyle}
          tooltipProps={{ position: "top" }}
          {...displayTextProps}
        >
          {shownText}
        </TruncatedText>
      </Box>
      <Box style={{ flexShrink: 0 }}>
        <EditButton onClick={onStartEditing} disabled={disabled} name={name} />
      </Box>
    </Group>
  );
}
