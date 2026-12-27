# Dashboard publish settings

The Share dialog lets an author choose which columns and rows each published
dashboard includes. A signed-out visitor queries the files for the current
public revision.

## Where the choices live

[`data_pages__publish_settings`](../../supabase/schemas/17.data_pages__publish_settings.sql)
has one row per dashboard. Its JSON has a format version and a `slices` map
keyed by dataset ID. The keys and values retain the spelling written by the
app. With no row, the app uses the default mode for each dataset.

The table policy requires both dashboard read access and dashboard edit
permission. Signed-in users with both can read, insert, or update the settings.
The settings row follows its dashboard when the dashboard is deleted.

[`PublishSettingsClient`](../../src/clients/dashboards/PublishSettingsClient/PublishSettingsClient.ts)
loads the row for Share. The publish action validates the choices and saves them
before staging the new snapshot. A save checks the row's last update timestamp.
When another author saves first, Share asks the current author to reopen the
dialog and review the choices.

## How publishing chooses the data

[`planPublishDatasets`](../../shared/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.ts)
uses the charts, filters, publish settings, and current dataset columns to plan
the files to publish. The default mode uses the columns the dashboard reads.
It uses all columns and explains that choice when the set of reads is uncertain
or a query selects every column. Whole dataset explicitly includes every column
and row. Custom selection uses the author's columns and row filters even when a
chart uses `SELECT *`. When a chart reads a column outside the selection,
the dialog shows a warning with the chart and dataset.

Publishing stops if the settings or required inputs are unreadable, a selected
column is unavailable, a custom selection has no columns, a row filter cannot
be applied, or a chart has no usable columns in the default mode. A public map
may use a limited dataset only when its reads can be verified within the
selection and the dataset has no row filters. The dialog explains each blocker
and identifies the affected dataset or map.

[`publishDashboard`](../../src/clients/dashboards/DashboardClient/publishDashboard.ts)
rechecks the plan at publish time. The snapshot builder uses the planned column
projection and row predicates to materialize parquet. The app uploads the
dataset and map files for a new revision, then commits the revision and
visibility on the dashboard.

## Try it locally

1. Import a small dataset with a county column and rows from several counties.
   Add a table chart to a dashboard using `SELECT *` from that dataset.
2. Open Share. Choose **Anyone with the link**. Under **Advanced options**,
   open the dataset, choose **Custom selection**, and keep only **County**. Add
   a row filter for County, enter one county name, and press Enter to confirm
   the value. Select **Publish publicly**.
3. Open the public link in a signed-out browser. The table shows the County
   column and rows for the chosen county. Reload the editor and reopen Share.
   The dataset still shows **Custom**. Select **Update & republish** and open
   the public link in a new signed-out browser to check the new revision.
4. Rename County on the dataset page. Reopen Share and check that it names
   the unavailable column and disables **Update & republish**.
