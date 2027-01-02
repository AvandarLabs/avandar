import { Link } from "@avandar/ui";
import { Box } from "@mantine/core";
import { NavbarLinkContent } from "@/components/AppShell/Navbar/NavbarLinkContent";
import { OfflineGated } from "@/components/offline/OfflineGated/OfflineGated";
import { isAppLinkAvailableOffline } from "@/lib/offline/isAppLinkAvailableOffline/isAppLinkAvailableOffline";
import css from "@/components/AppShell/Navbar/Navbar.module.css";
import type { NavbarLink } from "@/config/NavbarLinks/NavbarLinks";

type Props = {
  item: NavbarLink;
  isOnline: boolean;
  isUtility?: boolean;
};

/** Renders one navbar destination with offline gating when required. */
export function NavbarLinkItem({
  item,
  isOnline,
  isUtility = false,
}: Props): JSX.Element {
  const { link } = item;
  const isOfflineBlocked = !isOnline && !isAppLinkAvailableOffline(link);
  const linkContent = <NavbarLinkContent item={item} isUtility={isUtility} />;

  if (isOfflineBlocked) {
    return (
      <OfflineGated isBlocked>
        <Box component="span" display="block" w="100%">
          {linkContent}
        </Box>
      </OfflineGated>
    );
  }

  return (
    <Link
      to={link.to}
      underline="never"
      params={link.params}
      className={css.navbarLink}
      py={isUtility ? "xxs" : undefined}
      pl={isUtility ? "xs" : undefined}
      pr={isUtility ? "sm" : undefined}
      size="sm"
      activeOptions={
        link.to === "/$workspaceSlug" ? { exact: true } : undefined
      }
    >
      {linkContent}
    </Link>
  );
}
