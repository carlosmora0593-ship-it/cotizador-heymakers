-- ============================================================
--  180 · NUVOOR CRM: MOCKUPS CON FOTO REAL Y LINK PARA APROBAR
--  1 ene 2027. Correr después del 95. Es seguro repetirlo.
--  TODAVÍA NO LO CORRAS: espera a que se publique esta parte.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Pedido de Carlos (1 ene 2027): que los clientes manden su diseño, y
--  hasta la foto de su playera, y lo vean puesto sobre la foto. Como
--  WhatsApp, Messenger e Instagram no dejan mover nada dentro del chat,
--  el CRM manda la foto ya acomodada con un link de Nuvoor para moverla
--  y aprobarla.
--
--  · Las fotos viven en la carpeta privada «nuvoor-ia» (la del SQL 76).
--    Nadie las ve con una dirección fija: cada vez se firma una liga corta.
--  · El link lleva una clave al azar de más de 200 bits, vence a los días que diga
--    el negocio (7) y sólo abre ese mockup.
--  · Espacio: lo que no se aprueba se borra al vencer el link; lo aprobado,
--    a los 60 días. Cada negocio usa hasta 150 MB en mockups.
--  · Los precios salen del catálogo del negocio (nexus_base). Aquí sólo se
--    agregan los costos, para que el dueño vea cuánto le queda.
--  Sin este SQL todo sigue como hoy: el mockup dibujado y la foto la ve
--  una persona.
-- ============================================================

begin;

create or replace function public.nuvoor_crm_mockups_disponible()
returns boolean language sql immutable as $$ select true $$;

-- ---------- 1. Tablas ----------
create table if not exists public.nexus_mockup_ajustes (
  negocio_id   uuid        primary key references public.nexus_negocios(id) on delete cascade,
  activo       boolean     not null default false,     -- el CRM arma y manda mockups solo
  al_momento   boolean     not null default false,     -- aunque haya alguien trabajando
  cotiza       boolean     not null default true,      -- al aprobar, manda la cotización
  dias         int         not null default 7 check (dias between 1 and 30),
  propia_id    uuid        references public.nexus_base(id) on delete set null,   -- precio cuando el cliente pone la prenda
  propia_ancho numeric(6,1) not null default 54 check (propia_ancho between 5 and 300),
  propia_tecnica text      not null default 'dtf',
  actualizado  timestamptz not null default now()
);

-- Las fotos reales del negocio, una por producto y color.
create table if not exists public.nexus_mockup_prendas (
  id           uuid        primary key default gen_random_uuid(),
  negocio_id   uuid        not null references public.nexus_negocios(id) on delete cascade,
  base_id      uuid        references public.nexus_base(id) on delete cascade,
  nombre       text        not null check (length(btrim(nombre)) between 1 and 40),
  foto_ruta    text        not null default '' check (length(foto_ruta) <= 160),
  bytes        int         not null default 0 check (bytes >= 0),
  ancho_cm     numeric(6,1) not null default 54 check (ancho_cm between 2 and 300),
  zona         text        not null default 'pecho' check (zona in ('pecho','grande','bolsillo','gorra')),
  tecnica      text        not null default 'dtf' check (tecnica in ('dtf','serigrafia','vinil','sublimacion','bordado')),
  centro       jsonb,                                  -- dónde está la prenda en la foto, si el dueño lo marcó
  acomodo      jsonb,                                  -- lugar de siempre del diseño, si el dueño lo dejó puesto
  medidas      jsonb check (medidas is null or octet_length(medidas::text) < 30000),   -- silueta y medidas (unos 5 KB)
  costo_prenda numeric(10,2) check (costo_prenda is null or costo_prenda >= 0),
  costo_cm2    numeric(10,4) check (costo_cm2 is null or costo_cm2 >= 0),
  costo_mano   numeric(10,2) check (costo_mano is null or costo_mano >= 0),
  activo       boolean     not null default true,
  orden        int         not null default 0,
  creado       timestamptz not null default now()
);
create index if not exists nexus_mockup_prendas_negocio_idx on public.nexus_mockup_prendas(negocio_id, orden, creado);

