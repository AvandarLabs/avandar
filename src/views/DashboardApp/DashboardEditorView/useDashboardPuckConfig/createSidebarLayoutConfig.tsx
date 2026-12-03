import { msg } from "@lingui/core/macro";
import { Box, Stack } from "@mantine/core";
import {
  buildGridTemplateColumnsFromCount,
  clampSpan,
  getSpacingFromValue,
  renderSlot,
} from "./DashboardConfigHelpers";
import type {
  AvaPageConfig,
  SidebarLayoutProps,
} from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { I18n } from "@lingui/core";

function _createSidebarLayoutFields(
  i18n: I18n,
): AvaPageConfig["components"]["SidebarLayout"]["fields"] {
  return {
    sidebarPosition: {
      label: i18n._(msg`Sidebar position`),
      type: "radio",
      options: [
        { label: i18n._(msg`Left`), value: "left" },
        { label: i18n._(msg`Right`), value: "right" },
      ],
    },
    sidebarSpan: {
      label: i18n._(msg`Sidebar span`),
      type: "number",
      min: 2,
      max: 10,
      step: 1,
    },
    gap: {
      label: i18n._(msg`Gap`),
      type: "select",
      options: [
        { label: i18n._(msg`Extra small`), value: "xs" },
        { label: i18n._(msg`Small`), value: "sm" },
        { label: i18n._(msg`Medium`), value: "md" },
        { label: i18n._(msg`Large`), value: "lg" },
      ],
    },
    collapseAt: {
      label: i18n._(msg`Collapse at`),
      type: "select",
      options: [
        { label: i18n._(msg`Small`), value: "sm" },
        { label: i18n._(msg`Medium`), value: "md" },
        { label: i18n._(msg`Large`), value: "lg" },
      ],
    },
    sidebar: { label: i18n._(msg`Sidebar`), type: "slot" },
    main: { label: i18n._(msg`Main`), type: "slot" },
  };
}

type SidebarLayout = {
  gap: ReturnType<typeof getSpacingFromValue>;
  gridTemplateColumns: string;
  firstContent: SidebarLayoutProps["sidebar"];
  secondContent: SidebarLayoutProps["main"];
};

function _computeSidebarLayout(props: SidebarLayoutProps): SidebarLayout {
  const sidebarSpan = clampSpan(props.sidebarSpan);
  const mainSpan = 12 - sidebarSpan;
  const isLeft = props.sidebarPosition === "left";
  return {
    gap: getSpacingFromValue(props.gap),
    gridTemplateColumns: buildGridTemplateColumnsFromCount({
      leftSpan: isLeft ? sidebarSpan : mainSpan,
      rightSpan: isLeft ? mainSpan : sidebarSpan,
    }),
    firstContent: isLeft ? props.sidebar : props.main,
    secondContent: isLeft ? props.main : props.sidebar,
  };
}

/** Creates the SidebarLayout Puck configuration for the dashboard editor. */
export function createSidebarLayoutConfig({
  i18n,
}: Readonly<{ i18n: I18n }>): AvaPageConfig["components"]["SidebarLayout"] {
  return {
    label: i18n._(msg`Sidebar layout`),
    fields: _createSidebarLayoutFields(i18n),
    defaultProps: {
      collapseAt: "md",
      gap: "lg",
      main: [],
      sidebar: [],
      sidebarPosition: "right",
      sidebarSpan: 4,
    },
    render: (props) => {
      const layout = _computeSidebarLayout(props);
      return (
        <>
          <Box
            display="grid"
            style={{
              gap: layout.gap,
              gridTemplateColumns: layout.gridTemplateColumns,
            }}
            visibleFrom={props.collapseAt}
          >
            <Stack gap="md">{renderSlot(layout.firstContent)}</Stack>
            <Stack gap="md">{renderSlot(layout.secondContent)}</Stack>
          </Box>
          <Stack gap="md" hiddenFrom={props.collapseAt}>
            {renderSlot(props.main)}
            {renderSlot(props.sidebar)}
          </Stack>
        </>
      );
    },
  };
}
