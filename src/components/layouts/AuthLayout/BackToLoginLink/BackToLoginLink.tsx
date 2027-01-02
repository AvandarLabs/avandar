import { Link } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Box, Center } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import css from "./BackToLoginLink.module.css";

/** Renders back to login link. */
export function BackToLoginLink(): JSX.Element {
  return (
    <Link c="dimmed" to="/signin" size="sm">
      <Center inline className={css.backToLogin}>
        <IconArrowLeft size={12} stroke={1.5} />
        <Box ml="xxs">
          <Trans>Back to the login page</Trans>
        </Box>
      </Center>
    </Link>
  );
}
