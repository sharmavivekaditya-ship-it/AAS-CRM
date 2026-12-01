-- 06: each leads list belongs to one person
-- Run once in Supabase > SQL Editor. Safe to run again.

alter table public.lead_batches
  add column if not exists assigned_to uuid references public.profiles (id) on delete set null;

-- every list uploaded so far goes to Shweta
update public.lead_batches
   set assigned_to = (select id from public.profiles
                       where full_name ilike 'shweta%' or email ilike 'shweta%'
                       order by created_at limit 1)
 where assigned_to is null;

-- check: every list with the person it belongs to
select b.name, b.provided_on, p.full_name as given_to
  from public.lead_batches b left join public.profiles p on p.id = b.assigned_to
 where b.deleted_at is null
 order by b.provided_on desc;
