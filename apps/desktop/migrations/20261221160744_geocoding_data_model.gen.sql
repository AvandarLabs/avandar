-- Generated from supabase/migrations/20261221160744_geocoding_data_model.sql by
-- apps/desktop/scripts/gen-sqlite-migrations/. Do not edit by hand
-- unless the matching `needs hand-edit` warning calls for it.
-- Schema-shape statements emitted: 10
-- Statements dropped (RLS/funcs/triggers/data/etc.): 96
-- FK constraints dropped (target not synced to SQLite): 0
-- Statements needing hand-edit (ADD CONSTRAINT, ALTER COLUMN): 19
CREATE TABLE "datasets__geocoded_addresses" ("id" UUID NOT NULL, "workspace_id" UUID NOT NULL, "dataset_id" UUID NOT NULL, "address_key" TEXT NOT NULL, "address_text" TEXT NOT NULL, "status" datasets__geocoded_addresses__status NOT NULL, "latitude" REAL, "longitude" REAL, "precision" datasets__geocoded_addresses__precision, "matched_level" INTEGER, "matched_label" TEXT, "confidence" REAL, "source" datasets__geocoded_addresses__source NOT NULL, "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE "datasets__geocoding_bindings" ("id" UUID NOT NULL, "workspace_id" UUID NOT NULL, "dataset_id" UUID NOT NULL, "address_column_ids" TEXT NOT NULL, "country_code" TEXT NOT NULL, "language" TEXT NOT NULL, "latitude_column_id" UUID NOT NULL, "longitude_column_id" UUID NOT NULL, "match_column_id" UUID NOT NULL, "consented_by" UUID NOT NULL, "consented_at" TIMESTAMPTZ NOT NULL, "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE UNIQUE INDEX dataset_columns__id_dataset_id_key ON dataset_columns(id, dataset_id);

CREATE UNIQUE INDEX datasets__geocoded_addresses__dataset_id_address_key_key ON datasets__geocoded_addresses(dataset_id, address_key);

CREATE UNIQUE INDEX datasets__geocoded_addresses_pkey ON datasets__geocoded_addresses(id);

CREATE UNIQUE INDEX datasets__geocoding_bindings_dataset_id_key ON datasets__geocoding_bindings(dataset_id);

CREATE UNIQUE INDEX datasets__geocoding_bindings_pkey ON datasets__geocoding_bindings(id);

CREATE INDEX idx_datasets__geocoding_bindings__latitude_column_id ON datasets__geocoding_bindings(latitude_column_id);

CREATE INDEX idx_datasets__geocoding_bindings__longitude_column_id ON datasets__geocoding_bindings(longitude_column_id);

CREATE INDEX idx_datasets__geocoding_bindings__match_column_id ON datasets__geocoding_bindings(match_column_id);
