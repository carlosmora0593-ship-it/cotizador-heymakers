-- ============================================================
--  63 · ALTA SEGURA: AVISO DE PRIVACIDAD, DATOS DEL NEGOCIO Y PRUEBA SIN TIMBRES
--  15 dic 2026. Correr después de 50 (y de 36, 43 y 46). Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Qué pasaba (prueba de Carlos del 14 dic): cualquier persona, con sólo
--  correo y contraseña, recibía 15 días con todo abierto. No aceptaba el
--  aviso de privacidad, no daba datos del negocio y la prueba mostraba
--  20 timbres CFDI. Además el interruptor «Cuentas nuevas: cerradas» del Lab
--  sólo escondía el formulario: un alta hecha por fuera (con la llave
--  pública) también nacía con la prueba completa.
--
--  Qué cambia, todo revisado en la base (no sólo en pantalla):
--   1. El alta exige el aviso de privacidad vigente. Se guarda quién lo
--      aceptó, cuándo y qué versión (tabla aceptaciones_legales).
--   2. El alta respeta el interruptor del Lab: con las cuentas cerradas sólo
--      se crea la cuenta si trae un código de invitación vigente.
--   3. Toda cuenta nueva nace con alta_completa = false. Mientras no capture
--      los datos mínimos del negocio (responsable, teléfono, ciudad y estado)
--      no puede guardar nada en sus sistemas (sólo pedir soporte).
--      Los negocios que ya existen NO cambian: siguen trabajando igual.
--   4. La prueba de 15 días no incluye timbres (decisión de Carlos, 14 dic).
--   5. Nadie puede marcar su alta como completa desde el navegador.
--
--  Lo que NO cambia: los invitados (equipo de Imprenta y personal de
--  Restaurant) no crean negocio, así que no pasan por aquí.
-- ============================================================

begin;

-- ---------- 1. Versiones vigentes de los documentos legales ----------
create table if not exists public.legal_versiones (
  documento     text primary key,
  version       text not null,
  url           text not null,
  vigente_desde timestamptz not null default now()
);
alter table public.legal_versiones enable row level security;
drop policy if exists legal_versiones_leer on public.legal_versiones;
create policy legal_versiones_leer on public.legal_versiones for select using (true);
revoke insert, update, delete on public.legal_versiones from anon, authenticated;
grant select on public.legal_versiones to anon, authenticated;

-- Al cambiar el texto del aviso, sube aquí la versión: quien entre después
-- tendrá que aceptarlo de nuevo antes de crear su cuenta.
insert into public.legal_versiones (documento, version, url)
values ('aviso_privacidad', '2026-12-15', 'https://app.nuvoor.mx/aviso-de-privacidad.html')
on conflict (documento) do update
  set version = excluded.version,
      url = excluded.url,
      vigente_desde = case when public.legal_versiones.version <> excluded.version
                           then now() else public.legal_versiones.vigente_desde end;

-- ---------- 2. Quién aceptó qué, cuándo ----------
create table if not exists public.aceptaciones_legales (
  id         bigserial primary key,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  cuenta_id  uuid references public.cuentas(id) on delete set null,
  documento  text not null,
  version    text not null,
  aceptado   timestamptz not null default now(),
  origen     text not null default 'alta' check (origen in ('alta','completar')),
  unique (usuario_id, documento, version)
);
create index if not exists aceptaciones_legales_cuenta_idx on public.aceptaciones_legales(cuenta_id);
alter table public.aceptaciones_legales enable row level security;
drop policy if exists aceptaciones_legales_ver on public.aceptaciones_legales;
create policy aceptaciones_legales_ver on public.aceptaciones_legales
  for select using (usuario_id = auth.uid() or public.es_staff());
-- Sólo se escribe desde las funciones de abajo: nadie la edita ni la borra.
revoke insert, update, delete on public.aceptaciones_legales from anon, authenticated;
grant select on public.aceptaciones_legales to authenticated;

-- ---------- 3. Datos mínimos del negocio ----------
-- Las cuentas que ya existen quedan completas (true). Las nuevas nacen en false.
alter table public.cuentas add column if not exists alta_completa boolean not null default true;
alter table public.cuentas alter column alta_completa set default false;
alter table public.cuentas add column if not exists alta_completada timestamptz;

