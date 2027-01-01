import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";

/** The draft picture bucket client used for file operations. */
export type PictureBucket = ReturnType<AvaSupabaseDBClient["storage"]["from"]>;

/** Opens the draft picture bucket with Storage errors set to throw. */
export function getDataPagePictureBucket(): PictureBucket {
  return AvaSupabase.db().storage.from(DataPagePictures.BUCKET).throwOnError();
}
