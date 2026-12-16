import { Paper } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { useEffect, useMemo } from "react";
import { useFilterPBlockAnalytics } from "@/views/DashboardApp/AvaPage/pblocks/FilterPBlock/useFilterPBlockAnalytics";
import { DashboardFilterStateManager } from "@/views/DashboardApp/DashboardFilterStateManager/DashboardFilterStateManager";
import { FilterPBlockInput } from "./FilterPBlockInput";
import type { WithPuckProps } from "@puckeditor/core";
import type { ReactElement } from "react";

/** Public type for filter p block mode. */
export type FilterPBlockMode = "select_single" | "select_multi" | "contains";

/** Inputs accepted by props. */
export type Props = {
  /** Stable id used by the filter state manager. */
  filterId: string;
  /** Display label shown above the input. */
  label: string;
  /** SQL column name the filter targets. */
  columnName: string;
  /** Filter behaviour. */
  mode: FilterPBlockMode;
  /**
   * Comma-separated list of allowed values. Required for `select_single` and
   * `select_multi` modes. Empty string means "no constraint" (the input shows
   * a hint).
   */
  optionsRaw: string;
  /** Optional default value. JSON array for multi-select; string otherwise. */
  defaultValue: string;
};

function _parseOptions(raw: string): readonly string[] {
  return raw
    .split(",")
    .map((s) => {
      return s.trim();
    })
    .filter((s) => {
      return s.length > 0;
    });
}

function _parseDefaultMulti(raw: string): readonly string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((p): p is string => {
        return typeof p === "string";
      });
    }
  } catch {
    // fall through
  }
  return _parseOptions(raw);
}

function useRegisterDashboardFilter(props: WithPuckProps<Props>): void {
  const { filterId, columnName, label, mode, defaultValue } = props;
  const dispatch = DashboardFilterStateManager.useDispatch();
  const operator: "equals" | "in" | "contains" =
    mode === "select_multi"
      ? "in"
      : mode === "contains"
        ? "contains"
        : "equals";
  const initialValue = useMemo(() => {
    if (mode === "select_multi") {
      return _parseDefaultMulti(defaultValue);
    }
    return defaultValue.length > 0 ? defaultValue : undefined;
  }, [mode, defaultValue]);

  // Register the filter on mount / config change so the rest of the page
  // knows it exists. Unregister on unmount.
  useEffect(
    function registerDashboardFilter() {
      if (!filterId || !columnName || !label) {
        return;
      }
      dispatch.registerFilter({
        filterId,
        columnName,
        label,
        operator,
        value: initialValue,
      });
      return () => {
        dispatch.unregisterFilter(filterId);
      };
    },
    [filterId, columnName, label, operator, initialValue, dispatch],
  );
}

type FilterEntry = NonNullable<
  ReturnType<typeof DashboardFilterStateManager.useState>["filtersById"][string]
>;

type FilterPBlockHandlers = {
  value: FilterEntry["value"];
  options: readonly string[];
  onSelectMulti: (value: string[]) => void;
  onContainsChange: (value: string) => void;
  onSelectSingle: (value: string | null) => void;
};

function useFilterPBlockHandlers(
  props: WithPuckProps<Props>,
): FilterPBlockHandlers {
  const dispatch = DashboardFilterStateManager.useDispatch();
  const { filtersById } = DashboardFilterStateManager.useState();
  const { logFilterChanged, scheduleContainsAnalytics } =
    useFilterPBlockAnalytics({
      filterId: props.filterId,
      mode: props.mode,
      puck: props.puck,
    });
  useRegisterDashboardFilter(props);
  const options = useMemo(() => {
    return _parseOptions(props.optionsRaw);
  }, [props.optionsRaw]);
  return {
    value: props.filterId ? filtersById[props.filterId]?.value : undefined,
    options,
    onSelectMulti: (value: string[]) => {
      dispatch.setFilterValue({ filterId: props.filterId, value });
      logFilterChanged(value.length === 0);
    },
    onContainsChange: (value: string) => {
      dispatch.setFilterValue({ filterId: props.filterId, value });
      scheduleContainsAnalytics(value);
    },
    onSelectSingle: (value: string | null) => {
      dispatch.setFilterValue({
        filterId: props.filterId,
        value: value ?? undefined,
      });
      logFilterChanged(value === null);
    },
  };
}

/** Renders an interactive dashboard filter block. */
export function FilterPBlock(props: WithPuckProps<Props>): ReactElement {
  const { filterId, label, columnName, mode } = props;
  const handlers = useFilterPBlockHandlers(props);

  if (!filterId || !columnName || !label) {
    return (
      <Paper withBorder p="md">
        <Text c="dimmed" fz="sm">
          <Trans>
            Configure this filter: set its id, label, and column name in the
            side panel.
          </Trans>
        </Text>
      </Paper>
    );
  }

  return (
    <Paper withBorder p="md">
      <Stack gap={6}>
        <Text size="sm" fw={600} c="neutral.9">
          {label}
        </Text>
        <FilterPBlockInput
          mode={mode}
          options={handlers.options}
          value={handlers.value}
          onSelectMulti={handlers.onSelectMulti}
          onContainsChange={handlers.onContainsChange}
          onSelectSingle={handlers.onSelectSingle}
        />
      </Stack>
    </Paper>
  );
}
