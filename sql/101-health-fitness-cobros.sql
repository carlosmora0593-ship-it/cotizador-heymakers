-- ============================================================
--  101 · NUVOOR HEALTH & FITNESS · etapa 4: cobros, recibos, clases y membresías
--  26 dic 2026. Correr después del 96 (y del 73). Es seguro repetirlo.
--  No agregues aquí correos, nombres de pacientes ni llaves.
-- ============================================================
--  Qué agrega:
--   1. Cobros con folio propio de cada consultorio. Se registra cómo pagó
--      (efectivo, tarjeta o transferencia): Nuvoor no cobra tarjetas aquí.
--      Un cobro no se borra ni se cambia: se cancela con un motivo y queda
--      quién y cuándo.
--   2. Recibo sin datos clínicos: negocio, folio, fecha, a quién, conceptos,
--      total y forma de pago. Nunca motivos, notas ni diagnósticos.
--   3. Corte del día por forma de pago (dueño y recepción).
--   4. Clases con horario semanal, coach y cupo. Reservas por fecha: la base
--      no deja pasar el cupo aunque dos personas reserven al mismo tiempo.
--      Asistencia (asistió / no vino).
--   5. Planes de membresía que pone el consultorio (precio, días y clases) y
--      membresías vendidas, con sus clases usadas.
--
--  Quién ve qué:
--   - Cobros: el dueño y recepción ven todos; un profesional o coach ve los
--     que hizo y los de sus citas.
--   - Clases, reservas y membresías: quien ve la agenda. Clases y planes sólo
--     los cambia el dueño.
--   - Nada de esto se borra desde la app.
--
--  Lo que NO cambia: Imprenta, Restaurant, Store, facturas ni las tablas de
--  otros productos. La factura de un cobro va por otro paso (ver TAREA-SALUD.md).
-- ============================================================

begin;

-- ---------- Quién ve la caja: dueño y recepción ----------
create or replace function public.salud_ve_caja(p_cuenta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.rol_en(p_cuenta) = 'admin', false)
      or exists (select 1 from public.salud_profesionales p
                  where p.cuenta_id = p_cuenta and p.usuario_id = auth.uid() and p.activo and p.cargo = 'recepcion')
$$;
revoke all on function public.salud_ve_caja(uuid) from public, anon;
grant execute on function public.salud_ve_caja(uuid) to authenticated;

-- Las filas de equipo de quien entró (para «lo mío»).
create or replace function public.salud_mis_filas(p_cuenta uuid)
returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(p.id), '{}'::uuid[]) from public.salud_profesionales p
   where p.cuenta_id = p_cuenta and p.usuario_id = auth.uid() and p.activo
$$;
revoke all on function public.salud_mis_filas(uuid) from public, anon;
grant execute on function public.salud_mis_filas(uuid) to authenticated;

create or replace function public.salud_hoy()
returns date language sql stable as $$ select (now() at time zone 'America/Mexico_City')::date $$;
grant execute on function public.salud_hoy() to authenticated;

-- ---------- 1. Planes de membresía (los pone el consultorio) ----------
create table if not exists public.salud_membresia_planes (
  id         uuid          primary key default gen_random_uuid(),
  cuenta_id  uuid          not null references public.cuentas(id) on delete cascade,
  nombre     text          not null check (char_length(btrim(nombre)) between 2 and 80),
  precio     numeric(10,2) not null check (precio >= 0 and precio <= 1000000),
  dias       int           not null check (dias between 1 and 400),
  clases     int                    check (clases is null or clases between 1 and 500),  -- vacío: ilimitadas
  activo     boolean       not null default true,
  creado     timestamptz   not null default now(),
  unique (id, cuenta_id)
);
comment on table public.salud_membresia_planes is 'Planes de membresía de un consultorio. El precio lo pone el consultorio, no Nuvoor.';