create table if not exists public.cuentas_registro (
  cuenta_id   uuid primary key references public.cuentas(id) on delete cascade,
  responsable text not null,
  telefono    text not null,
  ciudad      text not null,
  estado      text not null,
  giro        text,
  capturo     uuid references auth.users(id) on delete set null,
  actualizado timestamptz not null default now()
);
alter table public.cuentas_registro enable row level security;
drop policy if exists cuentas_registro_ver on public.cuentas_registro;
create policy cuentas_registro_ver on public.cuentas_registro
  for select using (public.rol_en(cuenta_id) = 'admin' or public.es_staff());
revoke insert, update, delete on public.cuentas_registro from anon, authenticated;
grant select on public.cuentas_registro to authenticated;

create or replace function public.nuvoor_estados_mx()
returns text[] language sql immutable as $$
  select array['Aguascalientes','Baja California','Baja California Sur','Campeche','Chiapas',
    'Chihuahua','Ciudad de México','Coahuila','Colima','Durango','Estado de México','Guanajuato',
    'Guerrero','Hidalgo','Jalisco','Michoacán','Morelos','Nayarit','Nuevo León','Oaxaca','Puebla',
    'Querétaro','Quintana Roo','San Luis Potosí','Sinaloa','Sonora','Tabasco','Tamaulipas',
    'Tlaxcala','Veracruz','Yucatán','Zacatecas']
$$;

-- ---------- 4. El navegador no puede marcar su alta como completa ----------
create or replace function public.protege_alta_completa()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('nuvoor.alta_autorizada', true), '') = 'si'
     or coalesce(current_setting('makers.cambio_autorizado', true), '') = 'si' then
    return new;
  end if;
  if auth.role() = 'authenticated' then
    new.alta_completa   := old.alta_completa;
    new.alta_completada := old.alta_completada;
  end if;
  return new;
end $$;
drop trigger if exists protege_alta_completa on public.cuentas;
create trigger protege_alta_completa before update on public.cuentas
  for each row execute function public.protege_alta_completa();

-- ---------- 5. El alta: aviso, interruptor del Lab y datos ----------
create or replace function public.al_crear_usuario()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  negocio uuid; sistema text;
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  vigente text; clave text; con_codigo boolean := false;
begin
  -- Invitados (equipo de Imprenta, personal de Restaurant): no crean negocio.
  if new.invited_at is not null
     or meta->>'nuvoor_personal_invitado' = 'true'
     or meta->>'invitado' = 'true' then
    return new;
  end if;

  -- Interruptor del Lab: cerradas, sólo con código vigente.
  clave := upper(btrim(coalesce(meta->>'codigo', '')));
  if clave <> '' then
    con_codigo := coalesce((public.revisa_codigo(clave)->>'ok')::boolean, false);
  end if;
  if not public.altas_abiertas() and not con_codigo then
    raise exception 'ALTAS_CERRADAS' using errcode = '42501',
      hint = 'Las cuentas nuevas están cerradas. Usa un código de invitación.';
  end if;

  -- Aviso de privacidad en su versión vigente.
  select version into vigente from public.legal_versiones where documento = 'aviso_privacidad';
  if vigente is null or btrim(coalesce(meta->>'aviso_privacidad', '')) <> vigente then
    raise exception 'FALTA_AVISO_PRIVACIDAD' using errcode = '22023',
      hint = 'Acepta el aviso de privacidad para crear tu cuenta.';
  end if;

  -- Nombre de quien la abre y del negocio.
  if char_length(btrim(coalesce(meta->>'nombre', ''))) < 3
     or char_length(btrim(coalesce(meta->>'negocio', ''))) < 2 then
    raise exception 'FALTAN_DATOS' using errcode = '22023',
      hint = 'Escribe tu nombre y el nombre de tu negocio.';
  end if;

  sistema := coalesce(meta->>'producto', 'taller');
  if sistema not in ('taller','restaurant','tiendita') then sistema := 'taller'; end if;

  if exists (select 1 from pg_attribute
              where attrelid = 'public.cuentas'::regclass and attname = 'productos' and not attisdropped) then
    insert into public.cuentas (nombre, producto, productos, plan, estado, vence, es_prueba, alta_completa)
      values (left(btrim(meta->>'negocio'), 100), sistema, array[sistema],
              'prueba', 'activa', now() + interval '15 days', true, false)
      returning id into negocio;
  else
    insert into public.cuentas (nombre, producto, plan, estado, vence, es_prueba, alta_completa)
      values (left(btrim(meta->>'negocio'), 100), sistema,
              'prueba', 'activa', now() + interval '15 days', true, false)
      returning id into negocio;
  end if;
  insert into public.perfiles (id, cuenta_id, cuenta_activa, nombre, correo, rol)
    values (new.id, negocio, negocio, left(btrim(meta->>'nombre'), 100), new.email, 'admin');
  insert into public.membresias (usuario_id, cuenta_id, rol)
    values (new.id, negocio, 'admin');
  insert into public.aceptaciones_legales (usuario_id, cuenta_id, documento, version, origen)
    values (new.id, negocio, 'aviso_privacidad', vigente, 'alta')
    on conflict (usuario_id, documento, version) do nothing;
  return new;
