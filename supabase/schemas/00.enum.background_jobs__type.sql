/**
 * What a background job does. The job server runs each type with its own
 * handler.
 *
 * Enum values:
 *
 * `geocode_dataset` - Finds a location for each address in one dataset.
 */
create type public.background_jobs__type as enum('geocode_dataset');
