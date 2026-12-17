-- Verlauf: Original in voller Qualitaet im privaten Storage-Bucket,
-- in der Tabelle nur eine kleine Vorschau (WebP, Altbestand JPEG).
alter table public.image_gen_history
  add column if not exists thumb_data text,
  add column if not exists thumb_mime text,
  add column if not exists storage_path text;
alter table public.image_gen_history alter column image_data drop not null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('image-gen-originals', 'image-gen-originals', false, 26214400, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;
