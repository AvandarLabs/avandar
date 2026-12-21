import { useLingui } from "@lingui/react/macro";
import { useMemo } from "react";
import { array, looseObject, object, string } from "zod";
import type { ZodString } from "zod";

function _createRequiredKeySchema({
  missingMessage,
  invalidMessage,
}: {
  missingMessage: string;
  invalidMessage: string;
}): ZodString {
  return string({
    error: (issue) => {
      return issue.input === undefined ? missingMessage : invalidMessage;
    },
  }).min(1, { error: missingMessage });
}

type VizConfigSchemaMessages = {
  xAxisMissing: string;
  xAxisInvalid: string;
  nameMissing: string;
  nameInvalid: string;
  valueMissing: string;
  valueInvalid: string;
  seriesEmpty: string;
  scatterEmpty: string;
  bubbleEmpty: string;
};

function _buildKeySchemas(messages: Readonly<VizConfigSchemaMessages>) {
  return {
    XAxisKeySchema: _createRequiredKeySchema({
      missingMessage: messages.xAxisMissing,
      invalidMessage: messages.xAxisInvalid,
    }),
    NameKeySchema: _createRequiredKeySchema({
      missingMessage: messages.nameMissing,
      invalidMessage: messages.nameInvalid,
    }),
    ValueKeySchema: _createRequiredKeySchema({
      missingMessage: messages.valueMissing,
      invalidMessage: messages.valueInvalid,
    }),
    SeriesArraySchema: array(looseObject({ key: string().min(1) })).min(1, {
      error: messages.seriesEmpty,
    }),
  };
}

function _buildVizConfigSchemas(messages: Readonly<VizConfigSchemaMessages>) {
  const { XAxisKeySchema, NameKeySchema, ValueKeySchema, SeriesArraySchema } =
    _buildKeySchemas(messages);

  return {
    XYSeriesConfigSchema: object({
      xAxisKey: XAxisKeySchema,
      series: SeriesArraySchema,
    }),
    ScatterPlotConfigSchema: object({
      // `looseObject` so per-series `label` / `color` survive the parse.
      series: array(
        looseObject({ key: string().min(1), xKey: string().min(1) }),
      ).min(1, { error: messages.scatterEmpty }),
    }),
    PieChartConfigSchema: object({
      nameKey: NameKeySchema,
      valueKey: ValueKeySchema,
    }),
    FunnelChartConfigSchema: object({
      nameKey: NameKeySchema,
      valueKey: ValueKeySchema,
    }),
    RadarChartConfigSchema: object({
      nameKey: NameKeySchema,
      series: SeriesArraySchema,
    }),
    BubbleChartConfigSchema: object({
      series: array(
        looseObject({
          key: string().min(1),
          xKey: string().min(1),
          sizeKey: string().min(1),
        }),
      ).min(1, { error: messages.bubbleEmpty }),
    }),
  };
}

/**
 * Builds the Zod schemas `UiVizConfigRenderer` uses to check each chart
 * type's `UiVizConfig` before rendering it, rebuilt on locale change.
 */
export function useVizConfigSchemas(): ReturnType<
  typeof _buildVizConfigSchemas
> {
  // Hook-bound `t` keeps this React path subscribed to locale changes.
  const { t } = useLingui();
  return useMemo(() => {
    return _buildVizConfigSchemas({
      xAxisMissing: t`You haven't chosen an X axis`,
      xAxisInvalid: t`Invalid X axis selected`,
      nameMissing: t`You haven't chosen a name column`,
      nameInvalid: t`Invalid name column selected`,
      valueMissing: t`You haven't chosen a value column`,
      valueInvalid: t`Invalid value column selected`,
      seriesEmpty: t`You haven't added any series`,
      scatterEmpty: t`Add at least one X / Y series`,
      bubbleEmpty: t`Add at least one X / Y / Size series`,
    });
  }, [t]);
}