end $$;

-- ---------- 6. Terminar el registro del negocio ----------
create or replace function public.completar_alta(p_cuenta uuid, p_datos jsonb)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid(); c public.cuentas%rowtype; vigente text;
  d jsonb := coalesce(p_datos, '{}'::jsonb);
  negocio text := btrim(coalesce(d->>'negocio', ''));
  responsable text := btrim(coalesce(d->>'responsable', ''));
  tel text := regexp_replace(coalesce(d->>'telefono', ''), '\D', '', 'g');
  ciudad text := btrim(coalesce(d->>'ciudad', ''));
  edo text := btrim(coalesce(d->>'estado', ''));
  giro text := nullif(left(btrim(coalesce(d->>'giro', '')), 80), '');
begin
  if yo is null then raise exception 'Inicia sesión para continuar.' using errcode = '42501'; end if;
  select * into c from public.cuentas where id = p_cuenta for update;
  if not found or public.rol_en(p_cuenta) is distinct from 'admin' then
    raise exception 'Sólo el dueño del negocio puede terminar el registro.' using errcode = '42501';
  end if;

  if char_length(negocio) not between 2 and 100 then raise exception 'Escribe el nombre del negocio.' using errcode = '22023'; end if;
  if char_length(responsable) not between 3 and 100 then raise exception 'Escribe el nombre de la persona responsable.' using errcode = '22023'; end if;
  if char_length(tel) = 12 and left(tel, 2) = '52' then tel := right(tel, 10); end if;
  if tel !~ '^[1-9][0-9]{9}$' then raise exception 'El teléfono debe tener 10 números.' using errcode = '22023'; end if;
  if char_length(ciudad) not between 2 and 80 then raise exception 'Escribe la ciudad del negocio.' using errcode = '22023'; end if;
  if not (edo = any(public.nuvoor_estados_mx())) then raise exception 'Elige el estado del negocio.' using errcode = '22023'; end if;

  select version into vigente from public.legal_versiones where documento = 'aviso_privacidad';
  if vigente is null then raise exception 'Falta instalar el aviso de privacidad (SQL 63).'; end if;
  if not exists (select 1 from public.aceptaciones_legales
                  where usuario_id = yo and documento = 'aviso_privacidad' and version = vigente) then
    if btrim(coalesce(d->>'aviso_privacidad', '')) <> vigente then
      raise exception 'Acepta el aviso de privacidad para continuar.' using errcode = '22023';
    end if;
    insert into public.aceptaciones_legales (usuario_id, cuenta_id, documento, version, origen)
      values (yo, p_cuenta, 'aviso_privacidad', vigente, 'completar')
      on conflict (usuario_id, documento, version) do nothing;
  end if;

  insert into public.cuentas_registro (cuenta_id, responsable, telefono, ciudad, estado, giro, capturo, actualizado)
    values (p_cuenta, responsable, tel, ciudad, edo, giro, yo, now())
    on conflict (cuenta_id) do update
      set responsable = excluded.responsable, telefono = excluded.telefono, ciudad = excluded.ciudad,
          estado = excluded.estado, giro = excluded.giro, capturo = excluded.capturo, actualizado = now();

  perform set_config('nuvoor.alta_autorizada', 'si', true);
  -- La prueba se cuenta desde que se abrió la cuenta: terminar el registro no la alarga.
  update public.cuentas
     set nombre = negocio, alta_completa = true, alta_completada = coalesce(alta_completada, now())
   where id = p_cuenta;
  perform set_config('nuvoor.alta_autorizada', '', true);

  update public.perfiles set nombre = coalesce(nullif(btrim(nombre), ''), responsable) where id = yo;
  return jsonb_build_object('ok', true, 'cuenta', p_cuenta);