create table if not exists public.salud_membresias (
  id            uuid          primary key default gen_random_uuid(),
  cuenta_id     uuid          not null references public.cuentas(id) on delete cascade,
  paciente_id   uuid          not null,
  plan_id       uuid          not null,
  nombre        text          not null default '',
  precio        numeric(10,2) not null default 0,
  inicia        date          not null default public.salud_hoy(),
  vence         date,
  clases_total  int,
  estado        text          not null default 'activa' check (estado in ('activa','cancelada')),
  motivo_cancela text         not null default '' check (char_length(motivo_cancela) <= 200),
  creado        timestamptz   not null default now(),
  creado_por    uuid                   default auth.uid(),
  unique (id, cuenta_id),
  foreign key (paciente_id, cuenta_id) references public.salud_pacientes(id, cuenta_id),
  foreign key (plan_id, cuenta_id)     references public.salud_membresia_planes(id, cuenta_id)
);
create index if not exists salud_membresias_paciente_idx on public.salud_membresias(paciente_id, vence);

-- La membresía copia del plan el nombre, el precio, los días y las clases al venderse:
-- si después cambia el plan, lo que ya se vendió queda igual.
create or replace function public.salud_membresia_valida()
returns trigger language plpgsql security definer set search_path = public as $$
declare pl public.salud_membresia_planes%rowtype;
begin
  if tg_op = 'INSERT' then
    select * into pl from public.salud_membresia_planes where id = new.plan_id and cuenta_id = new.cuenta_id;
    if pl.id is null or not pl.activo then raise exception 'Ese plan no está disponible.' using errcode = '22023'; end if;
    new.nombre := pl.nombre; new.precio := pl.precio; new.clases_total := pl.clases;
    new.vence := new.inicia + (pl.dias - 1); new.estado := 'activa'; new.motivo_cancela := '';
    new.creado := now(); new.creado_por := auth.uid();
    return new;
  end if;
  -- Después de venderla sólo se cancela, con motivo, y sólo el dueño.
  if (new.cuenta_id, new.paciente_id, new.plan_id, new.nombre, new.precio, new.inicia, new.vence, new.clases_total, new.creado, new.creado_por)
     is distinct from (old.cuenta_id, old.paciente_id, old.plan_id, old.nombre, old.precio, old.inicia, old.vence, old.clases_total, old.creado, old.creado_por) then
    raise exception 'Una membresía vendida no se cambia. Cancélala y vende otra.' using errcode = '42501';
  end if;
  if old.estado = 'cancelada' then raise exception 'Esa membresía ya está cancelada.' using errcode = '22023'; end if;
  if new.estado = 'cancelada' then
    if coalesce(public.rol_en(new.cuenta_id), '') <> 'admin' then raise exception 'Sólo el dueño cancela una membresía.' using errcode = '42501'; end if;
    if char_length(btrim(new.motivo_cancela)) < 5 then raise exception 'Escribe por qué se cancela.' using errcode = '22023'; end if;
  end if;
  return new;
end $$;
drop trigger if exists salud_membresia_valida on public.salud_membresias;
create trigger salud_membresia_valida before insert or update on public.salud_membresias
  for each row execute function public.salud_membresia_valida();

-- ---------- 2. Cobros ----------
create table if not exists public.salud_folios (
  cuenta_id uuid primary key references public.cuentas(id) on delete cascade,
  ultimo    int  not null default 0
);

create table if not exists public.salud_cobros (
  id             uuid          primary key default gen_random_uuid(),
  cuenta_id      uuid          not null references public.cuentas(id) on delete cascade,
  folio          int           not null default 0,
  paciente_id    uuid,
  cita_id        uuid                   references public.salud_citas(id),
  membresia_id   uuid,
  profesional_id uuid,
  conceptos      jsonb         not null check (jsonb_typeof(conceptos) = 'array' and jsonb_array_length(conceptos) between 1 and 30),
  total          numeric(12,2) not null default 0,
  iva            numeric(12,2) not null default 0,
  metodo         text          not null check (metodo in ('efectivo','tarjeta','transferencia')),
  recibido       numeric(12,2) not null default 0 check (recibido >= 0),
  cambio         numeric(12,2) not null default 0,
  referencia     text          not null default '' check (char_length(referencia) <= 40),
  estado         text          not null default 'pagado' check (estado in ('pagado','cancelado')),
  motivo_cancela text          not null default '' check (char_length(motivo_cancela) <= 200),
  cancelado_en   timestamptz,
  cancelado_por  uuid,
  creado         timestamptz   not null default now(),
  creado_por     uuid                   default auth.uid(),
  unique (cuenta_id, folio),
  foreign key (paciente_id, cuenta_id)    references public.salud_pacientes(id, cuenta_id),
  foreign key (membresia_id, cuenta_id)   references public.salud_membresias(id, cuenta_id),
  foreign key (profesional_id, cuenta_id) references public.salud_profesionales(id, cuenta_id)
);
create index if not exists salud_cobros_dia_idx on public.salud_cobros(cuenta_id, creado desc);
create index if not exists salud_cobros_cita_idx on public.salud_cobros(cita_id);
comment on table public.salud_cobros is
  'Cobros de un consultorio. Sólo conceptos, importes y forma de pago: nada clínico. No se borran; se cancelan con motivo.';
