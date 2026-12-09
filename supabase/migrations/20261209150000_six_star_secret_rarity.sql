-- Link Vault V4 Phase 8: six-star Secret rarity.
-- Additive constraint update; existing ratings 1-5 remain unchanged.

begin;

alter table public.links
  drop constraint if exists links_rating_range;

alter table public.links
  add constraint links_rating_range
  check (rating is null or rating between 1 and 6);

alter table public.link_archive
  drop constraint if exists link_archive_rating_range;

alter table public.link_archive
  add constraint link_archive_rating_range
  check (rating is null or rating between 1 and 6);

commit;
