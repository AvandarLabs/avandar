import { useLingui } from "@lingui/react/macro";
import { Spotlight } from "@mantine/spotlight";
import { IconSearch } from "@tabler/icons-react";
import type {
  SpotlightActionData,
  SpotlightActionGroupData,
} from "@mantine/spotlight";
import type { ReactNode } from "react";

type Props = {
  actions: Array<SpotlightActionData | SpotlightActionGroupData>;
};

/** Global command palette overlay mounted inside the AppShell. */
/** Renders app shell spotlight. */
export function AppShellSpotlight({ actions }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <Spotlight
      highlightQuery
      actions={actions}
      nothingFound={t`Nothing found...`}
      searchProps={{
        leftSection: <IconSearch size={20} stroke={1.5} />,
        placeholder: t`Search...`,
      }}
    />
  );
}
