import { Box, Stack, Text, Title } from "@mantine/core";
import type { DataPageDesignTokens } from "@/views/DataPagesApp/AvaPage/utils/DataPageDesignTokens/DataPageDesignTokens";
import type { CSSProperties, ReactNode } from "react";

type Tokens = ReturnType<typeof DataPageDesignTokens.get>;

type Props = {
  tokens: Tokens;
  title: string;
  isTitleHidden: boolean;
  visibleSubtitle: string | undefined;
  byline: string | undefined;
};

type HeaderStyles = {
  container: CSSProperties;
  title: CSSProperties;
  subtitle: CSSProperties;
  byline: CSSProperties;
};

function _buildHeaderStyles(tokens: Tokens): HeaderStyles {
  return {
    container: {
      borderLeft: `4px solid ${tokens.accentColor}`,
      paddingLeft: "1rem",
    },
    title: {
      color: tokens.titleColor,
      fontFamily: tokens.headingFontFamily,
      lineHeight: 1.15,
      letterSpacing: "-0.01em",
    },
    subtitle: {
      color: tokens.subtitleColor,
      fontFamily: tokens.bodyFontFamily,
      lineHeight: 1.5,
      maxWidth: "60ch",
    },
    byline: {
      color: tokens.bylineColor,
      letterSpacing: "0.02em",
      textTransform: "uppercase" as const,
      fontWeight: 500,
    },
  };
}

/** Renders the accented data page title, subtitle, and byline header block. */
export function DataPageRootHeader(props: Readonly<Props>): ReactNode {
  const styles = _buildHeaderStyles(props.tokens);
  return (
    <Box style={styles.container}>
      <Stack gap={6}>
        {props.isTitleHidden ? null : (
          <Title order={1} style={styles.title}>
            {props.title}
          </Title>
        )}
        {props.visibleSubtitle ? (
          <Text fz="lg" style={styles.subtitle}>
            {props.visibleSubtitle}
          </Text>
        ) : null}
        {props.byline ? (
          <Text fz="sm" style={styles.byline}>
            {props.byline}
          </Text>
        ) : null}
      </Stack>
    </Box>
  );
}
