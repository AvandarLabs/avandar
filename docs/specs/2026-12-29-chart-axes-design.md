# Readable chart axes (AVA-864)

## Problem

Charts with default settings make simple data look wrong:

1. A count axis reads `24.00, 18.00, 12.00`, and a small count gets ticks at
   `0.5`.
2. With 18 long category names, only 5 are drawn and the last one touches or
   crosses the chart edge, so most bars cannot be identified.
3. Line charts draw a smooth curve between points, which suggests values that
   are not in the data.
4. A weekly time axis shows raw ISO dates (`2026-09-21`).

All charts in the Data Explorer, dashboards, chat result cards and plugin
charts built from a chart spec draw through `UiVizConfigRenderer` and the
renderers in `src/lib/ui/viz`, so one fix there reaches all of them.

## Goals

- Axis ticks show only the decimals they need. Whole-number data gets
  whole-number ticks.
- Every category label can be read or found by hovering. No label is clipped by
  the chart edge, and no two labels overlap.
- Lines and areas are straight unless someone chooses a smoother curve.
- Date axes read in the app's language, at the detail the data has.

## Non-goals

- Horizontal bars. The chart polish issue covers them.
- Settings for decimal places or date formats. AVA-1035 covers them.
- Dates on scatter and bubble axes. Their column pickers only offer numbers.
- Gaps for missing periods. The X axis stays one slot per row.
- Number separators. `formatNumber` keeps using the browser's language.
- Carrying a query's period (day, week, month) to the chart.

Nothing new is saved in a chart or dashboard, and the database does not change.

## Behavior

### Numbers

**Value axes** (the Y axis of bar, line, area and mixed charts, and both axes of
scatter and bubble charts):

| Data on the axis | Ticks |
| --- | --- |
| Every value is whole | Whole numbers only |
| Every value is whole, none negative, largest is 3 or less | One tick per whole number: a maximum of 2 gives `0, 1, 2` |
| Any fraction | Only the decimals each tick needs, with no trailing zeros: `0, 2.5, 5, 7.5, 10` |
| 1,000 or more | Short form, as today: `1.5K`, `2.3M` |
| 100% stacked bars or areas | Percentages: `0%, 25%, 50%, 75%, 100%` |

- "Every value" means every finite value of every series on that axis. Numeric
  text and big integers count as numbers.
- A tick interval that someone typed always wins, even a fractional one on whole
  data. Its ticks show the decimals that the interval and minimum need.
- A typed minimum or maximum that is not whole makes the axis fractional.
- Two different ticks never show the same text. On a narrow range far from zero,
  such as 10,000 to 10,010, ticks use the full number instead of the short form.

**Tooltips, pie labels and funnel labels** show whole numbers with no decimals.
Fractions keep today's rule: 2 decimals from 1 up to a million, 3 significant
digits below 1, and none from a million up. The data grid does not change,
because it already shows whole numbers this way.

### Category labels

This applies to the X axis of bar, line, area and mixed charts. The chart uses
the first layout that fits:

1. **Flat.** Every label on one line.
2. **Wrapped.** Every label flat, on up to 3 lines, broken only between words.
3. **Slanted.** Every label at 45 degrees.
4. **Slanted and shortened.** Labels that are still too long are shortened.
5. **Slanted, shortened and skipped.** When slanted labels would touch, every
   2nd, 3rd or Nth bar is labeled, evenly spaced from the first.

Rules that apply throughout:

- The label area is at most a third of the chart's height and never more than
  160px.
- A shortened label loses its end (`Sumarse como al…`). If that would make two
  different names in the chart read the same, every shortened label in that
  chart loses its middle instead (`Sumarse…Recibida`).
- Hovering a shortened label shows the full name in a tooltip. Hovering a bar or
  point shows its full name in the chart tooltip, as today. That is how a
  skipped label is found.
- The first and last labels always have room. Slanted labels near the left edge
  are shortened to the space they have.
