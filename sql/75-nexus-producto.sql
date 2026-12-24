-- ============================================================
--  75 · NEXUS COMO PRODUCTO APARTE (PRIVADO, SÓLO PARA PRUEBAS)
--  22 dic 2026. Correr después de 06 (Lab). No depende de los Mensajes (SQL 72).
--  Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Pedido de Carlos (22 dic 2026): construir Nexus como producto aparte
--  (su propia entrada, sus planes Pro y Empresa, su propia experiencia para
--  negocios que no usan Nuvoor), pero alojado y probado dentro de Nuvoor:
--  mismo dominio y mismo Supabase, sin dominio, empresa ni correos nuevos,
--  hasta que funcione al 100%. Y que se publique privado: sólo lo ven las
--  personas que él autorice desde el Lab.
--
--  Qué agrega:
--   1. nexus_acceso: la lista de correos que pueden entrar a Nexus mientras
--      es privado. El equipo de Nuvoor (staff del Lab) siempre entra.
--   2. nexus_negocios y nexus_miembros: los negocios de Nexus y quién
--      trabaja en cada uno (dueño o equipo). Son aparte de las cuentas de
--      Nuvoor, para poder llevarse Nexus a su propio Supabase después sin
--      rehacerlo. Un negocio que sí usa Nuvoor guarda el id de su cuenta en
--      cuenta_nuvoor (sin llave foránea, a propósito).
--   3. nexus_base: lo que Nexus sabe del negocio, en piezas que sirven para
--      cualquier giro: productos, servicios, paquetes, fechas, reglas,
--      respuestas frecuentes y el saludo del filtro de anuncios.
--   4. nexus_uso: pláticas del mes y respuestas del filtro (que no cuentan).
--
--  Todo se lee y se escribe con funciones que primero revisan que la persona
--  esté en la lista. Si Carlos la quita de la lista, deja de entrar aunque
--  tenga un negocio creado.
--
--  Sin este SQL Nuvoor sigue igual y la página de Nexus avisa que falta.
-- ============================================================

begin;