create table if not exists public.nexus_mockups (
  id             uuid        primary key default gen_random_uuid(),
  negocio_id     uuid        not null references public.nexus_negocios(id) on delete cascade,
  platica_id     uuid        not null references public.nexus_platicas(id) on delete cascade,
  prenda_id      uuid        references public.nexus_mockup_prendas(id) on delete set null,
  estado         text        not null default 'abierto' check (estado in ('abierto','listo','aprobado','cerrado')),
  paso           text        not null default '' check (paso in ('','confirma','que_es','diseno','prenda','cantidad')),
  pendiente_ruta text        not null default '' check (length(pendiente_ruta) <= 160),  -- foto que todavía no se sabe si es diseño o prenda
  diseno_ruta    text        not null default '' check (length(diseno_ruta) <= 160),
  prenda_ruta    text        not null default '' check (length(prenda_ruta) <= 160),     -- foto de la prenda del cliente
  resultado_ruta text        not null default '' check (length(resultado_ruta) <= 160),
  acomodo        jsonb,
  medidas        jsonb check (medidas is null or octet_length(medidas::text) < 30000),   -- de la prenda del cliente
  tecnica        text        not null default '' check (length(tecnica) <= 20),
  color          text        not null default '' check (color = '' or color ~ '^#[0-9a-f]{6}$'),
  quita_fondo    boolean     not null default true,
  seguro         boolean     not null default true,
  nota           text        not null default '' check (length(nota) <= 300),
  cm             numeric(6,1) check (cm is null or cm between 0 and 2000),              -- ancho del diseño ya puesto
  cantidad       int         check (cantidad is null or cantidad between 1 and 100000),
  version        int         not null default 0,
  token          text        not null default rtrim(replace(replace(encode(decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+', '-'), '/', '_'), '='),
  vence          timestamptz not null default now() + interval '7 days',
  cambios        int         not null default 0,       -- veces que se guardó desde el link (freno)
  aprobado_el    timestamptz,
  aprobado_por   text        not null default '' check (aprobado_por in ('','link','chat','equipo')),
  cotizacion_id  uuid        references public.nexus_cotizaciones(id) on delete set null,
  bytes          int         not null default 0 check (bytes >= 0),
  sin_archivos   timestamptz,                          -- cuándo se borraron sus fotos
  creado         timestamptz not null default now(),
  actualizado    timestamptz not null default now()
);
create unique index if not exists nexus_mockups_token_idx on public.nexus_mockups(token);
create index if not exists nexus_mockups_platica_idx on public.nexus_mockups(platica_id, creado desc);
create index if not exists nexus_mockups_negocio_idx on public.nexus_mockups(negocio_id) where sin_archivos is null;

-- Archivos que ya no hacen falta: la función los borra de la carpeta y los quita de aquí.
create table if not exists public.nexus_mockup_basura (
  ruta   text        primary key check (length(ruta) <= 160),
  desde  timestamptz not null default now()
);

-- Una plática se atiende de una en una (dos fotos seguidas no arman dos mockups).
alter table public.nexus_platicas add column if not exists mockup_turno timestamptz;

alter table public.nexus_mockup_ajustes enable row level security;   -- nadie las lee directo: sólo por las funciones
alter table public.nexus_mockup_prendas enable row level security;
alter table public.nexus_mockups        enable row level security;
alter table public.nexus_mockup_basura  enable row level security;
revoke all on public.nexus_mockup_ajustes, public.nexus_mockup_prendas, public.nexus_mockups, public.nexus_mockup_basura from public, anon, authenticated;

-- ---------- 2. Borrado de archivos ----------
create or replace function public.nexus_mockup_tira()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'nexus_mockups' then
    insert into public.nexus_mockup_basura(ruta)
    select x from unnest(array[old.pendiente_ruta, old.diseno_ruta, old.prenda_ruta, old.resultado_ruta]) x where x <> '' on conflict do nothing;
  else
    insert into public.nexus_mockup_basura(ruta) select old.foto_ruta where old.foto_ruta <> '' on conflict do nothing;
  end if;
  return old;
end $$;
drop trigger if exists nexus_mockups_tira on public.nexus_mockups;
create trigger nexus_mockups_tira before delete on public.nexus_mockups for each row execute function public.nexus_mockup_tira();
drop trigger if exists nexus_mockup_prendas_tira on public.nexus_mockup_prendas;
create trigger nexus_mockup_prendas_tira before delete on public.nexus_mockup_prendas for each row execute function public.nexus_mockup_tira();

-- Lo que ya toca borrar. Sin aprobar: al vencer el link. Aprobado: a los 60 días. Regresa hasta 50 rutas.
create or replace function public.nexus_mockup_basura_toma()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.nexus_mockups;
begin
  for r in select * from public.nexus_mockups m
            where m.sin_archivos is null
              and ((m.estado <> 'aprobado' and m.vence < now()) or (m.estado = 'aprobado' and m.aprobado_el < now() - interval '60 days'))
            order by m.vence limit 50 for update skip locked loop
    insert into public.nexus_mockup_basura(ruta)
    select x from unnest(array[r.pendiente_ruta, r.diseno_ruta, r.prenda_ruta, r.resultado_ruta]) x where x <> '' on conflict do nothing;
    update public.nexus_mensajes set media = (media - 'ruta') || '{"borrado":true}'::jsonb
     where platica_id = r.platica_id and media->>'mockup' = r.id::text and media ? 'ruta';
    update public.nexus_mockups set pendiente_ruta = '', diseno_ruta = '', prenda_ruta = '', resultado_ruta = '', bytes = 0, sin_archivos = now(),
           estado = case when estado = 'aprobado' then estado else 'cerrado' end, paso = '' where id = r.id;
  end loop;
  return coalesce((select jsonb_agg(b.ruta) from (select ruta from public.nexus_mockup_basura order by desde limit 50) b), '[]'::jsonb);
end $$;
create or replace function public.nexus_mockup_basura_lista(p_rutas jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  delete from public.nexus_mockup_basura where ruta in (select jsonb_array_elements_text(p_rutas));
  return jsonb_build_object('ok', true);
end $$;

-- Espacio que usa un negocio y todos juntos (bytes).
create or replace function public.nexus_mockup_uso(p_negocio uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('negocio', coalesce((select sum(bytes) from public.nexus_mockups where negocio_id = p_negocio), 0)
                                     + coalesce((select sum(bytes) from public.nexus_mockup_prendas where negocio_id = p_negocio), 0),
    'todos', coalesce((select sum(bytes) from public.nexus_mockups), 0) + coalesce((select sum(bytes) from public.nexus_mockup_prendas), 0),
    'tope', 150 * 1048576::bigint, 'tope_todos', 400 * 1048576::bigint)
$$;

-- ---------- 3. Datos de un mockup ----------
create or replace function public.nexus_mockup_json(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', m.id, 'negocio_id', m.negocio_id, 'negocio', n.nombre, 'platica_id', m.platica_id, 'estado', m.estado, 'paso', m.paso,
    'prenda_id', m.prenda_id, 'pendiente_ruta', m.pendiente_ruta, 'diseno_ruta', m.diseno_ruta, 'prenda_ruta', m.prenda_ruta, 'resultado_ruta', m.resultado_ruta,
    'acomodo', m.acomodo, 'tecnica', coalesce(nullif(m.tecnica, ''), case when m.prenda_ruta <> '' then a.propia_tecnica else p.tecnica end, 'dtf'),
    'color', m.color, 'quita_fondo', m.quita_fondo, 'seguro', m.seguro, 'nota', m.nota, 'cm', m.cm, 'cantidad', m.cantidad, 'version', m.version,
    'token', m.token, 'vence', m.vence, 'vencido', m.vence < now(), 'aprobado_el', m.aprobado_el, 'aprobado_por', m.aprobado_por, 'cotizacion_id', m.cotizacion_id,
    'sin_archivos', m.sin_archivos is not null, 'creado', m.creado,
    'foto_ruta', case when m.prenda_ruta <> '' then m.prenda_ruta else coalesce(p.foto_ruta, '') end, 'propia', m.prenda_ruta <> '',
    'ancho_cm', case when m.prenda_ruta <> '' then coalesce(a.propia_ancho, 54) else coalesce(p.ancho_cm, 54) end,
    'zona', case when m.prenda_ruta <> '' then 'pecho' else coalesce(p.zona, 'pecho') end, 'centro', case when m.prenda_ruta = '' then p.centro end, 'acomodo_base', case when m.prenda_ruta = '' then p.acomodo end,
    'titulo', case when m.prenda_ruta <> '' then 'Tu prenda' else coalesce(p.nombre, '') end,
    'pieza_id', b.id, 'pieza', b.titulo, 'precio', b.precio,
    'cotiza', coalesce(a.cotiza, true), 'cliente', pl.nombre)
  from public.nexus_mockups m
  join public.nexus_negocios n on n.id = m.negocio_id
  join public.nexus_platicas pl on pl.id = m.platica_id
  left join public.nexus_mockup_ajustes a on a.negocio_id = m.negocio_id
  left join public.nexus_mockup_prendas p on p.id = m.prenda_id
  left join public.nexus_base b on b.id = case when m.prenda_ruta <> '' then a.propia_id else p.base_id end and b.activo
  where m.id = p_id
$$;

-- ---------- 4. La plática automática (sólo la función nuvoor-ia) ----------
-- En horario la IA espera. Si ya se está armando un mockup, o el negocio pidió mandarlo al momento, no se hace esperar al cliente.
create or replace function public.nexus_mockup_sigue(p_red text, p_canal text, p_contacto text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pl public.nexus_platicas; n public.nexus_negocios; a public.nexus_mockup_ajustes; u public.nexus_mensajes; v_abierto boolean;
begin
  select p.* into pl from public.nexus_platicas p join public.nexus_canales c on c.id = p.canal_id
   where c.red = p_red and c.cuenta = p_canal and p.contacto = p_contacto and c.estado = 'activo';
  if pl.id is null or pl.ia_espera_hasta is null or not pl.ia_activa or pl.necesita_persona then return null; end if;
  select * into a from public.nexus_mockup_ajustes where negocio_id = pl.negocio_id;
  select * into n from public.nexus_negocios where id = pl.negocio_id;
  if a.negocio_id is null or not a.activo or not n.ia_sola then return null; end if;
  select * into u from public.nexus_mensajes where platica_id = pl.id and de = 'cliente' order by creado desc limit 1;
  v_abierto := exists (select 1 from public.nexus_mockups m where m.platica_id = pl.id and m.actualizado > now() - interval '2 hours'
                          and ((m.estado = 'abierto' and m.paso <> '') or (m.estado = 'aprobado' and m.paso = 'cantidad') or m.estado = 'listo'));
  if not (v_abierto or (a.al_momento and u.clase in ('imagen','documento'))) then return null; end if;
  -- No se apaga la espera: si al final no era cosa del mockup, la IA o una persona la contesta a su hora.
  return public.nexus_ia_paquete(pl.id, u.id, '', true, false, true) || jsonb_build_object('solo_mockup', true);
end $$;

create or replace function public.nexus_mockup_toma(p_platica uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.nexus_platicas set mockup_turno = now() + interval '60 seconds'
   where id = p_platica and (mockup_turno is null or mockup_turno < now());
  return found;
end $$;
create or replace function public.nexus_mockup_suelta(p_platica uuid, p_atendida boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.nexus_platicas set mockup_turno = null, ia_espera_hasta = case when p_atendida then null else ia_espera_hasta end where id = p_platica;
  return jsonb_build_object('ok', found);
end $$;

-- Lo que hace falta para decidir el siguiente paso.
create or replace function public.nexus_mockup_contexto(p_platica uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare pl public.nexus_platicas; a public.nexus_mockup_ajustes; v_m uuid; v_desde timestamptz;
begin
  select * into pl from public.nexus_platicas where id = p_platica;
  select * into a from public.nexus_mockup_ajustes where negocio_id = pl.negocio_id;
  if a.negocio_id is null or not a.activo then return null; end if;
  select id into v_m from public.nexus_mockups where platica_id = pl.id and sin_archivos is null and vence > now()
     and (estado in ('abierto','listo') or (estado = 'aprobado' and paso = 'cantidad')) order by creado desc limit 1;
  select coalesce(max(creado), '-infinity') into v_desde from public.nexus_mensajes where platica_id = pl.id and de <> 'cliente' and estado <> 'retenido';
  return jsonb_build_object(
    'mockup', case when v_m is not null then public.nexus_mockup_json(v_m) end,
    'ultimo', coalesce((select x.media ? 'mockup' or x.media ? 'link' from public.nexus_mensajes x where x.platica_id = pl.id and x.de <> 'cliente' and x.estado <> 'retenido' order by x.creado desc limit 1), false),   -- ¿lo último que se le mandó fue el mockup?
    'prendas', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'pieza', b.titulo, 'claves', coalesce(b.claves, '')) order by p.orden, p.creado)
        from public.nexus_mockup_prendas p left join public.nexus_base b on b.id = p.base_id
       where p.negocio_id = pl.negocio_id and p.activo and p.foto_ruta <> '' and (p.base_id is null or b.activo)), '[]'::jsonb),
    'mensajes', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'clase', x.clase, 'texto', x.texto, 'media', x.media) order by x.creado)
        from (select * from public.nexus_mensajes where platica_id = pl.id and de = 'cliente' and creado > v_desde order by creado desc limit 8) x), '[]'::jsonb),
    'antes', coalesce((select string_agg(x.texto, ' · ' order by x.creado)
        from (select texto, creado from public.nexus_mensajes where platica_id = pl.id and de = 'cliente' and texto <> '' and creado > now() - interval '6 hours'
               order by creado desc limit 6) x), ''));
end $$;

-- Crea o cambia un mockup. Sólo los campos de la lista; lo que se cambia de archivo va a la basura.
create or replace function public.nexus_mockup_guarda(p_id uuid, p_platica uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.nexus_mockups; v_neg uuid; v_dias int; u jsonb; k text; v text; v_re text := '^[0-9a-f-]{36}/mockups/[0-9a-f-]{36}\.(jpg|png)$';
begin
  if p_id is null then
    select negocio_id into v_neg from public.nexus_platicas where id = p_platica;
    if v_neg is null then raise exception 'No encontré la plática.' using errcode = '22023'; end if;
    select dias into v_dias from public.nexus_mockup_ajustes where negocio_id = v_neg;
    insert into public.nexus_mockups(negocio_id, platica_id, vence) values (v_neg, p_platica, now() + make_interval(days => coalesce(v_dias, 7))) returning * into m;
  else
    select * into m from public.nexus_mockups where id = p_id for update;
    if m.id is null then raise exception 'Ese mockup ya no existe.' using errcode = '22023'; end if;
  end if;
  if coalesce((p->>'bytes')::int, 0) > m.bytes then
    u := public.nexus_mockup_uso(m.negocio_id);
    if (u->>'negocio')::bigint + (p->>'bytes')::bigint - m.bytes > (u->>'tope')::bigint or (u->>'todos')::bigint + (p->>'bytes')::bigint - m.bytes > (u->>'tope_todos')::bigint then
      raise exception 'Ya no cabe otro mockup: el espacio para fotos está lleno.' using errcode = '53100'; end if;
  end if;
  foreach k in array array['pendiente_ruta','diseno_ruta','prenda_ruta','resultado_ruta'] loop
    if p ? k then
      v := coalesce(p->>k, '');
      if v <> '' and (v !~ v_re or split_part(v, '/', 1) <> m.negocio_id::text) then raise exception 'Ruta no válida.' using errcode = '22023'; end if;
    end if;
  end loop;
  insert into public.nexus_mockup_basura(ruta)
  select z.vieja from (values ('pendiente_ruta', m.pendiente_ruta), ('diseno_ruta', m.diseno_ruta), ('prenda_ruta', m.prenda_ruta), ('resultado_ruta', m.resultado_ruta)) z(campo, vieja)
   where z.vieja <> '' and p ? z.campo and coalesce(p->>z.campo, '') <> z.vieja
     and z.vieja not in (select coalesce(p->>c, '') from unnest(array['pendiente_ruta','diseno_ruta','prenda_ruta','resultado_ruta']) c)
  on conflict do nothing;
  update public.nexus_mockups set
    estado = coalesce(p->>'estado', estado), paso = coalesce(p->>'paso', paso),
    prenda_id = case when p ? 'prenda_id' then (select x.id from public.nexus_mockup_prendas x where x.id = nullif(p->>'prenda_id', '')::uuid and x.negocio_id = m.negocio_id) else prenda_id end,
    pendiente_ruta = case when p ? 'pendiente_ruta' then coalesce(p->>'pendiente_ruta', '') else pendiente_ruta end,
    diseno_ruta    = case when p ? 'diseno_ruta'    then coalesce(p->>'diseno_ruta', '')    else diseno_ruta end,
    prenda_ruta    = case when p ? 'prenda_ruta'    then coalesce(p->>'prenda_ruta', '')    else prenda_ruta end,
    resultado_ruta = case when p ? 'resultado_ruta' then coalesce(p->>'resultado_ruta', '') else resultado_ruta end,
    acomodo = case when p ? 'acomodo' then nullif(p->'acomodo', 'null'::jsonb) else acomodo end,
    medidas = case when p ? 'medidas' then nullif(p->'medidas', 'null'::jsonb) else medidas end,
    tecnica = coalesce(p->>'tecnica', tecnica), color = coalesce(p->>'color', color), quita_fondo = coalesce((p->>'quita_fondo')::boolean, quita_fondo),
    seguro = coalesce((p->>'seguro')::boolean, seguro), nota = left(coalesce(p->>'nota', nota), 300),
    cm = case when p ? 'cm' then nullif(p->>'cm', '')::numeric else cm end,
    cantidad = case when p ? 'cantidad' then nullif(p->>'cantidad', '')::int else cantidad end,
    bytes = coalesce((p->>'bytes')::int, bytes), version = version + case when p ? 'resultado_ruta' then 1 else 0 end, actualizado = now()
  where id = m.id;
  return public.nexus_mockup_json(m.id);
end $$;

create or replace function public.nexus_mockup_trabajo(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$ select public.nexus_mockup_json(p_id) || (select jsonb_build_object('bytes', m.bytes, 'medidas', case when m.prenda_ruta <> '' then m.medidas else p.medidas end)
    from public.nexus_mockups m left join public.nexus_mockup_prendas p on p.id = m.prenda_id where m.id = p_id) $$;

-- A dónde se manda (canal y contacto) y si Meta todavía deja contestar (24 horas).
create or replace function public.nexus_mockup_canal(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('canal_id', c.id, 'red', c.red, 'cuenta', c.cuenta, 'contacto', p.contacto, 'prueba', c.prueba, 'platica_id', p.id,
           'abierta', c.estado = 'activo' and p.ultimo_cliente > now() - interval '24 hours')
    from public.nexus_mockups m join public.nexus_platicas p on p.id = m.platica_id join public.nexus_canales c on c.id = p.canal_id where m.id = p_id
$$;

-- Aprobar: por el link, en el chat o a mano. Una sola vez; aprobar de nuevo regresa lo mismo sin repetir nada.
create or replace function public.nexus_mockup_aprueba(p_id uuid, p_por text, p_cantidad int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.nexus_mockups; v_ya boolean;
begin
  select * into m from public.nexus_mockups where id = p_id for update;
  if m.id is null or m.sin_archivos is not null then raise exception 'Ese mockup ya no existe.' using errcode = '22023'; end if;
  v_ya := m.estado = 'aprobado';
  if not v_ya then
    if m.diseno_ruta = '' then raise exception 'Todavía no hay diseño.' using errcode = '22023'; end if;
    update public.nexus_mockups set estado = 'aprobado', paso = '', aprobado_el = now(), aprobado_por = p_por,
           cantidad = coalesce(p_cantidad, cantidad), actualizado = now() where id = p_id;
    update public.nexus_platicas set no_leidos = no_leidos + 1, etiqueta = case when etiqueta in ('nueva','solo_info') then 'prospecto' else etiqueta end where id = m.platica_id;
  end if;
  return public.nexus_mockup_json(p_id) || jsonb_build_object('ya', v_ya);
end $$;
create or replace function public.nexus_mockup_cotizado(p_id uuid, p_cotizacion uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.nexus_mockups set cotizacion_id = p_cotizacion, paso = '' where id = p_id;
  return jsonb_build_object('ok', found);
end $$;

-- ---------- 5. El link del cliente (sólo la función nuvoor-mockup) ----------
-- Con la clave del link y nada más. No regresa teléfono, correo ni otra cosa de la plática.
create or replace function public.nexus_mockup_por_token(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_=-]{40,48}$' then return null; end if;
  select id into v from public.nexus_mockups where token = p_token and diseno_ruta <> '' and sin_archivos is null
     and (vence > now() or (estado = 'aprobado' and aprobado_el > now() - interval '60 days'));
  return case when v is not null then public.nexus_mockup_json(v) end;
end $$;
-- Guarda cómo lo dejó el cliente. Aprobado ya no se mueve. Hasta 60 veces por mockup.
create or replace function public.nexus_mockup_acomoda(p_token text, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.nexus_mockups;
begin
  select * into m from public.nexus_mockups where token = p_token and vence > now() and sin_archivos is null for update;
  if m.id is null then raise exception 'Este link ya venció.' using errcode = '22023'; end if;
  if m.estado = 'aprobado' then raise exception 'Este mockup ya está aprobado.' using errcode = '22023'; end if;
  if m.cambios >= 60 and not coalesce((p->>'final')::boolean, false) then raise exception 'Ya se guardó muchas veces. Escríbele al negocio por el chat.' using errcode = '22023'; end if;
  if octet_length(p::text) > 2000 then raise exception 'Datos no válidos.' using errcode = '22023'; end if;
  update public.nexus_mockups set acomodo = coalesce(p->'acomodo', acomodo), quita_fondo = coalesce((p->>'quita_fondo')::boolean, quita_fondo),
         cantidad = coalesce(nullif(p->>'cantidad', '')::int, cantidad), cambios = cambios + 1, actualizado = now() where id = m.id;
  return public.nexus_mockup_json(m.id);
end $$;

-- ---------- 6. Lo que ve y cambia el equipo ----------
create or replace function public.nexus_mockup_config(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_rol text := public.nexus_rol(p_negocio); a public.nexus_mockup_ajustes;
begin
  if v_rol is null then raise exception 'No tienes acceso a ese negocio.' using errcode = '42501'; end if;
  select * into a from public.nexus_mockup_ajustes where negocio_id = p_negocio;
  return jsonb_build_object('activo', coalesce(a.activo, false), 'al_momento', coalesce(a.al_momento, false), 'cotiza', coalesce(a.cotiza, true), 'dias', coalesce(a.dias, 7),
    'propia_id', a.propia_id, 'propia_ancho', coalesce(a.propia_ancho, 54), 'propia_tecnica', coalesce(a.propia_tecnica, 'dtf'), 'uso', public.nexus_mockup_uso(p_negocio) - 'todos' - 'tope_todos',
    'mes', (select jsonb_build_object('hechos', count(*) filter (where version > 0), 'aprobados', count(*) filter (where estado = 'aprobado'))
              from public.nexus_mockups where negocio_id = p_negocio and creado >= date_trunc('month', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City'),
    'prendas', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'base_id', p.base_id, 'con_foto', p.foto_ruta <> '', 'ancho_cm', p.ancho_cm,
                 'zona', p.zona, 'tecnica', p.tecnica, 'centro', p.centro, 'acomodo', p.acomodo, 'activo', p.activo)
                 || case when v_rol = 'dueno' then jsonb_build_object('costo_prenda', p.costo_prenda, 'costo_cm2', p.costo_cm2, 'costo_mano', p.costo_mano) else '{}'::jsonb end
                 order by p.orden, p.creado)
       from public.nexus_mockup_prendas p where p.negocio_id = p_negocio), '[]'::jsonb));
end $$;

create or replace function public.nexus_mockup_guarda_ajustes(p_negocio uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is distinct from 'dueno' then raise exception 'Sólo el dueño cambia los mockups.' using errcode = '42501'; end if;
  insert into public.nexus_mockup_ajustes(negocio_id) values (p_negocio) on conflict do nothing;
  update public.nexus_mockup_ajustes set activo = coalesce((p->>'activo')::boolean, activo), al_momento = coalesce((p->>'al_momento')::boolean, al_momento),
    cotiza = coalesce((p->>'cotiza')::boolean, cotiza), dias = coalesce((p->>'dias')::int, dias),
    propia_id = case when p ? 'propia_id' then (select b.id from public.nexus_base b where b.id = nullif(p->>'propia_id', '')::uuid and b.negocio_id = p_negocio) else propia_id end,
    propia_ancho = coalesce(nullif(p->>'propia_ancho', '')::numeric, propia_ancho), propia_tecnica = coalesce(p->>'propia_tecnica', propia_tecnica), actualizado = now()
   where negocio_id = p_negocio;
  return public.nexus_mockup_config(p_negocio);
end $$;

-- Una foto del negocio (sus datos). La imagen la guarda la función con nexus_mockup_prenda_foto.
create or replace function public.nexus_mockup_guarda_prenda(p_negocio uuid, p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid := p_id;
begin
  if public.nexus_rol(p_negocio) is distinct from 'dueno' then raise exception 'Sólo el dueño cambia los mockups.' using errcode = '42501'; end if;
  if v is null then
    if (select count(*) from public.nexus_mockup_prendas where negocio_id = p_negocio) >= 40 then raise exception 'Caben hasta 40 fotos.' using errcode = '22023'; end if;
    insert into public.nexus_mockup_prendas(negocio_id, nombre, orden) values (p_negocio, left(btrim(coalesce(nullif(btrim(p->>'nombre'), ''), 'Prenda')), 40),
      coalesce((select max(orden) + 1 from public.nexus_mockup_prendas where negocio_id = p_negocio), 0)) returning id into v;
  elsif not exists (select 1 from public.nexus_mockup_prendas where id = v and negocio_id = p_negocio) then
    raise exception 'Esa foto ya no existe.' using errcode = '22023';
  end if;
  update public.nexus_mockup_prendas set
    nombre = coalesce(nullif(left(btrim(p->>'nombre'), 40), ''), nombre),
    base_id = case when p ? 'base_id' then (select b.id from public.nexus_base b where b.id = nullif(p->>'base_id', '')::uuid and b.negocio_id = p_negocio) else base_id end,
    ancho_cm = coalesce(nullif(p->>'ancho_cm', '')::numeric, ancho_cm), zona = coalesce(p->>'zona', zona), tecnica = coalesce(p->>'tecnica', tecnica),
    centro = case when p ? 'centro' then nullif(p->'centro', 'null'::jsonb) else centro end,
    acomodo = case when p ? 'acomodo' then nullif(p->'acomodo', 'null'::jsonb) else acomodo end, activo = coalesce((p->>'activo')::boolean, activo),
    costo_prenda = case when p ? 'costo_prenda' then nullif(p->>'costo_prenda', '')::numeric else costo_prenda end,
    costo_cm2 = case when p ? 'costo_cm2' then nullif(p->>'costo_cm2', '')::numeric else costo_cm2 end,
    costo_mano = case when p ? 'costo_mano' then nullif(p->>'costo_mano', '')::numeric else costo_mano end
   where id = v;
  return jsonb_build_object('ok', true, 'id', v);
end $$;
create or replace function public.nexus_mockup_quita_prenda(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select negocio_id into v from public.nexus_mockup_prendas where id = p_id;
  if v is null or public.nexus_rol(v) is distinct from 'dueno' then raise exception 'Sólo el dueño quita fotos.' using errcode = '42501'; end if;
  -- Los mockups que la estaban usando se quedan con su imagen final, pero ya no se pueden volver a mover.
  delete from public.nexus_mockup_prendas where id = p_id;
  return jsonb_build_object('ok', true);
end $$;
-- ¿Puede subir la foto de esta prenda? La función lo pregunta con la sesión y luego la guarda con la llave de servicio.
create or replace function public.nexus_mockup_prenda_mia(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.nexus_mockup_prendas; v_rol text;
begin
  select * into p from public.nexus_mockup_prendas where id = p_id; v_rol := public.nexus_rol(p.negocio_id);
  if p.id is null or v_rol is null then raise exception 'No tienes acceso a esa foto.' using errcode = '42501'; end if;
  return jsonb_build_object('id', p.id, 'negocio_id', p.negocio_id, 'foto_ruta', p.foto_ruta, 'dueno', v_rol = 'dueno', 'zona', p.zona, 'centro', p.centro, 'tecnica', p.tecnica, 'ancho_cm', p.ancho_cm);
end $$;
create or replace function public.nexus_mockup_prenda_foto(p_id uuid, p_ruta text, p_bytes int, p_medidas jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.nexus_mockup_prendas; u jsonb;
begin
  select * into p from public.nexus_mockup_prendas where id = p_id for update;
  if p.id is null or p_ruta !~ '^[0-9a-f-]{36}/mockups/[0-9a-f-]{36}\.(jpg|png)$' or split_part(p_ruta, '/', 1) <> p.negocio_id::text then
    raise exception 'Ruta no válida.' using errcode = '22023'; end if;
  u := public.nexus_mockup_uso(p.negocio_id);
  if (u->>'negocio')::bigint + p_bytes - p.bytes > (u->>'tope')::bigint or (u->>'todos')::bigint + p_bytes - p.bytes > (u->>'tope_todos')::bigint then
    raise exception 'Ya no cabe otra foto: el espacio para mockups está lleno.' using errcode = '53100'; end if;
  insert into public.nexus_mockup_basura(ruta) select p.foto_ruta where p.foto_ruta <> '' and p.foto_ruta <> p_ruta on conflict do nothing;
  update public.nexus_mockup_prendas set foto_ruta = p_ruta, bytes = p_bytes, medidas = p_medidas, acomodo = null, centro = null where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- Los mockups de una plática, para la Bandeja (sin la clave del link).
create or replace function public.nexus_mockups_de(p_platica uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.nexus_platicas := public.nexus_ia_platica_mia(p_platica);
begin
  return jsonb_build_object('mockups', coalesce((select jsonb_agg((public.nexus_mockup_json(m.id) - 'token' - 'pendiente_ruta' - 'diseno_ruta' - 'prenda_ruta' - 'resultado_ruta' - 'foto_ruta')
      || jsonb_build_object('pintado', m.resultado_ruta <> '') order by m.creado desc)
    from (select * from public.nexus_mockups where platica_id = p.id and (version > 0 or estado = 'aprobado' or diseno_ruta <> '') order by creado desc limit 20) m), '[]'::jsonb));
end $$;
-- El mockup completo, si es de su negocio (lo usa la función con la sesión de la persona).
create or replace function public.nexus_mockup_mio(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select negocio_id into v from public.nexus_mockups where id = p_id;
  if v is null or public.nexus_rol(v) is null then raise exception 'No tienes acceso a ese mockup.' using errcode = '42501'; end if;
  return public.nexus_mockup_json(p_id);
end $$;

-- ---------- 7. Permisos ----------
do $$
declare f text;
begin
  -- Sólo las funciones nuvoor-ia y nuvoor-mockup (llave de servicio):
  foreach f in array array['nexus_mockup_basura_toma()','nexus_mockup_basura_lista(jsonb)','nexus_mockup_uso(uuid)','nexus_mockup_json(uuid)','nexus_mockup_sigue(text,text,text)',
      'nexus_mockup_toma(uuid)','nexus_mockup_suelta(uuid,boolean)','nexus_mockup_contexto(uuid)','nexus_mockup_guarda(uuid,uuid,jsonb)','nexus_mockup_trabajo(uuid)','nexus_mockup_canal(uuid)',
      'nexus_mockup_aprueba(uuid,text,integer)','nexus_mockup_cotizado(uuid,uuid)','nexus_mockup_por_token(text)','nexus_mockup_acomoda(text,jsonb)','nexus_mockup_prenda_foto(uuid,text,integer,jsonb)','nexus_mockup_tira()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
  -- El equipo, con su sesión:
  foreach f in array array['nexus_mockup_config(uuid)','nexus_mockup_guarda_ajustes(uuid,jsonb)','nexus_mockup_guarda_prenda(uuid,uuid,jsonb)','nexus_mockup_quita_prenda(uuid)','nexus_mockup_prenda_mia(uuid)',
      'nexus_mockups_de(uuid)','nexus_mockup_mio(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
grant execute on function public.nuvoor_crm_mockups_disponible() to anon, authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '180 · Nuvoor CRM: mockups con foto real y link' as migracion,
       public.nuvoor_crm_mockups_disponible() as listo,
       (select count(*) from public.nexus_mockup_prendas) as fotos_del_negocio,
       (select count(*) from public.nexus_mockups) as mockups;