- The layout follows the chart's real size. It accounts for the Y axis, a legend
  at the side and axis titles, and is worked out again on resize and once the
  app font has loaded.

**Dates and ordered numbers** stay flat. When crowded, labels are skipped evenly
instead of slanted, because a reader can fill in what lies between. Ordered
numbers are an X column whose values are all numbers that only go up or only go
down, such as a year column.

**The "X axis label rotation" setting** keeps its name and place:

- Empty means automatic, as above.
- Any number from -90 to 90 fixes the angle, for dates too. 0 means always flat.
- At a fixed angle, labels stay on one line and are still shortened or skipped
  so that none is clipped or overlaps.

Scatter and bubble charts keep today's handling of this setting.

### Curves

- Lines and areas are `linear` when no curve is saved, including in charts that
  mix them with bars.
- A saved curve is kept. Smooth, Natural and Step stay available.
- The Curve setting shows "Straight" as selected when nobody has chosen.
- Saved charts with no saved curve become straight. Dashboards whose data
  already stores `monotone` stay smooth.

### Dates

The detail level comes from the dates in the chart:

| All dates in the chart are | Detail | Label, English | Label, Spanish |
| --- | --- | --- | --- |
| January 1 at midnight | Year | `2026` | `2026` |
| The first of a month at midnight | Month | `Sep 2026` | `sept 2026` |
| At midnight | Day | `Sep 21` | `21 sept` |
| Anything else | Time | `Sep 21, 2:30 PM` | `21 sept, 14:30` |

- Day and time labels add the year when the dates span more than one calendar
  year: `Sep 21, 2026`.
- Weekly data is day detail, labeled with the first day of each week.
- A chart with only one distinct date shows that full date with its year, and
  the time if it has one. One date cannot reveal a year or month pattern.
- Tooltips always show the full date with its year, plus the time at time
  detail. Seconds appear in the tooltip when any value has them.
- The language is the one the app is shown in (`i18n.locale`), and `Intl` decides
  the order and abbreviations. Spanish therefore reads `21 sept`, not `21 sep`.
- The current time zone rules stay: values show the stored date and time, so
  nobody west of UTC sees the previous day. Text with a time and no zone is read
  and shown as local time.
- A value that cannot be read as a date shows its original text and does not
  affect the detail level. If no value can be read, all labels show their
  original text and are laid out as category names.

## Design

Each rule is a pure function that takes plain values, so unit tests cover it
without a browser. A small hook connects the layout rules to the live chart.

### Numbers

- **`areSeriesValuesWhole({ data, series })`** says whether every finite value
  is whole.
- **`makeValueAxisTickPropsFromExtent({ extent, areValuesWhole, axisStyle,
  scale })`** returns `tickFormatter`, `allowDecimals` and, for small counts,
  `tickCount`. `scale` is `"number"` or `"percent"`. It works out how many
  decimals to allow from the axis range, or from the typed interval and minimum.
- **`applyChartStyle`** takes those props for each value axis instead of its
  fixed formatter. The scatter and bubble charts drop their own copies.
- **`formatChartNumber`** shows whole numbers without decimals and loses its
  `compact` option, which only axes used.
- Every value axis now needs its range, so `doesAxisNeedValueExtent` is removed.
  Rows are already capped at 1,000 or fewer, so the extra scan is cheap.

### Category labels

```text
chart draws -> ChartGeometryObserver reports plot size
            -> useCategoryAxisLayout asks makeCategoryAxisLayoutFromLabels
            -> X axis gets height, interval, padding and CategoryAxisTick
```

- **`ChartGeometryObserver`** is a child of the chart that draws nothing. It
  reads the chart size and plot area through Recharts' public hooks
  (`useChartWidth`, `useChartHeight`, `usePlotArea`) and reports them. The plot
  width does not depend on the X axis height, so this settles without looping.
