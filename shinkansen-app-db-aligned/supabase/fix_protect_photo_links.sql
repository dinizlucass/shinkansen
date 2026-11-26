-- Corrige protect_managed_photo_links(): o sistema interno (Interno-local)
-- conecta direto no Postgres via DATABASE_URL, sem JWT. Nessas conexões
-- auth.role() é NULL, então o trigger tratava o servidor como "usuário comum"
-- e revertia em silêncio profiles.photo_link / orders.photo_link
-- (new.photo_link := old.photo_link) — o commit passava e nada mudava.
--
-- Conexão sem JWT = conexão direta com a senha do banco (servidor interno,
-- SQL Editor). Requisições do site/PostgREST sempre trazem role (anon /
-- authenticated / service_role), então a proteção para clientes continua.
--
-- Rodar uma vez no SQL Editor do Supabase. Idempotente.

create or replace function public.protect_managed_photo_links()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  -- conexão direta (sem JWT): servidor interno / SQL Editor
  if coalesce(auth.role(), '') = '' then
    return new;
  end if;

  -- service_role pode tudo
  if auth.role() = 'service_role' then
    return new;
  end if;

  -- admins podem tudo
  if public.is_admin() then
    return new;
  end if;

  -- usuario comum nao pode definir nem alterar photo_link (profiles e orders)
  if tg_table_name in ('profiles', 'orders') then
    if tg_op = 'INSERT' then
      new.photo_link := null;
    elsif tg_op = 'UPDATE' then
      new.photo_link := old.photo_link;
    end if;
  end if;

  return new;
end;
$function$;
