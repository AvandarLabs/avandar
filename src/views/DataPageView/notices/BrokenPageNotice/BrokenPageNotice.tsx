import { Link } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { SUPPORT_EMAIL } from "$/config/GlobalAppConfig";
import { AppSlateEmptyState } from "@/components/AppSlateEmptyState/AppSlateEmptyState";
import css from "./BrokenPageNotice.module.css";
import type { ReactNode } from "react";

type Props = { name?: string; workspaceSlug?: string };

/**
 * Names an unreadable page and gives its author the support and return paths.
 */
export function BrokenPageNotice({
  name,
  workspaceSlug,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <AppSlateEmptyState
      className={css.brokenPageNotice}
      title={name ? t`We can't open ${name}` : t`We can't open this page`}
      message={t`The page is damaged. Nothing was changed. Email ${SUPPORT_EMAIL}, and tell them the name of the page.`}
      action={
        workspaceSlug ? (
          <Link
            to="/$workspaceSlug/dashboards"
            params={{ workspaceSlug }}
          >{t`Back to dashboards`}</Link>
        ) : null
      }
    />
  );
}
