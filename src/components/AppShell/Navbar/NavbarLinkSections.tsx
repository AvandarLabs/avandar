import { Divider, Stack } from "@mantine/core";
import { NavbarLinkItem } from "@/components/AppShell/Navbar/NavbarLinkItem/NavbarLinkItem";
import type { NavbarLink } from "@/config/NavbarLinks/NavbarLinks";
import type { ReactNode } from "react";

type Props = {
  mainLinks: readonly NavbarLink[];
  utilityLinks: readonly NavbarLink[];
  isOnline: boolean;
};

/** Renders the main and utility navigation link stacks in the sidebar. */
export function NavbarLinkSections({
  mainLinks,
  utilityLinks,
  isOnline,
}: Readonly<Props>): ReactNode {
  return (
    <Stack gap="xs" justify="space-between" h="100%">
      <Stack flex={1} gap="xxs" pl="xs">
        {mainLinks.map((item) => {
          return (
            <NavbarLinkItem
              key={item.link.key}
              item={item}
              isOnline={isOnline}
            />
          );
        })}
      </Stack>
      <Divider />
      <Stack gap={0} pb="xs" pos="relative">
        {utilityLinks.map((item) => {
          return (
            <NavbarLinkItem
              key={item.link.key}
              item={item}
              isOnline={isOnline}
              isUtility
            />
          );
        })}
      </Stack>
    </Stack>
  );
}
