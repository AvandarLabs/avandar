import { useLingui } from "@lingui/react/macro";
import { SegmentedControl, Tooltip, VisuallyHidden } from "@mantine/core";
import { IconDeviceMobile, IconEye, IconPencil } from "@tabler/icons-react";
import classes from "./PageView.module.css";
import { usePageViewArea } from "./PageViewContext";
import type { PageView } from "./PageViewContext";
import type { ReactNode } from "react";

function useViewOptions() {
  const { t } = useLingui();
  return [
    {
      value: "edit",
      name: t`Edit`,
      announcement: t`Editing`,
      Icon: IconPencil,
    },
    {
      value: "reader",
      name: t`Reader`,
      announcement: t`Reader view`,
      Icon: IconEye,
    },
    {
      value: "phone",
      name: t`Phone`,
      announcement: t`Phone view`,
      Icon: IconDeviceMobile,
    },
  ] as const;
}

/** Lets an author switch between editing and the two reading views. */
export function PageViewSwitch(): ReactNode {
  const { t } = useLingui();
  const options = useViewOptions();
  const { view, setView, phone } = usePageViewArea();
  if (phone) {
    return null;
  }
  return (
    <>
      <VisuallyHidden role="status">
        {
          options.find((option) => {
            return option.value === view;
          })?.announcement
        }
      </VisuallyHidden>
      <SegmentedControl
        aria-label={t`Page view`}
        value={view}
        transitionDuration={0}
        onChange={(value) => {
          setView(value as PageView);
        }}
        data={options.map(({ value, name, Icon }) => {
          return {
            value,
            label: (
              <Tooltip label={name}>
                <span className={classes.switchLabel}>
                  <Icon size={16} aria-hidden />
                  <span className={classes.switchName}>{name}</span>
                </span>
              </Tooltip>
            ),
          };
        })}
      />
    </>
  );
}
