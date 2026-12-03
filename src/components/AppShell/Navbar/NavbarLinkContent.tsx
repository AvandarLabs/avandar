import { Box, Flex, Group, Text } from "@mantine/core";
import css from "@/components/AppShell/Navbar/Navbar.module.css";
import type { NavbarLink } from "@/config/NavbarLinks/NavbarLinks";
import type { ReactNode } from "react";

type Props = {
  item: NavbarLink;
  isUtility: boolean;
};

/** Renders the icon and label pill inside a navbar link item. */
export function NavbarLinkContent({
  item: { link, icon },
  isUtility,
}: Readonly<Props>): ReactNode {
  const label = (
    <>
      <Box mr="xs">{icon}</Box>
      <Text span fw={500}>
        {link.label()}
      </Text>
    </>
  );

  return (
    <Flex
      px={isUtility ? "sm" : "xs"}
      py="xs"
      bdrs="md"
      align="center"
      className={css.navbarLinkPill}
    >
      {isUtility ? (
        <Group gap={0} wrap="nowrap">
          {label}
        </Group>
      ) : (
        label
      )}
    </Flex>
  );
}
