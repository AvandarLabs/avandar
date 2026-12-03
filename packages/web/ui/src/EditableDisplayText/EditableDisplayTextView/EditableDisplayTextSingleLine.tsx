import { Box, Group } from "@mantine/core";
import { EditButton } from "../../buttons/EditButton";
import { TruncatedText } from "../../text/TruncatedText";
import type { TextProps } from "@mantine/core";

type Props = {
  name?: string;
  shownText: string;
  color: string | undefined;
  fontStyle: string | undefined;
  disabled: boolean;
  displayTextProps?: TextProps;
  onStartEditing: () => void;
};

/** Single-line truncated view layout for `EditableDisplayTextView`. */
export function EditableDisplayTextSingleLine({
  name,
  shownText,
  color,
  fontStyle,
  disabled,
  displayTextProps,
  onStartEditing,
}: Readonly<Props>): JSX.Element {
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
