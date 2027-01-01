/**
 * What a page was started as. The label is used in lists and filtering.
 * Any page can hold anything, whatever its type.
 *
 * Enum values:
 *
 * blank: not started from another template.
 *
 * dashboard: numbers and charts. Also every page that existed before pages had
 * types.
 *
 * article: an article or a blog post.
 *
 * wrapup: a look back at a year.
 *
 * donor_report: what a gift did, for the person who gave it.
 */
create type public.data_page_type as enum(
  'blank',
  'dashboard',
  'article',
  'wrapup',
  'donor_report'
);