end $$;
revoke all on function public.completar_alta(uuid, jsonb) from public, anon;
grant execute on function public.completar_alta(uuid, jsonb) to authenticated;

-- ¿A este negocio le falta terminar el registro? Lo usan la puerta y los POS.
create or replace function public.alta_estado(p_cuenta uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare c public.cuentas%rowtype; v public.legal_versiones%rowtype; r public.cuentas_registro%rowtype;
begin
  if auth.uid() is null then return jsonb_build_object('pendiente', false); end if;
  select * into c from public.cuentas where id = coalesce(p_cuenta, public.mi_cuenta());
  if not found or not public.es_miembro(c.id) then return jsonb_build_object('pendiente', false); end if;
  select * into v from public.legal_versiones where documento = 'aviso_privacidad';
  select * into r from public.cuentas_registro where cuenta_id = c.id;
  return jsonb_build_object(
    'cuenta', c.id,
    'pendiente', not coalesce(c.alta_completa, true),
    'admin', public.rol_en(c.id) = 'admin',
    'negocio', c.nombre,
    'aviso_version', v.version,
    'aviso_url', v.url,
    'aviso_aceptado', exists (select 1 from public.aceptaciones_legales a
                               where a.usuario_id = auth.uid() and a.documento = 'aviso_privacidad'
                                 and a.version = v.version),
    'estados', to_jsonb(public.nuvoor_estados_mx()));
end $$;
revoke all on function public.alta_estado(uuid) from public, anon;
grant execute on function public.alta_estado(uuid) to authenticated;

-- ---------- 7. Sin registro completo no se guarda nada (salvo soporte) ----------
-- Trigger aparte de limite_del_plan para no chocar con el SQL 54 de planes.
create or replace function public.exige_alta_completa()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.coleccion = 'soporte' then return new; end if;
  if exists (select 1 from public.cuentas where id = new.cuenta_id and alta_completa = false) then
    raise exception 'ALTA_INCOMPLETA' using errcode = '42501',
      hint = 'Termina el registro de tu negocio para empezar a guardar.';
  end if;
  return new;
end $$;
drop trigger if exists aa_exige_alta_completa on public.documentos;
create trigger aa_exige_alta_completa before insert or update on public.documentos
  for each row execute function public.exige_alta_completa();

-- ---------- 8. La prueba no trae timbres ----------
insert into public.plan_timbres (plan, incluye, sobre) values ('prueba', 0, 0)
on conflict (plan) do update set incluye = 0, sobre = 0;

-- La puerta pregunta si esta migración ya está puesta.
create or replace function public.nuvoor_alta_segura_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_alta_segura_disponible() from public;
grant execute on function public.nuvoor_alta_segura_disponible() to anon, authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '63 · Alta segura' as migracion,
       (select version from public.legal_versiones where documento = 'aviso_privacidad') as aviso_vigente,
       (select incluye from public.plan_timbres where plan = 'prueba') as timbres_en_prueba,
       public.altas_abiertas() as cuentas_nuevas_abiertas,
       (select count(*) from public.cuentas where not alta_completa) as negocios_por_completar;

-- ---------- Opcional: cuentas de prueba que ya se abrieron sin aviso ----------
-- Lista para revisar en el Lab. NO las cambia. Si decides pedirles que
-- terminen su registro, avísale primero a Claude: puede detener a un negocio
-- que ya está trabajando.
select c.id, c.nombre, c.producto, c.creada, c.vence
  from public.cuentas c
 where c.plan = 'prueba' and c.es_prueba and c.vence > now()
   and not exists (select 1 from public.aceptaciones_legales a where a.cuenta_id = c.id)
 order by c.creada desc;
