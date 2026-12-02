import { Group } from "@mantine/core";
import css from "@/components/layouts/AppView/AppViewHeader/AppViewHeader.module.css";
import type { ReactNode } from "react";

type Props = {
  title: ReactNode;
  titleAccessory?: ReactNode;
  actions?: ReactNode;
};

/** Renders the title, accessory, and actions band of an app view header. */
export function AppViewHeaderTitleRow({
  title,
  titleAccessory,
  actions,
}: Readonly<Props>): ReactNode {
  return (
    <Group
      gap="sm"
      wrap="nowrap"
      align="center"
      className={css.appViewHeaderTitleRow}
    >
      {typeof title === "string" ? (
        <h3 className={css.appViewHeaderTitle}>{title}</h3>
      ) : (
        // An inline-editable title renders a paragraph in display mode and
        // an input in edit mode, neither of which may sit inside a heading
        // element. The ARIA role gives assistive tech the same structure
        // without the invalid nesting.
        <div role="heading" aria-level={3} className={css.appViewHeaderTitle}>
          {title}
        </div>
      )}
      {titleAccessory ? (
        <div className={css.appViewHeaderTitleAccessory}>{titleAccessory}</div>
      ) : null}
      {actions ? (
        <Group gap="xs" wrap="nowrap" className={css.appViewHeaderActions}>
          {actions}
        </Group>
      ) : null}
    </Group>
  );
}
