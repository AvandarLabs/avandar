import { Paper } from "@avandar/ui";
import { Box, Container, Stack, Text, Title } from "@mantine/core";
import { HEADER_DESKTOP_TITLEBAR_HEIGHT } from "@/components/layouts/AppSlate/AppSlate";
import { usePlatformInfo } from "@/hooks/usePlatformInfo/usePlatformInfo";
import css from "./AuthLayout.module.css";
import type { CSSProperties, ReactNode } from "react";

const TITLEBAR_DRAG_REGION_STYLE: CSSProperties = {
  height: HEADER_DESKTOP_TITLEBAR_HEIGHT,
  flexShrink: 0,
  WebkitAppRegion: "drag",
} as CSSProperties;

type Props = {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
};

/** Renders auth layout. */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: Props): JSX.Element {
  const isDesktopPlatform = usePlatformInfo() === "desktop";

  return (
    <Stack gap={0} mih="100dvh">
      {isDesktopPlatform ? (
        <Box
          aria-hidden
          className="electrobun-webkit-app-region-drag"
          style={TITLEBAR_DRAG_REGION_STYLE}
        />
      ) : null}
      <Container size={512} py="xxl">
        <Stack>
          <Title ta="center" order={1}>
            {title}
          </Title>

          {subtitle ? (
            <Text ta="center" className={css.authLayoutSubtitle} c="dimmed">
              {subtitle}
            </Text>
          ) : null}

          <Paper>{children}</Paper>

          {footer ? footer : null}
        </Stack>
      </Container>
    </Stack>
  );
}