comment on column public.salud_cobros.referencia is
  'Folio de la transferencia o del voucher de la terminal. Nunca el número de una tarjeta.';

create or replace function public.salud_cobro_valido()
returns trigger language plpgsql security definer set search_path = public as $$
declare x jsonb; v_total numeric := 0; v_iva numeric := 0; v_imp numeric; v_cant numeric; v_precio numeric; v_tasa text;
        c public.salud_citas%rowtype; v_mem public.salud_membresias%rowtype; v_dia date;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.cuentas k where k.id = new.cuenta_id and k.producto = 'salud') then
      raise exception 'Este negocio no es de Health & Fitness.' using errcode = '42501';
    end if;
    -- Conceptos: texto corto, cantidad, precio con IVA incluido y su tasa.
    for x in select * from jsonb_array_elements(new.conceptos) loop
      if jsonb_typeof(x) <> 'object' then raise exception 'Concepto mal formado.' using errcode = '22023'; end if;
      if char_length(btrim(coalesce(x->>'concepto', ''))) not between 2 and 120 then
        raise exception 'Cada concepto lleva un nombre corto.' using errcode = '22023'; end if;
      begin v_cant := (x->>'cant')::numeric; v_precio := (x->>'precio')::numeric;
      exception when others then raise exception 'Cantidad o precio no válidos.' using errcode = '22023'; end;
      if v_cant is null or v_cant <= 0 or v_cant > 1000 or v_precio is null or v_precio < 0 or v_precio > 1000000 then
        raise exception 'Cantidad o precio no válidos.' using errcode = '22023'; end if;
      v_tasa := coalesce(x->>'iva', '16');
      if v_tasa not in ('0','16','exento') then raise exception 'El IVA es 16, 0 o exento.' using errcode = '22023'; end if;
      if x ? 'clave' and (x->>'clave') !~ '^\d{8}$' then raise exception 'La clave SAT lleva 8 números.' using errcode = '22023'; end if;
      v_imp := round(v_cant * v_precio, 2);
      v_total := v_total + v_imp;
      if v_tasa = '16' then v_iva := v_iva + round(v_imp - v_imp / 1.16, 2); end if;
    end loop;
    if v_total <= 0 then raise exception 'El cobro no tiene importe.' using errcode = '22023'; end if;
    if new.referencia ~ '\d{13,}' then
      raise exception 'No escribas el número de la tarjeta. Basta con el folio del voucher o de la transferencia.' using errcode = '22023';
    end if;
    -- Cita y membresía del mismo consultorio y del mismo paciente.
    if new.cita_id is not null then
      select * into c from public.salud_citas where id = new.cita_id;
      if c.id is null or c.cuenta_id <> new.cuenta_id then raise exception 'Esa cita no es de este consultorio.' using errcode = '42501'; end if;
      if new.paciente_id is null then new.paciente_id := c.paciente_id; end if;
      if new.paciente_id <> c.paciente_id then raise exception 'La cita es de otro paciente.' using errcode = '22023'; end if;
      if new.profesional_id is null then new.profesional_id := c.profesional_id; end if;
    end if;
    if new.membresia_id is not null then
      select * into v_mem from public.salud_membresias where id = new.membresia_id and cuenta_id = new.cuenta_id;
      if new.paciente_id is null then new.paciente_id := v_mem.paciente_id; end if;
      if v_mem.paciente_id <> new.paciente_id then raise exception 'La membresía es de otra persona.' using errcode = '22023'; end if;
    end if;
    new.total := v_total; new.iva := v_iva;
    if new.metodo = 'efectivo' then
      if new.recibido = 0 then new.recibido := v_total; end if;
      if new.recibido < v_total then raise exception 'Lo recibido no cubre el total.' using errcode = '22023'; end if;
      new.cambio := new.recibido - v_total;
    else
      new.recibido := v_total; new.cambio := 0;
    end if;
    new.estado := 'pagado'; new.motivo_cancela := ''; new.cancelado_en := null; new.cancelado_por := null;
    new.creado := now(); new.creado_por := auth.uid();
    -- Folio propio del consultorio, sin huecos por carreras: se toma con candado.
    insert into public.salud_folios(cuenta_id, ultimo) values (new.cuenta_id, 1)
      on conflict (cuenta_id) do update set ultimo = public.salud_folios.ultimo + 1
      returning ultimo into new.folio;
    return new;
  end if;

  -- UPDATE: sólo cancelar, una vez, con motivo.
  if (new.cuenta_id, new.folio, new.paciente_id, new.cita_id, new.membresia_id, new.profesional_id, new.conceptos, new.total, new.iva,
      new.metodo, new.recibido, new.cambio, new.referencia, new.creado, new.creado_por)
     is distinct from
     (old.cuenta_id, old.folio, old.paciente_id, old.cita_id, old.membresia_id, old.profesional_id, old.conceptos, old.total, old.iva,
      old.metodo, old.recibido, old.cambio, old.referencia, old.creado, old.creado_por) then
    raise exception 'Un cobro no se cambia. Cancélalo con un motivo y haz otro.' using errcode = '42501';
  end if;
  if old.estado = 'cancelado' then raise exception 'Ese cobro ya está cancelado.' using errcode = '22023'; end if;
  if new.estado = 'cancelado' then
    v_dia := (old.creado at time zone 'America/Mexico_City')::date;
    -- El dueño cancela cualquiera; quien lo hizo, sólo el mismo día.
    if not (coalesce(public.rol_en(new.cuenta_id), '') = 'admin' or (old.creado_por = auth.uid() and v_dia = public.salud_hoy())) then
      raise exception 'Sólo el dueño cancela un cobro de otro día.' using errcode = '42501';
    end if;
    if char_length(btrim(new.motivo_cancela)) < 5 then raise exception 'Escribe por qué se cancela.' using errcode = '22023'; end if;
    new.cancelado_en := now(); new.cancelado_por := auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists salud_cobro_valido on public.salud_cobros;
