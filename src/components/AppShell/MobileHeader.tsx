import { Burger, Group, Title } from "@mantine/core";
import { APP_NAME } from "$/config/GlobalAppConfig";
import css from "@/components/AppShell/AppShell.module.css";
import { Logo } from "@/components/AppShell/Logo";

type Props = {
  isMobileNavbarOpened: boolean;
  onToggleMobileNavbar: () => void;
  title?: string;
};

/** Renders mobile header. */
export function MobileHeader({
  title,
  isMobileNavbarOpened,
  onToggleMobileNavbar,
}: Props): JSX.Element {
  return (
    <Group h="100%" px="md" className={css.mobileHeader} gap="sm">
      <Burger
        color="white"
        opened={isMobileNavbarOpened}
        onClick={onToggleMobileNavbar}
        size="sm"
        hiddenFrom="sm"
      />
      <Group gap="xxs">
        <Logo size="small" />
        <Title order={2} size="md" textWrap="nowrap" fw={500} c="white">
          {title ?? APP_NAME}
        </Title>
      </Group>
    </Group>
  );
}
