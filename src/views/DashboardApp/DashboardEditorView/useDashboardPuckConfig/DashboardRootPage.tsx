import { Box, Stack } from "@mantine/core";
import { DashboardDesignTokens } from "@/views/DashboardApp/AvaPage/utils/DashboardDesignTokens/DashboardDesignTokens";
import {
  getBooleanPropFromValue,
  getRootPaddingPropFromValue,
  getRootPaddingValueFromProp,
  getStringPropFromValue,
  getThemePropFromValue,
  getTypographyPropFromValue,
  isRecord,
} from "./DashboardConfigHelpers";
import { DashboardRootHeader } from "./DashboardRootHeader";
import puckConfigCss from "./useDashboardPuckConfig.module.css";
import type {
  AvaPageRootProps,
  RootPadding,
} from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { ReactNode } from "react";

type Props = {
  rootProps: Record<string, unknown>;
  untitledLabel: string;
};

function _resolveContainerMaxWidth(raw: unknown): {
  unit: "%" | "px";
  value: number;
} {
  if (
    isRecord(raw) &&
    (raw.unit === "%" || raw.unit === "px") &&
    typeof raw.value === "number" &&
    Number.isFinite(raw.value)
  ) {
    return { unit: raw.unit, value: Math.round(raw.value) };
  }
  return { unit: "%", value: 100 };
}

type RootHeaderData = {
  title: string;
  isTitleHidden: boolean;
  visibleSubtitle: string | undefined;
  byline: string | undefined;
  hasHeader: boolean;
};

type RootLayout = {
  width: string;
  maxWidth: number | undefined;
  py: ReturnType<typeof getRootPaddingValueFromProp>;
  px: ReturnType<typeof getRootPaddingValueFromProp>;
  tokens: ReturnType<typeof DashboardDesignTokens.get>;
};

function _resolveRootHeaderData({
  props,
  untitledLabel,
}: {
  props: Record<string, unknown>;
  untitledLabel: string;
}): RootHeaderData {
  const isTitleHidden =
    getBooleanPropFromValue({ props, key: "isTitleHidden" }) ?? false;
  const isSubtitleHidden =
    getBooleanPropFromValue({ props, key: "isSubtitleHidden" }) ?? false;
  const isAuthorHidden =
    getBooleanPropFromValue({ props, key: "isAuthorHidden" }) ?? false;
  const isPublishedAtHidden =
    getBooleanPropFromValue({ props, key: "isPublishedAtHidden" }) ?? false;

  const title =
    getStringPropFromValue({ props, key: "title" }) ?? untitledLabel;
  const visibleSubtitle = isSubtitleHidden
    ? undefined
    : getStringPropFromValue({ props, key: "subtitle" });
  const visibleAuthor = isAuthorHidden
    ? undefined
    : getStringPropFromValue({ props, key: "author" });
  const visiblePublishedAt = isPublishedAtHidden
    ? undefined
    : getStringPropFromValue({ props, key: "publishedAt" });
  const bylineParts = [visibleAuthor, visiblePublishedAt].filter(
    (value): value is string => {
      return value !== undefined;
    },
  );
  const byline = bylineParts.length > 0 ? bylineParts.join(" • ") : undefined;
  return {
    title,
    isTitleHidden,
    visibleSubtitle,
    byline,
    hasHeader:
      !isTitleHidden || visibleSubtitle !== undefined || byline !== undefined,
  };
}

function _resolveRootLayout(rootProps: Record<string, unknown>): RootLayout {
  const containerMaxWidth = _resolveContainerMaxWidth(
    (rootProps as Partial<AvaPageRootProps>).containerMaxWidth,
  );
  const verticalPadding: RootPadding =
    getRootPaddingPropFromValue({ props: rootProps, key: "verticalPadding" }) ??
    "lg";
  const horizontalPadding: RootPadding =
    getRootPaddingPropFromValue({
      props: rootProps,
      key: "horizontalPadding",
    }) ?? "md";
  return {
    width:
      containerMaxWidth.unit === "%" ? `${containerMaxWidth.value}%` : "100%",
    maxWidth:
      containerMaxWidth.unit === "px" ? containerMaxWidth.value : undefined,
    py: getRootPaddingValueFromProp(verticalPadding),
    px: getRootPaddingValueFromProp(horizontalPadding),
    tokens: DashboardDesignTokens.get({
      theme: getThemePropFromValue(rootProps),
      typography: getTypographyPropFromValue(rootProps),
    }),
  };
}

/** Renders the themed root container, optional header, and block stack. */
export function DashboardRootPage({
  rootProps,
  untitledLabel,
}: Readonly<Props>): ReactNode {
  const layout = _resolveRootLayout(rootProps);
  const header = _resolveRootHeaderData({ props: rootProps, untitledLabel });
  const children = (rootProps as { children?: ReactNode }).children;

  return (
    <Box
      style={{
        backgroundColor: layout.tokens.pageBackground,
        fontFamily: layout.tokens.bodyFontFamily,
        minHeight: "100%",
      }}
    >
      <Stack
        className={puckConfigCss.dashboardBlockStack}
        mx="auto"
        w={layout.width}
        maw={layout.maxWidth}
        py={layout.py}
        px={layout.px}
        gap="xl"
      >
        {header.hasHeader ? (
          <DashboardRootHeader
            tokens={layout.tokens}
            title={header.title}
            isTitleHidden={header.isTitleHidden}
            visibleSubtitle={header.visibleSubtitle}
            byline={header.byline}
          />
        ) : null}
        {children}
      </Stack>
    </Box>
  );
}
