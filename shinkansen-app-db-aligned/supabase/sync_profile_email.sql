-- profiles.email = espelho do e-mail de LOGIN (auth.users.email).
--
-- Regra: o e-mail só muda trocando o e-mail de login (conta do cliente via
-- updateUser + confirmação, ou admin via /api/admin/profiles/[id]/email).
-- Qualquer escrita direta em profiles.email (upsert do site, editor de tabela,
-- sistema interno) é sobrescrita pelo e-mail do login.
--
-- Rodar uma vez no SQL Editor do Supabase. Idempotente.

-- 1. Login mudou → contato acompanha (inclui a troca confirmada pelo cliente).
create or replace function public.sync_profile_email_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.sync_profile_email_from_auth();

-- 2. Ninguém grava em profiles.email um valor diferente do login.
create or replace function public.force_profile_email_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  login_email text;
begin
  select email into login_email from auth.users where id = new.id;
  if login_email is not null then
    new.email := login_email;
  end if;
  return new;
end;
$$;

drop trigger if exists force_profile_email on public.profiles;
create trigger force_profile_email
  before insert or update of email on public.profiles
  for each row
  execute function public.force_profile_email_from_auth();

-- 3. Corrige os perfis já desalinhados.
update public.profiles p
set email = u.email
from auth.users u
where u.id = p.id
  and p.email is distinct from u.email;