- **`makeCategoryAxisLayoutFromLabels`** is the pure layout decision. It takes
  the full labels, plot geometry, slot type, optional fixed angle, whether the
  labels are ordered, and a `measureText` function. It returns the angle, which
  labels to draw, the lines of text for each, the axis height and the end
  padding.
  - Slot type is `band` when the chart has any bar series, else `point`. These
    match how Recharts places the ticks.
- **`shortenLabels`** applies the end or middle rule to a set of labels, each
  with its own maximum width.
- **`measureLabelWidth`** measures text on a canvas in the chart's own font.
  Without a canvas it estimates from the text length.
- **`CategoryAxisTick`** draws one label, wrapped or rotated, in the configured
  tick color. A shortened label is wrapped in a Mantine `Tooltip`.
- **`useCategoryAxisLayout`** holds the measured geometry, remeasures when fonts
  finish loading, and returns the X axis props and the observer element.

`BarChart`, `LineChart`, `AreaChart` and `renderXYComposite` all use this hook.
Until the first measurement arrives, the axis uses the library's default flat
labels. The measurement runs before the browser paints, so nobody sees a jump.

`makeTickRotationFromAngle` stays for scatter and bubble charts only.

### Curves

- `DEFAULT_CURVE_TYPE = "linear"` lives beside `CurveType` in
  `shared/models/vizs/CurveType.ts`. The line, area and mixed renderers use it.
- The segmented control spec gains an optional `defaultValue`, which
  `ChoiceControl` shows when nothing is saved. The line and area Curve settings
  set it. Showing a default never saves it.

### Dates

- **`getDateGranularityFromValues(values)`** returns `"year"`, `"month"`,
  `"day"`, `"time"`, or `undefined` when no value is a date.
- **`makeDateAxisFormattersFromValues({ values, locale })`** returns the tick
  and tooltip formatters.
- **`useDateAxisFormatters`** takes the data and reads the locale from Lingui.
- The time zone choice inside `formatQueryResultDate` becomes a shared helper,
  so charts and the data grid cannot disagree.
- The chart props `dateFormat` and `timezone` are removed from `XYChartProps`.
  No caller passes them, and a fixed pattern cannot follow a locale.

### Documentation

Sections 2.2 to 2.4 of `docs/dashboards-and-visualizations-inventory.md` and
the curve comments in `shared/models/vizs/series.types.ts` describe the old
rules and are updated. The PR that implements this moves this spec to
`docs/archive/`.

## Edge cases

| Case | Result |
| --- | --- |
| Every value is 0 | Ticks `0, 1` |
| No numeric values | The library's default ticks |
| Whole data, negative values | Whole ticks chosen by the library |
| A single category | One label, centered on its bar or point |
| Repeated category names | Each is labeled. They count as one name in the "read the same" check |
| Blank category | A blank label, as today |
| One very long word | It cannot wrap, so the chart goes on to slanting |
| Hidden X axis | No layout work, no tooltip |
| 200 bars in a chat card | Slanted labels, skipped evenly |
| Line chart over 500 points | It is sampled first, and detail comes from the sampled dates |

## Risks

- **Existing charts change appearance.** This is intended. Dashboards, chat
  cards and the epidemiology plugin's epicurve get new labels, and charts with
  no saved curve become straight.
- **Date detail is inferred.** Daily data that happens to contain only the first
  of each month reads as months. The tooltip still shows the exact date.
- **Unit tests cannot prove that real text fits.** The browser check below
  covers this.

## Testing

**Unit tests**, written first:

- Each pure function against the tables above, including both cut styles, every
  layout step, each date detail level in English and Spanish, and a viewer west
  of UTC.
- A layout invariant across label counts (1 to 500), widths, heights, slot types
  and fixed angles: no drawn label leaves the chart and no two overlap.
- Renderer tests that the right props reach Mantine and Recharts, and that the
  Curve setting shows "Straight" when unset without saving it.
- Tests that pin `24.00`-style output are updated to the new rule.

**Browser check**, headless, with screenshots in `.temp/ava-864-chart-axes/`:

