import { Link } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { DataAgentFeature } from "@/lib/agent/dataAgent/browser/DataAgentFeature";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { ReactNode } from "react";

type Props = {
  app: ChatPageContext.ChatApp;
  workspaceSlug: string;
};

/** Context-specific instructional paragraph for `ChatEmptyState`. */
export function ChatEmptyStateDescription({
  app,
  workspaceSlug,
}: Readonly<Props>): ReactNode {
  const dataExplorerLink = AppLinks.dataExplorer(workspaceSlug);

  return (
    <Text size="sm" c="neutral.6" lh={1.55}>
      {app === "data-explorer" ? (
        <Trans>
          Type a question and I will generate the SQL and run it for you.
        </Trans>
      ) : app === "dashboards" ? (
        <Trans>
          Ask me to add a chart to this dashboard. I will pick a viz type, write
          the SQL, and drop a block onto the page.
        </Trans>
      ) : app === "case-manager" ? (
        <Trans>
          I will propose case types from your dataset names and columns. Pick
          from the options or tell me what to create.
        </Trans>
      ) : DataAgentFeature.isEnabled() ? (
        <Trans>
          Ask a question about your data. Type @ to point me at a dashboard,
          dataset, or map.
        </Trans>
      ) : (
        <Trans>
          Chat is enabled in the Data Explorer and Dashboards.{" "}
          <Link
            to={dataExplorerLink.to}
            params={dataExplorerLink.params}
            c="primary"
            td="underline"
            fz="inherit"
            lh="inherit"
          >
            Open Data Explorer
          </Link>
          .
        </Trans>
      )}
    </Text>
  );
}
