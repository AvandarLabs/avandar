drop trigger if exists tr__objects__guard_draft_picture_delete on storage.objects;

-- Keep pictures named in the current draft out of the Storage delete result.
create trigger tr__objects__guard_draft_picture_delete
before delete on storage.objects for each row
when (old.bucket_id = 'data-page-pictures')
execute function private.data_pages__guard_draft_picture_delete ();
