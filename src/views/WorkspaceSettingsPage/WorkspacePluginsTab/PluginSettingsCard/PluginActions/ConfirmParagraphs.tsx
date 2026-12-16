import { Stack, Text } from "@mantine/core";

type Props = Readonly<{
  paragraphs: readonly string[];
}>;

/** The paragraphs of a confirmation: its body, then any extra notes. */
export function ConfirmParagraphs({ paragraphs }: Props): JSX.Element {
  return (
    <Stack gap="xs">
      {paragraphs.map((paragraph) => {
        return (
          <Text key={paragraph} size="sm">
            {paragraph}
          </Text>
        );
      })}
    </Stack>
  );
}