- The real `UiVizConfigRenderer` with the issue's data at Data Explorer,
  dashboard and chat card sizes, in English and Spanish.
- Bar, line, area and mixed charts, with a legend at the top and at the right,
  5, 18 and 200 categories, and fixed angles 0, 45 and -90.
- A script reads every label's box and fails on any clipping or overlap. It also
  hovers a shortened label and checks for the full name.
- One pass through the real Data Explorer to confirm the wiring.

## Acceptance criteria

| Criterion | Covered by |
| --- | --- |
| Axis ticks use as many decimals as the data needs, and counts are whole | Behavior, Numbers |
| Category labels rotate or shorten with a tooltip, and none is clipped | Behavior, Category labels |
| Lines default to straight, and smoothing is opt-in | Behavior, Curves |
| Date and timestamp axes format by granularity and locale | Behavior, Dates |

## Decisions

Pablo answered every question. No reasons were given beyond the choices, except
where noted.

| ID and scope | Question and options | Recommended and why | User chose | Rejected alternatives | Followed recommendation? | Rationale and impact |
| --- | --- | --- | --- | --- | --- | --- |
| A1, category labels | What happens when names do not fit? (1) Flat, then wrapped to 3 lines, then slanted 45 degrees, then shortened with hover. (2) The same without wrapping. (3) Always flat and shortened | 1. Wrapping reads best with a few long names, slanting with many | 1 | 2, 3 | Yes | Unstated. Adds a wrapped layout step |
| A2, number scope | How far does the decimals rule reach? (1) Axes, tooltips, pie and funnel. (2) Axes only. (3) Axes and tooltips | 1. One shared formatter keeps a chart consistent | 1 | 2, 3 | Yes | Unstated. Pablo also asked for a follow-up so people can configure decimals and date formats everywhere: AVA-1035, out of scope here |
| A3, area curves | Do area charts also default to straight? (1) Yes, lines and areas. (2) Lines only | 1. A smoothed area suggests the same in-between values | 1 | 2 | Yes | Unstated. Saved area charts with no saved curve change |
| A4, date detail | How do date labels pick a format? (1) Infer from the dates, and leave the year off days within one year. (2) Infer, and always show the year. (3) Carry the period from the query, and infer when unknown | 1. Covers every chart and stays in the chart code | 1 | 2, 3 | Yes | Unstated. No query, chat or dashboard changes |
| B1, shortening | Which part of a long name is dropped? (1) The end, or the middle when two names would read the same. (2) Always the end. (3) Always the middle | 1. The end is familiar, but leaves identical labels in the issue's data | 1 | 2, 3 | Yes | Unstated. The choice applies to the whole chart |
| B2, too many bars | What if labels can never all fit? (1) Label every Nth. (2) Draw all and overlap. (3) Hide all | 1. It stays readable and shows position | 1 | 2, 3 | Yes | Unstated |
| B3, rotation setting | What does the setting mean now? (1) Empty is automatic, and fixed angles still shorten and skip. (2) Empty is automatic, and fixed angles behave as before | 1. "No label is clipped" then holds for every chart | 1 | 2 | Yes | Unstated. Saved charts with a fixed angle may get shorter labels |
| B4, design approval | Approve the presented design? (1) Approve. (2) Approve with changes. (3) Discuss first | 1. It covers all four criteria with no new saved settings | 1 | 2, 3 | Yes | Unstated |
| C1, spec approval | Approve this written spec? (1) Approve as written. (2) Approve with changes. (3) Discuss first | 1. It covers all four criteria and matches the approved design | 1 | 2, 3 | Yes | Unstated. Includes the three details below |

### Details settled while writing

These were not separate questions. The spec review (C1) listed them, and Pablo
approved the spec as written:

- Ordered numbers on the X axis, such as years, are treated like dates.
- The label area also has a fixed 160px limit, which is today's limit.
- The unused `dateFormat` and `timezone` chart props are removed.