-- ---------- 1. Quién puede entrar mientras Nexus es privado ----------
create table if not exists public.nexus_acceso (
  correo  text        primary key check (correo = lower(btrim(correo)) and correo ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  nota    text        not null default '' check (length(nota) <= 80),
  agrego  uuid                 default auth.uid(),
  creado  timestamptz not null default now()
);

-- ---------- 2. Negocios de Nexus ----------
create table if not exists public.nexus_negocios (
  id            uuid        primary key default gen_random_uuid(),
  nombre        text        not null check (length(btrim(nombre)) between 1 and 80),
  giro          text        not null default '' check (length(giro) <= 60),
  plan          text        not null default 'pro' check (plan in ('pro','empresa','nuvoor')),
  estado        text        not null default 'prueba' check (estado in ('prueba','activo','pausado')),
  cuenta_nuvoor uuid,                                  -- si el negocio usa Nuvoor (sin llave foránea: Nexus se puede llevar aparte)
  tope_platicas int                  check (tope_platicas is null or tope_platicas between 1 and 1000000),
  creado_por    uuid,
  creado        timestamptz not null default now()
);

create table if not exists public.nexus_miembros (
  negocio_id uuid        not null references public.nexus_negocios(id) on delete cascade,
  usuario_id uuid        not null,
  rol        text        not null default 'equipo' check (rol in ('dueno','equipo')),
  nombre     text        not null default '' check (length(nombre) <= 60),
  creado     timestamptz not null default now(),
  primary key (negocio_id, usuario_id)
);
create index if not exists nexus_miembros_usuario_idx on public.nexus_miembros(usuario_id);

-- ---------- 3. Lo que Nexus sabe del negocio ----------
create table if not exists public.nexus_base (
  id          uuid        primary key default gen_random_uuid(),
  negocio_id  uuid        not null references public.nexus_negocios(id) on delete cascade,
  tipo        text        not null check (tipo in ('producto','servicio','paquete','fecha','regla','respuesta','saludo')),
  titulo      text        not null check (length(btrim(titulo)) between 1 and 120),
  detalle     text        not null default '' check (length(detalle) <= 1000),
  precio      numeric(12,2)        check (precio is null or precio >= 0),
  claves      text        not null default '' check (length(claves) <= 300),   -- palabras con las que se reconoce; en el saludo, los botones separados por |
  orden       int         not null default 0,
  activo      boolean     not null default true,
  actualizado timestamptz not null default now()
);
create index if not exists nexus_base_negocio_idx on public.nexus_base(negocio_id, tipo, orden);

-- ---------- 4. Uso del mes ----------
create table if not exists public.nexus_uso (
  negocio_id uuid not null references public.nexus_negocios(id) on delete cascade,
  mes        date not null,
  platicas   int  not null default 0 check (platicas >= 0),
  filtro     int  not null default 0 check (filtro >= 0),     -- respuestas sin IA del filtro de anuncios: no cuentan en el límite
  primary key (negocio_id, mes)
);

-- ---------- 5. Nadie lee las tablas directo: sólo con las funciones ----------
alter table public.nexus_acceso   enable row level security;
alter table public.nexus_negocios enable row level security;
alter table public.nexus_miembros enable row level security;
alter table public.nexus_base     enable row level security;
alter table public.nexus_uso      enable row level security;
revoke all on public.nexus_acceso, public.nexus_negocios, public.nexus_miembros, public.nexus_base, public.nexus_uso
  from public, anon, authenticated;

-- ---------- 6. Funciones ----------

-- Señal del Lab: «el SQL 75 ya está puesto».
create or replace function public.nuvoor_nexus_producto_disponible()
returns boolean language sql immutable as $$ select true $$;

-- ¿Quien entró puede usar Nexus mientras es privado?
create or replace function public.nexus_puedo_entrar()
returns boolean language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and (
    coalesce(public.es_staff(), false)
    or exists (select 1 from public.nexus_acceso a
                join auth.users u on lower(u.email) = a.correo
               where u.id = auth.uid()))
$$;

-- Rol de quien entró en un negocio de Nexus ('dueno', 'equipo' o null).
create or replace function public.nexus_rol(p_negocio uuid)
returns text language sql stable security definer set search_path = public
as $$
  select m.rol from public.nexus_miembros m
   where m.negocio_id = p_negocio and m.usuario_id = auth.uid()
     and public.nexus_puedo_entrar()
$$;

-- Lo que la página necesita al abrir: si puede entrar y sus negocios.
create or replace function public.nexus_mis_negocios()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.nexus_puedo_entrar() then
    return jsonb_build_object('acceso', false, 'negocios', '[]'::jsonb);
  end if;
  return jsonb_build_object('acceso', true, 'negocios', coalesce((
    select jsonb_agg(jsonb_build_object('id', n.id, 'nombre', n.nombre, 'giro', n.giro, 'plan', n.plan,
                                        'estado', n.estado, 'rol', m.rol, 'con_nuvoor', n.cuenta_nuvoor is not null)
                     order by n.creado)
      from public.nexus_negocios n join public.nexus_miembros m on m.negocio_id = n.id
     where m.usuario_id = auth.uid()), '[]'::jsonb));
end $$;

-- Crear un negocio de Nexus. Quien lo crea queda como dueño.
create or replace function public.nexus_crea_negocio(p_nombre text, p_giro text, p_mi_nombre text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_nombre text := left(btrim(coalesce(p_nombre,'')), 80);
begin
  if not public.nexus_puedo_entrar() then
    raise exception 'Nexus todavía es privado. Pídele acceso a Nuvoor.' using errcode = '42501';
  end if;
  if v_nombre = '' then raise exception 'Escribe el nombre del negocio.' using errcode = '22023'; end if;
  if (select count(*) from public.nexus_miembros where usuario_id = auth.uid() and rol = 'dueno') >= 5 then
    raise exception 'Por ahora cada persona puede abrir hasta 5 negocios de prueba.' using errcode = '22023';
  end if;
  insert into public.nexus_negocios(nombre, giro, creado_por)
  values (v_nombre, left(btrim(coalesce(p_giro,'')), 60), auth.uid())
  returning id into v_id;
  insert into public.nexus_miembros(negocio_id, usuario_id, rol, nombre)
  values (v_id, auth.uid(), 'dueno', left(btrim(coalesce(p_mi_nombre,'')), 60));
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Lo que Nexus sabe del negocio (dueño y equipo lo ven).
create or replace function public.nexus_base_de(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is null then
    raise exception 'No tienes acceso a ese negocio.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', b.id, 'tipo', b.tipo, 'titulo', b.titulo, 'detalle', b.detalle,
                                        'precio', b.precio, 'claves', b.claves, 'orden', b.orden, 'activo', b.activo)
                     order by b.tipo, b.orden, b.titulo)
      from public.nexus_base b where b.negocio_id = p_negocio), '[]'::jsonb);
