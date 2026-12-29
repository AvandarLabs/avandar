import { Tabs, VisuallyHidden } from "@mantine/core";
import { useState, type ReactNode } from "react";
import { AtlasChromeProvider } from "../AtlasChromeProvider";
import css from "./AtlasPanelTabs.module.css";

/** Which panel of an Atlas modal's right column is open. */
export type AtlasPanelTab = "details" | "tokens";

type Props = Readonly<{
  tab: AtlasPanelTab;
  onTabChange: (tab: AtlasPanelTab) => void;
  details: ReactNode;
  /** The Design tokens panel, or undefined when the item cannot be themed. */
  tokens?: ReactNode;
  /** Active error count shown as a red badge on the Design tokens tab. */
  tokenIssueCount?: number;
}>;

function _TokensTabLabel(
  props: Readonly<{ tokenIssueCount: number }>,
): ReactNode {
  const { tokenIssueCount } = props;
  const issueWord = tokenIssueCount === 1 ? "issue" : "issues";
  return (
    <span className={css.atlasPanelTabsTabContent}>
      <span>{"Design tokens"}</span>
      {tokenIssueCount > 0 ? (
        <span
          className={css.atlasPanelTabsBadge}
          data-tokens-error-badge="true"
          data-tokens-error-count={String(tokenIssueCount)}
        >
          {tokenIssueCount}
          <VisuallyHidden>{` ${issueWord}`}</VisuallyHidden>
        </span>
      ) : null}
    </span>
  );
}

/**
 * The right column of an Atlas preview modal: Details, and Design tokens
 * when the item can be themed. The tokens panel mounts on its first visit
 * and both panels stay mounted, so a running export keeps its status.
 */
export function AtlasPanelTabs({
  tab,
  onTabChange,
  details,
  tokens,
  tokenIssueCount = 0,
}: Props): ReactNode {
  const [hasVisitedTokens, setVisitedTokens] = useState(tab === "tokens");
  if (!tokens) {
    return <>{details}</>;
  }
  return (
    <AtlasChromeProvider>
      <Tabs
        value={tab}
        onChange={(nextTab) => {
          const chosen: AtlasPanelTab =
            nextTab === "tokens" ? "tokens" : "details";
          if (chosen === "tokens") {
            setVisitedTokens(true);
          }
          onTabChange(chosen);
        }}
        classNames={{
          root: css.atlasPanelTabsRoot,
          list: css.atlasPanelTabsList,
          tab: css.atlasPanelTabsTab,
          panel: css.atlasPanelTabsPanel,
        }}
      >
        <Tabs.List grow aria-label="Preview panels">
          <Tabs.Tab value="details">{"Details"}</Tabs.Tab>
          <Tabs.Tab value="tokens">
            <_TokensTabLabel tokenIssueCount={tokenIssueCount} />
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="details">{details}</Tabs.Panel>
        <Tabs.Panel value="tokens">
          {hasVisitedTokens || tab === "tokens" ? tokens : null}
        </Tabs.Panel>
      </Tabs>
    </AtlasChromeProvider>
  );
}
