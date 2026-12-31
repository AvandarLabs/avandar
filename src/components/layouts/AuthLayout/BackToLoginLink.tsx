import { Link } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Box, Center } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import { useDesktopAuthorizePath } from "@/lib/auth/useDesktopAuthorizePath";

/**
 * Leads from another auth page back to the sign-in page, for example from the
 * password reset form. A sign-in that began in the desktop app goes along.
 */
export function BackToLoginLink(): JSX.Element {
  const desktopAuthorizePath = useDesktopAuthorizePath();

  return (
    <Link
      c="dimmed"
      to="/signin"
      search={{ redirect: desktopAuthorizePath }}
      size="sm"
    >
      <Center inline className="transition-colors hover:text-neutral-600">
        <IconArrowLeft size={12} stroke={1.5} />
        <Box ml="xxs">
          <Trans>Back to the login page</Trans>
        </Box>
      </Center>
    </Link>
  );
}