end $$;

-- Guardar una pieza (nueva si p_id es null). Sólo el dueño.
create or replace function public.nexus_guarda_pieza(
  p_negocio uuid, p_id uuid, p_tipo text, p_titulo text, p_detalle text, p_precio numeric, p_claves text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_titulo text := left(btrim(coalesce(p_titulo,'')), 120);
begin
  if public.nexus_rol(p_negocio) is distinct from 'dueno' then
    raise exception 'Sólo el dueño cambia lo que Nexus sabe del negocio.' using errcode = '42501';
  end if;
  if p_tipo not in ('producto','servicio','paquete','fecha','regla','respuesta','saludo') then
    raise exception 'Ese tipo de pieza no existe.' using errcode = '22023';
  end if;
  if v_titulo = '' then raise exception 'Escribe el nombre o la pregunta.' using errcode = '22023'; end if;
  if p_precio is not null and p_precio < 0 then raise exception 'El precio no puede ser negativo.' using errcode = '22023'; end if;
  if p_id is null then
    if (select count(*) from public.nexus_base where negocio_id = p_negocio) >= 500 then
      raise exception 'Llegaste a 500 piezas. Junta algunas o borra las que ya no uses.' using errcode = '22023';
    end if;
    insert into public.nexus_base(negocio_id, tipo, titulo, detalle, precio, claves, orden)
    values (p_negocio, p_tipo, v_titulo, left(coalesce(p_detalle,''), 1000), p_precio, left(btrim(coalesce(p_claves,'')), 300),
            coalesce((select max(orden) + 1 from public.nexus_base where negocio_id = p_negocio and tipo = p_tipo), 0))
    returning id into v_id;
  else
    update public.nexus_base
       set tipo = p_tipo, titulo = v_titulo, detalle = left(coalesce(p_detalle,''), 1000), precio = p_precio,
           claves = left(btrim(coalesce(p_claves,'')), 300), actualizado = now()
     where id = p_id and negocio_id = p_negocio
    returning id into v_id;
    if v_id is null then raise exception 'No encontré esa pieza.' using errcode = '22023'; end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Borrar una pieza. Sólo el dueño.
create or replace function public.nexus_borra_pieza(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_neg uuid;
begin
  select negocio_id into v_neg from public.nexus_base where id = p_id;
  if v_neg is null or public.nexus_rol(v_neg) is distinct from 'dueno' then
    raise exception 'Sólo el dueño borra piezas de su negocio.' using errcode = '42501';
  end if;
  delete from public.nexus_base where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- Uso del mes (sólo el dueño: el equipo no ve el plan).
create or replace function public.nexus_uso_de(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare n public.nexus_negocios; u public.nexus_uso; v_mes date := date_trunc('month', now() at time zone 'America/Mexico_City')::date;
begin
  if public.nexus_rol(p_negocio) is distinct from 'dueno' then
    raise exception 'Sólo el dueño ve el plan y el uso.' using errcode = '42501';
  end if;
  select * into n from public.nexus_negocios where id = p_negocio;
  select * into u from public.nexus_uso where negocio_id = p_negocio and mes = v_mes;
  return jsonb_build_object('mes', v_mes, 'plan', n.plan, 'tope', n.tope_platicas,
                            'platicas', coalesce(u.platicas, 0), 'filtro', coalesce(u.filtro, 0),
                            'reinicia', (v_mes + interval '1 month')::date);
end $$;

-- ---------- 7. Para el Lab: la lista de quién entra (staff la ve; el dueño de Nuvoor la cambia) ----------
create or replace function public.nexus_lab_acceso_lista()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.es_staff(), false) then raise exception 'Sólo el equipo de Nuvoor.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'puede_cambiar', coalesce(public.es_super(), false),
    'correos', coalesce((select jsonb_agg(jsonb_build_object('correo', a.correo, 'nota', a.nota, 'creado', a.creado,
                                    'tiene_cuenta', exists (select 1 from auth.users u where lower(u.email) = a.correo))
                         order by a.creado) from public.nexus_acceso a), '[]'::jsonb),
    'negocios', (select count(*) from public.nexus_negocios));
end $$;

create or replace function public.nexus_lab_acceso_agrega(p_correo text, p_nota text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v text := lower(btrim(coalesce(p_correo,'')));
begin
  if not coalesce(public.es_super(), false) then raise exception 'Sólo el dueño de Nuvoor cambia esta lista.' using errcode = '42501'; end if;
  if v !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Escribe un correo válido.' using errcode = '22023'; end if;
  insert into public.nexus_acceso(correo, nota) values (v, left(btrim(coalesce(p_nota,'')), 80))
  on conflict (correo) do update set nota = excluded.nota;
  return jsonb_build_object('ok', true, 'correo', v);
end $$;

create or replace function public.nexus_lab_acceso_quita(p_correo text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.es_super(), false) then raise exception 'Sólo el dueño de Nuvoor cambia esta lista.' using errcode = '42501'; end if;
  delete from public.nexus_acceso where correo = lower(btrim(coalesce(p_correo,'')));
  return jsonb_build_object('ok', found);
end $$;

-- ---------- 8. Permisos de las funciones ----------
revoke all on function public.nexus_puedo_entrar()                                          from public;
revoke all on function public.nexus_rol(uuid)                                               from public;
revoke all on function public.nexus_mis_negocios()                                          from public;
revoke all on function public.nexus_crea_negocio(text, text, text)                          from public;
revoke all on function public.nexus_base_de(uuid)                                           from public;
revoke all on function public.nexus_guarda_pieza(uuid, uuid, text, text, text, numeric, text) from public;
revoke all on function public.nexus_borra_pieza(uuid)                                       from public;
revoke all on function public.nexus_uso_de(uuid)                                            from public;
revoke all on function public.nexus_lab_acceso_lista()                                      from public;
revoke all on function public.nexus_lab_acceso_agrega(text, text)                           from public;
revoke all on function public.nexus_lab_acceso_quita(text)                                  from public;

grant execute on function public.nuvoor_nexus_producto_disponible()                         to anon, authenticated;
grant execute on function public.nexus_puedo_entrar()                                       to authenticated;
grant execute on function public.nexus_rol(uuid)                                            to authenticated;
grant execute on function public.nexus_mis_negocios()                                       to authenticated;
grant execute on function public.nexus_crea_negocio(text, text, text)                       to authenticated;
grant execute on function public.nexus_base_de(uuid)                                        to authenticated;
grant execute on function public.nexus_guarda_pieza(uuid, uuid, text, text, text, numeric, text) to authenticated;
grant execute on function public.nexus_borra_pieza(uuid)                                    to authenticated;
grant execute on function public.nexus_uso_de(uuid)                                         to authenticated;
grant execute on function public.nexus_lab_acceso_lista()                                   to authenticated;
grant execute on function public.nexus_lab_acceso_agrega(text, text)                        to authenticated;
grant execute on function public.nexus_lab_acceso_quita(text)                               to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '75 · Nexus como producto aparte (privado)' as migracion,
       public.nuvoor_nexus_producto_disponible() as listo,
       (select count(*) from public.nexus_acceso) as correos_con_acceso,
       (select count(*) from public.nexus_negocios) as negocios;