create trigger salud_cobro_valido before insert or update on public.salud_cobros
  for each row execute function public.salud_cobro_valido();

-- Nada de esto se borra, ni con permisos de más.
create or replace function public.salud_no_se_borra()
returns trigger language plpgsql as $$
begin
  raise exception 'Esto no se borra: queda como registro. Cancélalo o archívalo.' using errcode = '42501';
end $$;

-- ---------- 3. Clases y reservas ----------
create table if not exists public.salud_clases (
  id        uuid        primary key default gen_random_uuid(),
  cuenta_id uuid        not null references public.cuentas(id) on delete cascade,
  nombre    text        not null check (char_length(btrim(nombre)) between 2 and 80),
  coach_id  uuid        not null,
  dia       smallint    not null check (dia between 0 and 6),   -- 0 domingo … 6 sábado
  hora      time        not null,
  minutos   int         not null check (minutos between 15 and 240),
  cupo      int         not null check (cupo between 1 and 200),
  sala      text        not null default '' check (char_length(sala) <= 40),
  activo    boolean     not null default true,
  creado    timestamptz not null default now(),
  unique (id, cuenta_id),
  foreign key (coach_id, cuenta_id) references public.salud_profesionales(id, cuenta_id)
);
create index if not exists salud_clases_cuenta_idx on public.salud_clases(cuenta_id, dia, hora);

create or replace function public.salud_clase_valida()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.salud_profesionales p
                  where p.id = new.coach_id and p.cuenta_id = new.cuenta_id and p.activo and p.da_clases) then
    raise exception 'Elige a alguien del equipo que dé clases.' using errcode = '22023';
  end if;
  new.nombre := btrim(new.nombre);
  return new;
