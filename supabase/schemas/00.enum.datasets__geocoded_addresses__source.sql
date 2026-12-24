/**
 * Who placed a found location.
 *
 * Enum values:
 *
 * `provider` - The lookup service, through a server run.
 *
 * `manual` - An editor of the dataset, by hand. A lookup never overwrites it.
 *
 * Note: Keep new values at the end. Moving one is not a rename, it forces a
 * full rebuild of the type and a rewrite of every column using it.
 */
create type public.datasets__geocoded_addresses__source as enum('provider', 'manual');
