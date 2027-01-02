import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { CURRENT_SCHEMA_VERSION } from "@/views/DashboardApp/AvaPage/migrations/config";
import { DashboardRootPage } from "./DashboardRootPage";
import type {
  AvaPageConfig,
  AvaPageRootProps,
  RootPadding,
} from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { useContainerMaxWidthPFieldConfig } from "@/views/DashboardApp/AvaPage/pfields/ContainerMaxWidthPField/useContainerMaxWidthPFieldConfig";
import type { DashboardDesignTokens } from "@/views/DashboardApp/AvaPage/utils/DashboardDesignTokens/DashboardDesignTokens";
import type { I18n } from "@lingui/core";

/** Inputs consumed by createDashboardRootConfig. */
type CreateDashboardRootConfigOptions = {
  i18n: I18n;
  dashboardTitle: string;
  themeOptions: ReturnType<typeof DashboardDesignTokens.useThemeOptions>;
  typographyOptions: ReturnType<
    typeof DashboardDesignTokens.useTypographyOptions
  >;
  containerMaxWidthFieldConfig: ReturnType<
    typeof useContainerMaxWidthPFieldConfig
  >;
};

type BooleanRadioOption = { label: string; value: boolean };
type PaddingSelectOption = { label: string; value: RootPadding };
type TextFieldConfig = { label: string; type: "text" };
type BooleanRadioFieldConfig = {
  label: string;
  type: "radio";
  options: BooleanRadioOption[];
};

type RootHeaderFields = {
  title: TextFieldConfig;
  isTitleHidden: BooleanRadioFieldConfig;
  subtitle: TextFieldConfig;
  isSubtitleHidden: BooleanRadioFieldConfig;
  author: TextFieldConfig;
  isAuthorHidden: BooleanRadioFieldConfig;
  publishedAt: TextFieldConfig;
  isPublishedAtHidden: BooleanRadioFieldConfig;
};

function _createBooleanRadioOptions(i18n: I18n): BooleanRadioOption[] {
  return [
    { label: i18n._(msg`No`), value: false },
    { label: i18n._(msg`Yes`), value: true },
  ];
}

function _createPaddingSelectOptions(i18n: I18n): PaddingSelectOption[] {
  return [
    { label: i18n._(msg`None`), value: "none" as const },
    { label: i18n._(msg`Extra small`), value: "xs" as const },
    { label: i18n._(msg`Small`), value: "sm" as const },
    { label: i18n._(msg`Medium`), value: "md" as const },
    { label: i18n._(msg`Large`), value: "lg" as const },
    { label: i18n._(msg`Extra large`), value: "xl" as const },
  ];
}

function _createRootHeaderFields(i18n: I18n): RootHeaderFields {
  const yesNo = _createBooleanRadioOptions(i18n);
  return {
    title: { label: i18n._(msg`Page title`), type: "text" as const },
    isTitleHidden: {
      label: i18n._(msg`Hide title`),
      type: "radio" as const,
      options: yesNo,
    },
    subtitle: { label: i18n._(msg`Subtitle`), type: "text" as const },
    isSubtitleHidden: {
      label: i18n._(msg`Hide subtitle`),
      type: "radio" as const,
      options: yesNo,
    },
    author: { label: i18n._(msg`Author`), type: "text" as const },
    isAuthorHidden: {
      label: i18n._(msg`Hide author`),
      type: "radio" as const,
      options: yesNo,
    },
    publishedAt: { label: i18n._(msg`Published Date`), type: "text" as const },
    isPublishedAtHidden: {
      label: i18n._(msg`Hide published date`),
      type: "radio" as const,
      options: yesNo,
    },
  };
}

function _createRootFields(
  options: Readonly<CreateDashboardRootConfigOptions>,
): NonNullable<AvaPageConfig["root"]>["fields"] {
  const { i18n, themeOptions, typographyOptions } = options;
  const paddingOptions = _createPaddingSelectOptions(i18n);
  return {
    schemaVersion: {
      // Leave this as `false`. Set to `true` only for debugging.
      visible: false,
      type: "custom",
      label: i18n._(msg`Schema version`),
      render: ({ value }) => {
        return <Trans>Version: {value}</Trans>;
      },
    },
    theme: {
      label: i18n._(msg`Theme`),
      type: "select",
      options: themeOptions.map((option) => {
        return { label: option.label, value: option.value };
      }),
    },
    typography: {
      label: i18n._(msg`Typography`),
      type: "select",
      options: typographyOptions.map((option) => {
        return { label: option.label, value: option.value };
      }),
    },
    containerMaxWidth: options.containerMaxWidthFieldConfig,
    ..._createRootHeaderFields(i18n),
    verticalPadding: {
      label: i18n._(msg`Vertical padding`),
      type: "select",
      options: paddingOptions,
    },
    horizontalPadding: {
      label: i18n._(msg`Horizontal padding`),
      type: "select",
      options: paddingOptions,
    },
  };
}

/** Creates the DashboardRoot Puck configuration for the dashboard editor. */
export function createDashboardRootConfig(
  options: Readonly<CreateDashboardRootConfigOptions>,
): AvaPageConfig["root"] {
  const { i18n, dashboardTitle } = options;
  return {
    fields: _createRootFields(options),
    defaultProps: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      author: "",
      containerMaxWidth: { unit: "%", value: 100 },
      horizontalPadding: "md",
      isAuthorHidden: false,
      isPublishedAtHidden: false,
      isSubtitleHidden: false,
      isTitleHidden: false,
      publishedAt: "",
      subtitle: "",
      theme: "default",
      typography: "system",
      title: dashboardTitle,
      verticalPadding: "lg",
    } satisfies AvaPageRootProps,
    render: (props) => {
      return (
        <DashboardRootPage
          rootProps={props as Record<string, unknown>}
          untitledLabel={i18n._(msg`Untitled`)}
        />
      );
    },
  };
}