end $$;
drop trigger if exists salud_clase_valida on public.salud_clases;
create trigger salud_clase_valida before insert or update on public.salud_clases
  for each row execute function public.salud_clase_valida();

create table if not exists public.salud_reservas (
  id           uuid        primary key default gen_random_uuid(),
  cuenta_id    uuid        not null references public.cuentas(id) on delete cascade,
  clase_id     uuid        not null,
  fecha        date        not null,
  paciente_id  uuid        not null,
  membresia_id uuid,
  estado       text        not null default 'reservada' check (estado in ('reservada','asistio','falto','cancelada')),
  origen       text        not null default 'nuvoor' check (origen in ('nuvoor','crm')),
  creado       timestamptz not null default now(),
  creado_por   uuid                 default auth.uid(),
  foreign key (clase_id, cuenta_id)     references public.salud_clases(id, cuenta_id),
  foreign key (paciente_id, cuenta_id)  references public.salud_pacientes(id, cuenta_id),
  foreign key (membresia_id, cuenta_id) references public.salud_membresias(id, cuenta_id)
);
create unique index if not exists salud_reservas_una_vez
  on public.salud_reservas(clase_id, fecha, paciente_id) where estado <> 'cancelada';
create index if not exists salud_reservas_clase_idx on public.salud_reservas(clase_id, fecha);
create index if not exists salud_reservas_membresia_idx on public.salud_reservas(membresia_id) where estado <> 'cancelada';

