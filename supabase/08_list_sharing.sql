-- 08: a leads list can be visible to any number of people
-- Run once in Supabase > SQL Editor. Safe to run again.
--
-- lead_batches.visible_to holds the people who can see the list.
-- Empty = hidden from the team (only admins see it). Admins always see every list.

alter table public.lead_batches
  add column if not exists visible_to uuid[] not null default '{}';

-- carry over what is set today (only rows not converted yet)
update public.lead_batches b
   set visible_to = case
         when b.assigned_to is null then   -- was "Everyone": every active user
           coalesce((select array_agg(id) from public.profiles where active and role <> 'admin'), '{}')
         when (select role from public.profiles where id = b.assigned_to) = 'admin' then '{}'  -- was "Only me"
         else array[b.assigned_to]
       end
 where b.visible_to = '{}';

create index if not exists lead_batches_visible_to_idx on public.lead_batches using gin (visible_to);

-- the database only sends a user the lists they are on
drop policy if exists batches_read on public.lead_batches;
create policy batches_read on public.lead_batches for select to authenticated
  using (public.is_admin() or (public.is_member() and auth.uid() = any (visible_to)));

drop policy if exists leads_read on public.leads;
create policy leads_read on public.leads for select to authenticated
  using (public.is_admin()
         or (public.is_member() and exists (
               select 1 from public.lead_batches b
                where b.id = leads.batch_id and auth.uid() = any (b.visible_to))));

drop policy if exists leads_update on public.leads;
create policy leads_update on public.leads for update to authenticated
  using (public.is_admin()
         or (public.is_member() and exists (
               select 1 from public.lead_batches b
                where b.id = leads.batch_id and auth.uid() = any (b.visible_to))))
  with check (public.is_member());

-- full central database views stay for the SQL Editor only
revoke select on public.company_directory, public.contact_directory from authenticated, anon;

-- check: each list and who can see it
select b.name, b.provided_on,
       coalesce((select string_agg(p.full_name, ', ' order by p.full_name)
                   from public.profiles p where p.id = any (b.visible_to)), 'Hidden (admins only)') as visible_to
  from public.lead_batches b
 where b.deleted_at is null
 order by b.provided_on desc;
