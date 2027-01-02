import { Box, Flex, Group, Text } from "@mantine/core";
import { IconChevronDown } from "@tabler/icons-react";
import { APP_NAME } from "$/config/GlobalAppConfig";
import { Logo } from "@/components/AppShell/Logo";
import navbarCss from "@/components/AppShell/Navbar/Navbar.module.css";
import css from "./NavbarWorkspaceMenuPill.module.css";
import type { ReactNode } from "react";

type Props = {
  title?: string;
};

/** Renders the clickable workspace pill inside the navbar menu target. */
export function NavbarWorkspaceMenuPill({ title }: Readonly<Props>): ReactNode {
  return (
    <Flex
      px="xs"
      py="xxs"
      bdrs="md"
      align="center"
      className={navbarCss.navbarLinkPill}
      w="100%"
    >
      <Group
        gap="xs"
        wrap="nowrap"
        align="center"
        justify="space-between"
        flex={1}
        miw={0}
      >
        <Group gap="xs" wrap="nowrap" align="center" flex={1} miw={0}>
          <Box className={css.workspaceMenuLogo}>
            <Logo size="small" />
          </Box>
          <Text
            className={css.workspaceMenuTitle}
            flex={1}
            miw={0}
            size="sm"
            truncate
          >
            {title ?? APP_NAME}
          </Text>
        </Group>
        <IconChevronDown size={18} className={css.workspaceMenuChevron} />
      </Group>
    </Flex>
  );
}
