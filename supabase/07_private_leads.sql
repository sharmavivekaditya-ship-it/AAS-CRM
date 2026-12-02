-- 07: leads are private to the person they are given to
-- Run once in Supabase > SQL Editor (after 06_lead_owner.sql). Safe to run again.
--
-- After this, the database itself refuses to send a user any leads list
-- (or its leads) that is not given to them. Before, other lists were only
-- hidden on screen. Vivek (admin) still sees everything.
-- A list given to "Everyone" stays visible to all.

-- leads lists
drop policy if exists batches_read on public.lead_batches;
create policy batches_read on public.lead_batches for select to authenticated
  using (public.is_admin()
         or (public.is_member() and (assigned_to is null or assigned_to = auth.uid())));

-- the leads inside them
drop policy if exists leads_read on public.leads;
create policy leads_read on public.leads for select to authenticated
  using (public.is_admin()
         or (public.is_member() and exists (
               select 1 from public.lead_batches b
                where b.id = leads.batch_id
                  and (b.assigned_to is null or b.assigned_to = auth.uid()))));

drop policy if exists leads_update on public.leads;
create policy leads_update on public.leads for update to authenticated
  using (public.is_admin()
         or (public.is_member() and exists (
               select 1 from public.lead_batches b
                where b.id = leads.batch_id
                  and (b.assigned_to is null or b.assigned_to = auth.uid()))))
  with check (public.is_member());

-- the full central database views are for Vivek in the SQL Editor only,
-- not for anyone signing in to BD Desk
revoke select on public.company_directory, public.contact_directory from authenticated, anon;

-- check: how many lists each person can see
select coalesce(p.full_name, 'Everyone') as given_to, count(*) as lists
  from public.lead_batches b left join public.profiles p on p.id = b.assigned_to
 where b.deleted_at is null
 group by 1 order by 1;