-- Clases usadas de una membresía: reservadas, a las que fue y a las que no vino.
create or replace function public.salud_membresia_usadas(p_membresia uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.salud_reservas r
   where r.membresia_id = p_membresia and r.estado in ('reservada','asistio','falto')
$$;
revoke all on function public.salud_membresia_usadas(uuid) from public, anon;
grant execute on function public.salud_membresia_usadas(uuid) to authenticated;

create or replace function public.salud_reserva_valida()
returns trigger language plpgsql security definer set search_path = public as $$
declare cl public.salud_clases%rowtype; m public.salud_membresias%rowtype; ocupados int;
begin
  select * into cl from public.salud_clases where id = new.clase_id and cuenta_id = new.cuenta_id;
  if tg_op = 'INSERT' then
    if cl.id is null or not cl.activo then raise exception 'Esa clase no está disponible.' using errcode = '22023'; end if;
    if extract(dow from new.fecha)::int <> cl.dia then raise exception 'Esa clase no es ese día.' using errcode = '22023'; end if;
    if new.fecha < public.salud_hoy() then raise exception 'No se reserva una clase que ya pasó.' using errcode = '22023'; end if;
    if new.fecha > public.salud_hoy() + 90 then raise exception 'Se reserva con hasta 90 días.' using errcode = '22023'; end if;
    new.estado := 'reservada'; new.creado := now(); new.creado_por := auth.uid();
  else
    if (new.cuenta_id, new.clase_id, new.fecha, new.paciente_id, new.membresia_id, new.origen, new.creado, new.creado_por)
       is distinct from (old.cuenta_id, old.clase_id, old.fecha, old.paciente_id, old.membresia_id, old.origen, old.creado, old.creado_por) then
      raise exception 'Una reserva sólo cambia de estado. Cancélala y haz otra.' using errcode = '42501';
    end if;
    if old.estado = 'cancelada' then raise exception 'Esa reserva ya está cancelada.' using errcode = '22023'; end if;
    if new.estado in ('asistio','falto') and new.fecha > public.salud_hoy() then
      raise exception 'La asistencia se marca el día de la clase.' using errcode = '22023';
    end if;
    if new.estado = old.estado or new.estado = 'cancelada' then return new; end if;
  end if;

  if new.estado <> 'cancelada' and tg_op = 'INSERT' then
    -- El cupo: con candado por clase y fecha, para que dos reservas al mismo tiempo no lo pasen.
    perform pg_advisory_xact_lock(hashtextextended(new.clase_id::text || '/' || new.fecha::text, 101));
    select count(*) into ocupados from public.salud_reservas r
     where r.clase_id = new.clase_id and r.fecha = new.fecha and r.estado <> 'cancelada';
    if ocupados >= cl.cupo then raise exception 'La clase ya está llena.' using errcode = '23P01'; end if;
    if new.membresia_id is not null then
      perform pg_advisory_xact_lock(hashtextextended(new.membresia_id::text, 101));
      select * into m from public.salud_membresias where id = new.membresia_id and cuenta_id = new.cuenta_id;
      if m.paciente_id <> new.paciente_id then raise exception 'La membresía es de otra persona.' using errcode = '22023'; end if;
      if m.estado <> 'activa' then raise exception 'Esa membresía está cancelada.' using errcode = '22023'; end if;
      if new.fecha < m.inicia or new.fecha > m.vence then raise exception 'La membresía no cubre esa fecha.' using errcode = '22023'; end if;
      if m.clases_total is not null and public.salud_membresia_usadas(m.id) >= m.clases_total then
        raise exception 'A esa membresía ya no le quedan clases.' using errcode = '22023';
      end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists salud_reserva_valida on public.salud_reservas;
create trigger salud_reserva_valida before insert or update on public.salud_reservas
  for each row execute function public.salud_reserva_valida();

-- Los que no borran (ahora que existen todas las tablas).
do $$ declare t text; begin
  foreach t in array array['salud_cobros','salud_membresias','salud_membresia_planes','salud_clases','salud_reservas'] loop
    execute format('drop trigger if exists %1$s_no_se_borra on public.%1$s', t);
    execute format('create trigger %1$s_no_se_borra before delete on public.%1$s for each row execute function public.salud_no_se_borra()', t);
  end loop;
end $$;

-- ---------- Permisos (RLS) ----------
alter table public.salud_folios           enable row level security;
alter table public.salud_cobros           enable row level security;
alter table public.salud_membresia_planes enable row level security;
alter table public.salud_membresias       enable row level security;
alter table public.salud_clases           enable row level security;
alter table public.salud_reservas         enable row level security;
-- salud_folios: sólo lo toca el trigger (sin políticas = nadie desde la app).

drop policy if exists salud_cobros_ver on public.salud_cobros;
drop policy if exists salud_cobros_crear on public.salud_cobros;
drop policy if exists salud_cobros_cancelar on public.salud_cobros;
create policy salud_cobros_ver on public.salud_cobros for select using (
  public.salud_ve_caja(cuenta_id) or creado_por = auth.uid() or profesional_id = any (public.salud_mis_filas(cuenta_id)));
create policy salud_cobros_crear on public.salud_cobros for insert with check (public.salud_ve_agenda(cuenta_id));
create policy salud_cobros_cancelar on public.salud_cobros for update
  using (public.salud_ve_caja(cuenta_id) or creado_por = auth.uid()) with check (public.salud_ve_agenda(cuenta_id));
grant select, insert, update on public.salud_cobros to authenticated;

do $$ declare t text; begin
  foreach t in array array['salud_membresia_planes','salud_clases'] loop
    execute format('drop policy if exists %1$s_ver on public.%1$s', t);
    execute format('drop policy if exists %1$s_crear on public.%1$s', t);
    execute format('drop policy if exists %1$s_cambiar on public.%1$s', t);
    execute format('create policy %1$s_ver on public.%1$s for select using (public.salud_ve_agenda(cuenta_id))', t);
    execute format($p$create policy %1$s_crear on public.%1$s for insert with check (public.rol_en(cuenta_id) = 'admin'
                      and exists (select 1 from public.cuentas c where c.id = cuenta_id and c.producto = 'salud'))$p$, t);
    execute format($p$create policy %1$s_cambiar on public.%1$s for update using (public.rol_en(cuenta_id) = 'admin') with check (public.rol_en(cuenta_id) = 'admin')$p$, t);
    execute format('grant select, insert, update on public.%1$s to authenticated', t);
  end loop;
  foreach t in array array['salud_membresias','salud_reservas'] loop
    execute format('drop policy if exists %1$s_ver on public.%1$s', t);
    execute format('drop policy if exists %1$s_crear on public.%1$s', t);
    execute format('drop policy if exists %1$s_cambiar on public.%1$s', t);
    execute format('create policy %1$s_ver on public.%1$s for select using (public.salud_ve_agenda(cuenta_id))', t);
    execute format('create policy %1$s_crear on public.%1$s for insert with check (public.salud_ve_agenda(cuenta_id))', t);
    execute format('create policy %1$s_cambiar on public.%1$s for update using (public.salud_ve_agenda(cuenta_id)) with check (public.salud_ve_agenda(cuenta_id))', t);
    execute format('grant select, insert, update on public.%1$s to authenticated', t);
  end loop;
end $$;

-- Membresías con sus clases usadas (con los permisos de quien pregunta).
create or replace function public.salud_membresias_de(p_cuenta uuid)
returns table (id uuid, paciente_id uuid, plan_id uuid, nombre text, precio numeric, inicia date, vence date, clases_total int, estado text, creado timestamptz, usadas int)
language sql stable security invoker set search_path = public as $$
  select m.id, m.paciente_id, m.plan_id, m.nombre, m.precio, m.inicia, m.vence, m.clases_total, m.estado, m.creado,
         (select count(*)::int from public.salud_reservas r where r.membresia_id = m.id and r.estado in ('reservada','asistio','falto'))
    from public.salud_membresias m where m.cuenta_id = p_cuenta order by m.vence desc
$$;
revoke all on function public.salud_membresias_de(uuid) from public, anon;
grant execute on function public.salud_membresias_de(uuid) to authenticated;

-- ---------- Recibo (sin nada clínico) ----------
-- Corre con los permisos de quien lo pide: si no puede ver el cobro, no hay recibo.
create or replace function public.salud_recibo(p_cobro uuid)
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'negocio', k.nombre, 'folio', c.folio, 'fecha', c.creado,
    'para', coalesce(p.nombre, 'Público en general'),
    'atendio', coalesce(pr.nombre, ''),
    'conceptos', (select jsonb_agg(jsonb_build_object('concepto', x->>'concepto', 'cant', (x->>'cant')::numeric,
                         'precio', (x->>'precio')::numeric, 'iva', coalesce(x->>'iva', '16'))) from jsonb_array_elements(c.conceptos) x),
    'total', c.total, 'iva', c.iva, 'metodo', c.metodo, 'recibido', c.recibido, 'cambio', c.cambio, 'referencia', c.referencia,
    'estado', c.estado, 'motivo_cancela', c.motivo_cancela, 'cancelado_en', c.cancelado_en)
  from public.salud_cobros c
  join public.cuentas k on k.id = c.cuenta_id
  left join public.salud_pacientes p on p.id = c.paciente_id and p.cuenta_id = c.cuenta_id
  left join public.salud_profesionales pr on pr.id = c.profesional_id and pr.cuenta_id = c.cuenta_id
  where c.id = p_cobro
