begin;

create table public.bookshelves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  library jsonb not null check (
    jsonb_typeof(library) = 'object'
    and library ? 'books'
    and jsonb_typeof(library->'books') = 'array'
  ),
  revision integer not null default 1 check (revision > 0)
);

alter table public.bookshelves enable row level security;
revoke all on public.bookshelves from public, anon, authenticated;
grant select, insert on public.bookshelves to authenticated;
grant update (library, revision) on public.bookshelves to authenticated;

create schema bookshelf_private;
revoke all on schema bookshelf_private from public;
grant usage on schema bookshelf_private to authenticated;

create function bookshelf_private.has_required_assurance()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal') = 'aal2', false)
    or not exists (
      select 1 from auth.mfa_factors
      where user_id = (select auth.uid()) and status = 'verified'
    );
$$;

revoke all on function bookshelf_private.has_required_assurance() from public;
grant execute on function bookshelf_private.has_required_assurance() to authenticated;

create policy "Require verified second factor when enrolled"
  on public.bookshelves as restrictive for all to authenticated
  using ((select bookshelf_private.has_required_assurance()))
  with check ((select bookshelf_private.has_required_assurance()));

create policy "Read own bookshelf"
  on public.bookshelves for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Create own bookshelf"
  on public.bookshelves for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Update own bookshelf"
  on public.bookshelves for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

commit;
