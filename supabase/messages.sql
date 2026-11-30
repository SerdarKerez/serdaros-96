-- SerdarOS 96 — contact form inbox. Run once in Supabase > SQL Editor (safe to re-run).
-- Visitors never get table access: they can only call submit_contact_message() (validated + rate limited).
-- Only admins (public.is_admin()) can read, mark read or delete messages.

create table if not exists public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  email       text not null check (char_length(email) between 3 and 254),
  subject     text not null default '' check (char_length(subject) <= 120),
  message     text not null check (char_length(message) between 1 and 5000),
  lang        text not null default 'tr' check (lang in ('tr', 'en')),
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);
create index if not exists contact_messages_created_at_idx on public.contact_messages (created_at desc);

alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from anon;
grant select, update, delete on public.contact_messages to authenticated;

drop policy if exists "contact_messages: admin read" on public.contact_messages;
create policy "contact_messages: admin read" on public.contact_messages
  for select to authenticated using ((select public.is_admin()));

drop policy if exists "contact_messages: admin update" on public.contact_messages;
create policy "contact_messages: admin update" on public.contact_messages
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "contact_messages: admin delete" on public.contact_messages;
create policy "contact_messages: admin delete" on public.contact_messages
  for delete to authenticated using ((select public.is_admin()));

-- The only way in for visitors. Validates input and limits spam:
-- max 3 messages / 10 min per sender email, max 30 messages / hour overall.
create or replace function public.submit_contact_message(
  p_name text, p_email text, p_subject text, p_message text, p_lang text default 'tr'
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name    text := left(btrim(regexp_replace(coalesce(p_name, ''), '[\r\n]+', ' ', 'g')), 80);
  v_email   text := lower(left(btrim(coalesce(p_email, '')), 254));
  v_subject text := left(btrim(regexp_replace(coalesce(p_subject, ''), '[\r\n]+', ' ', 'g')), 120);
  v_message text := left(btrim(coalesce(p_message, '')), 5000);
  v_lang    text := case when p_lang = 'en' then 'en' else 'tr' end;
begin
  if v_name = '' or v_message = '' or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then
    raise exception 'invalid' using errcode = '22023';
  end if;
  if (select count(*) from public.contact_messages
        where email = v_email and created_at > now() - interval '10 minutes') >= 3
     or (select count(*) from public.contact_messages
        where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate-limited' using errcode = 'P0001';
  end if;
  insert into public.contact_messages (name, email, subject, message, lang)
  values (v_name, v_email, v_subject, v_message, v_lang);
end;
$$;

revoke all on function public.submit_contact_message(text, text, text, text, text) from public;
grant execute on function public.submit_contact_message(text, text, text, text, text) to anon, authenticated;