$$;
revoke all on function public.salud_recibo(uuid) from public, anon;
grant execute on function public.salud_recibo(uuid) to authenticated;

-- ---------- Corte del día ----------
create or replace function public.salud_corte(p_cuenta uuid, p_dia date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.salud_ve_caja(p_cuenta) then raise exception 'El corte lo ven el dueño y recepción.' using errcode = '42501'; end if;
  select jsonb_build_object(
    'dia', p_dia,
    'cobros', count(*) filter (where estado = 'pagado'),
    'cancelados', count(*) filter (where estado = 'cancelado'),
    'total', coalesce(sum(total) filter (where estado = 'pagado'), 0),
    'efectivo', coalesce(sum(total) filter (where estado = 'pagado' and metodo = 'efectivo'), 0),
    'tarjeta', coalesce(sum(total) filter (where estado = 'pagado' and metodo = 'tarjeta'), 0),
    'transferencia', coalesce(sum(total) filter (where estado = 'pagado' and metodo = 'transferencia'), 0))
  into r
  from public.salud_cobros
  where cuenta_id = p_cuenta and (creado at time zone 'America/Mexico_City')::date = p_dia;
  return r;
end $$;
revoke all on function public.salud_corte(uuid, date) from public, anon;
grant execute on function public.salud_corte(uuid, date) to authenticated;

-- ---------- Señal para el Lab ----------
create or replace function public.nuvoor_health_cobros_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_health_cobros_disponible() from public, anon;
grant execute on function public.nuvoor_health_cobros_disponible() to authenticated;

commit;
