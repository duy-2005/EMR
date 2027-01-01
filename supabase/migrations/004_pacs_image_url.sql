-- EMR-HUP Migration 004: Add pacs_image_url column & pacs-images storage bucket

alter table public.patients
  add column if not exists pacs_image_url text;

-- Ensure public storage bucket for uploaded PACS images
insert into storage.buckets (id, name, public)
values ('pacs-images', 'pacs-images', true)
on conflict (id) do nothing;
