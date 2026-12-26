-- ============================================================
--  97 · NUVOOR HEALTH & FITNESS · EXPEDIENTE POR ÁREA (etapa 2)
--  26 dic 2026. Correr después del 96. Es seguro repetirlo.
--  No agregues aquí correos, nombres de pacientes ni llaves.
-- ============================================================
--  Qué agrega:
--   1. Cada nota del expediente es de un área (nutrición, odontología,
--      psicología, medicina general, fisioterapia, optometría, podología).
--   2. Quién la ve, en la base:
--      · El profesional de esa área.
--      · El dueño, en todas las áreas MENOS psicología.
--      · Psicología sólo la ven los psicólogos del consultorio. Una nota
--        marcada como privada sólo la ve quien la escribió.
--      · Recepción y coaches no ven el expediente.
--   3. Sólo el profesional del área escribe en ella, y sólo si el paciente
--      ya tiene registrado su consentimiento y está en esa área.
--   4. Alergias del paciente (a medicamentos y a alimentos). No se borran:
--      se retiran con motivo, y queda quién y cuándo.
--   5. Una receta no se guarda si lleva un medicamento al que el paciente
--      es alérgico. Lo revisa la base al guardar, aunque alguien se salte
--      la pantalla.
--   6. Archivos del expediente (estudios, fotos) en un espacio privado de
--      Supabase. Se abren con un enlace que vence en minutos.
--   7. La bitácora de quién abrió el expediente ahora dice qué área.
--   8. Nada del expediente ni de la bitácora se borra: ni una nota, ni
--      borrando al paciente, ni borrando el negocio completo.
--
--  Lo que NO cambia: agenda, pacientes, equipo, Imprenta, Restaurant, Store.
-- ============================================================

begin;

do $$
begin
  if to_regprocedure('public.salud_yo(uuid)') is null then
    raise exception 'Primero corre el SQL 96 (Health & Fitness base).';
  end if;
end $$;

-- ---------- 1. El área de cada nota ----------
alter table public.salud_notas add column if not exists area text not null default 'nutricion';
alter table public.salud_notas add column if not exists privada boolean not null default false;
alter table public.salud_notas drop constraint if exists salud_notas_area_valida;
alter table public.salud_notas add constraint salud_notas_area_valida check (area = any (public.salud_areas_validas()));
alter table public.salud_notas drop constraint if exists salud_notas_tipo_check;
alter table public.salud_notas add constraint salud_notas_tipo_check
  check (tipo in ('nota','medicion','plan','correccion','consulta','receta','escala'));
alter table public.salud_notas drop constraint if exists salud_notas_privada_psico;
alter table public.salud_notas add constraint salud_notas_privada_psico check (not privada or area = 'psicologia');
create index if not exists salud_notas_area_idx on public.salud_notas(paciente_id, area, creado);

alter table public.salud_accesos add column if not exists area text not null default '';
alter table public.salud_accesos drop constraint if exists salud_accesos_accion_check;
alter table public.salud_accesos add constraint salud_accesos_accion_check check (accion in ('abrir','escribir','imprimir','archivo'));

-- La cédula profesional va impresa en la receta.
alter table public.salud_profesionales add column if not exists cedula text not null default '' check (char_length(cedula) <= 20);

-- ---------- 2. Quién ve y quién escribe cada área ----------
create or replace function public.salud_es_de_area(p_cuenta uuid, p_area text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.salud_profesionales p
                  where p.cuenta_id = p_cuenta and p.usuario_id = auth.uid()
                    and p.activo and p.cargo = 'profesional' and p.area = p_area)
$$;
create or replace function public.salud_ve_area(p_cuenta uuid, p_area text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.salud_es_de_area(p_cuenta, p_area)
      or (coalesce(public.rol_en(p_cuenta) = 'admin', false) and p_area <> 'psicologia')
$$;
revoke all on function public.salud_es_de_area(uuid, text) from public, anon;
revoke all on function public.salud_ve_area(uuid, text) from public, anon;
grant execute on function public.salud_es_de_area(uuid, text) to authenticated;
grant execute on function public.salud_ve_area(uuid, text) to authenticated;

drop policy if exists salud_notas_ver on public.salud_notas;
drop policy if exists salud_notas_crear on public.salud_notas;
create policy salud_notas_ver on public.salud_notas
  for select using (public.salud_ve_area(cuenta_id, area) and (not privada or autor = auth.uid()));
create policy salud_notas_crear on public.salud_notas
  for insert with check (public.salud_es_de_area(cuenta_id, area));

drop policy if exists salud_accesos_ver on public.salud_accesos;
create policy salud_accesos_ver on public.salud_accesos
  for select using (case when area = '' then public.salud_ve_expediente(cuenta_id) else public.salud_ve_area(cuenta_id, area) end);

-- ---------- 4. Alergias ----------
create table if not exists public.salud_alergias (
  id            uuid        primary key default gen_random_uuid(),
  cuenta_id     uuid        not null references public.cuentas(id) on delete cascade,
  paciente_id   uuid        not null,
  tipo          text        not null check (tipo in ('medicamento','alimento','otro')),
  clave         text        not null check (clave ~ '^[a-z0-9_]{2,40}$'),
  nombre        text        not null check (char_length(btrim(nombre)) between 2 and 80),
  nota          text        not null default '' check (char_length(nota) <= 200),
  creado        timestamptz not null default now(),
  creado_por    uuid        not null default auth.uid(),
  retirada_en   timestamptz,
  retirada_por  uuid,
  motivo_retiro text        not null default '' check (char_length(motivo_retiro) <= 200),
  foreign key (paciente_id, cuenta_id) references public.salud_pacientes(id, cuenta_id) on delete cascade
);
create unique index if not exists salud_alergias_viva_unica on public.salud_alergias(paciente_id, tipo, clave) where retirada_en is null;
create index if not exists salud_alergias_paciente_idx on public.salud_alergias(paciente_id);
alter table public.salud_alergias enable row level security;
revoke all on public.salud_alergias from public, anon;
grant select, insert, update on public.salud_alergias to authenticated;
drop policy if exists salud_alergias_ver on public.salud_alergias;
drop policy if exists salud_alergias_crear on public.salud_alergias;
drop policy if exists salud_alergias_retirar on public.salud_alergias;
-- Las ve quien ve el expediente (dueño y profesionales de cualquier área): todos deben saberlas.
create policy salud_alergias_ver on public.salud_alergias for select using (public.salud_ve_expediente(cuenta_id));
create policy salud_alergias_crear on public.salud_alergias for insert with check (public.salud_ve_expediente(cuenta_id));
create policy salud_alergias_retirar on public.salud_alergias for update
  using (public.salud_ve_expediente(cuenta_id)) with check (public.salud_ve_expediente(cuenta_id));

create or replace function public.salud_alergia_valida()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.creado := now(); new.creado_por := auth.uid(); new.retirada_en := null; new.retirada_por := null; new.motivo_retiro := '';
    return new;
  end if;
  -- Sólo se puede retirar, una vez, con motivo.
  if old.retirada_en is not null then raise exception 'Esa alergia ya estaba retirada.' using errcode = '42501'; end if;
  if new.retirada_en is null or char_length(btrim(new.motivo_retiro)) < 3 then
    raise exception 'Para quitar una alergia escribe el motivo.' using errcode = '22023';
  end if;
  if (new.cuenta_id, new.paciente_id, new.tipo, new.clave, new.nombre, new.nota, new.creado, new.creado_por)
     is distinct from (old.cuenta_id, old.paciente_id, old.tipo, old.clave, old.nombre, old.nota, old.creado, old.creado_por) then
    raise exception 'Una alergia no se edita: retírala y registra la correcta.' using errcode = '42501';
  end if;
  new.retirada_en := now(); new.retirada_por := auth.uid();
  return new;
end $$;
drop trigger if exists salud_alergia_valida on public.salud_alergias;
create trigger salud_alergia_valida before insert or update on public.salud_alergias
  for each row execute function public.salud_alergia_valida();

-- Medicamentos que la base conoce, con su grupo de alergia.
create table if not exists public.salud_medicamentos_base (
  clave   text primary key,
  nombre  text not null,
  grupos  text[] not null default '{}'
);
alter table public.salud_medicamentos_base enable row level security;
revoke all on public.salud_medicamentos_base from public, anon;
grant select on public.salud_medicamentos_base to authenticated;
drop policy if exists salud_medicamentos_base_ver on public.salud_medicamentos_base;
create policy salud_medicamentos_base_ver on public.salud_medicamentos_base for select using (true);
insert into public.salud_medicamentos_base(clave, nombre, grupos) values
 ('para','Paracetamol 500 mg tableta','{}'),('ibu','Ibuprofeno 400 mg tableta','{aines}'),('napro','Naproxeno 250 mg tableta','{aines}'),
 ('diclo','Diclofenaco 100 mg tableta','{aines}'),('keto','Ketorolaco 10 mg tableta','{aines}'),('metam','Metamizol 500 mg tableta','{metamizol}'),
 ('amox','Amoxicilina 500 mg cápsula','{penicilina}'),('amoxc','Amoxicilina con ácido clavulánico 875/125 mg tableta','{penicilina}'),
 ('cefa','Cefalexina 500 mg cápsula','{cefalosporina}'),('azit','Azitromicina 500 mg tableta','{macrolido}'),('clari','Claritromicina 500 mg tableta','{macrolido}'),
 ('cipro','Ciprofloxacino 500 mg tableta','{quinolona}'),('doxi','Doxiciclina 100 mg cápsula','{tetraciclina}'),
 ('tmp','Trimetoprima con sulfametoxazol 160/800 mg tableta','{sulfas}'),
 ('nitro','Nitrofurantoína 100 mg cápsula','{}'),('lora','Loratadina 10 mg tableta','{}'),('ome','Omeprazol 20 mg cápsula','{}'),
 ('butil','Butilhioscina 10 mg tableta','{}'),('metf','Metformina 850 mg tableta','{}'),('losa','Losartán 50 mg tableta','{}'),
 ('salb','Salbutamol 100 mcg inhalador','{}')
on conflict (clave) do update set nombre = excluded.nombre, grupos = excluded.grupos;

-- Familias de alergia de un medicamento: las de la lista y, si se escribió a mano, las que se
-- reconocen por el nombre genérico o por algunos nombres comerciales. NO es una lista completa:
-- la pantalla lo dice. La misma lista está en public/salud/js/alergias.js.
create or replace function public.salud_slug(p text)
returns text language sql immutable as $$
  select left(btrim(regexp_replace(translate(lower(coalesce(p, '')), 'áéíóúüñàèìòù', 'aeiouunaeiou'), '[^a-z0-9]+', '_', 'g'), '_'), 40)
$$;
create or replace function public.salud_grupos_de(p_clave text, p_nombre text)
returns text[] language sql stable security definer set search_path = public as $$
  with n as (select translate(lower(coalesce(p_nombre, '')), 'áéíóúüñàèìòù', 'aeiouunaeiou') as t)
  select array(select distinct g from (
    select unnest(m.grupos) g from public.salud_medicamentos_base m where m.clave = p_clave
    union all select 'penicilina' from n where t ~ '(penicil|amoxicil|ampicil|dicloxacil|oxacil|piperacil|bencilpenic|augmentin|amoxil|clavulin|pentrexyl)'
    union all select 'cefalosporina' from n where t ~ '((^|[^a-z])cef|keflex)'
    union all select 'sulfas' from n where t ~ '(sulfa|bactrim|septrin)'
    union all select 'macrolido' from n where t ~ '(azitromic|claritromic|eritromic)'
    union all select 'quinolona' from n where t ~ '(floxacin|ciproxina)'
    union all select 'tetraciclina' from n where t ~ '(tetraciclin|doxiciclin|minociclin)'
    union all select 'aines' from n where t ~ '(ibuprof|naprox|diclofen|ketorol|aspirin|acetilsalic|meloxic|indomet|ketoprof|piroxic|celecox|nimesul|advil|motrin|flanax|dolac|voltaren|cataflam)'
    union all select 'metamizol' from n where t ~ '(metamizol|dipiron|melubrina|prodolina)'
  ) x)
$$;
create or replace function public.salud_familias()
returns text[] language sql immutable as $$
  select array['penicilina','cefalosporina','sulfas','macrolido','quinolona','tetraciclina','aines','metamizol']::text[]
$$;
revoke all on function public.salud_grupos_de(text, text) from public, anon, authenticated;

-- ---------- 3 y 5. Al escribir una nota ----------
create or replace function public.salud_nota_valida()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_pac public.salud_pacientes%rowtype; v_choca text; v_nombre text;
begin
  new.creado := now();
  new.autor := auth.uid();
  select * into v_pac from public.salud_pacientes where id = new.paciente_id and cuenta_id = new.cuenta_id;
  if not found then raise exception 'Ese paciente no es de este consultorio.' using errcode = '22023'; end if;
  if new.tipo <> 'correccion' and v_pac.consentimiento_en is null then
    raise exception 'Falta registrar el consentimiento del paciente antes de escribir en su expediente.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.salud_paciente_areas a where a.paciente_id = new.paciente_id and a.area = new.area) then
    raise exception 'El paciente todavía no está en esa área. Agrégalo primero.' using errcode = '22023';
  end if;
  if new.corrige_a is not null and not exists (
       select 1 from public.salud_notas n where n.id = new.corrige_a and n.paciente_id = new.paciente_id and n.area = new.area) then
    raise exception 'La corrección debe apuntar a una nota del mismo paciente y de la misma área.' using errcode = '22023';
  end if;
  if new.cita_id is not null and not exists (
       select 1 from public.salud_citas c where c.id = new.cita_id and c.paciente_id = new.paciente_id) then
    raise exception 'Esa cita es de otro paciente.' using errcode = '22023';
  end if;
  select coalesce(nullif(btrim(p.nombre), ''), '') into v_nombre from public.salud_profesionales p
   where p.cuenta_id = new.cuenta_id and p.usuario_id = auth.uid() and p.area = new.area limit 1;
  new.autor_nombre := left(coalesce(nullif(v_nombre, ''), (select nombre from public.perfiles where id = auth.uid()), ''), 120);
  -- La receta no lleva nada a lo que el paciente sea alérgico.
  if new.tipo = 'receta' then
    if jsonb_typeof(new.cuerpo->'medicamentos') <> 'array' or jsonb_array_length(new.cuerpo->'medicamentos') = 0 then
      raise exception 'La receta no lleva medicamentos.' using errcode = '22023';
    end if;
    -- Choca por familia, o (para una alergia fuera de las familias) si el nombre la contiene.
    select string_agg(distinct a.nombre, ', ') into v_choca
      from jsonb_array_elements(new.cuerpo->'medicamentos') m
      join public.salud_alergias a on a.paciente_id = new.paciente_id and a.tipo = 'medicamento' and a.retirada_en is null
     where a.clave = any (public.salud_grupos_de(coalesce(m->>'clave',''), coalesce(m->>'nombre','')))
        or (not (a.clave = any (public.salud_familias())) and char_length(a.clave) >= 4
            and position(a.clave in public.salud_slug(m->>'nombre')) > 0);
    if v_choca is not null then
      raise exception 'No se guardó: el paciente es alérgico a %.', v_choca using errcode = '22023', hint = 'ALERGIA';
    end if;
  end if;
  insert into public.salud_accesos (cuenta_id, paciente_id, usuario_id, accion, area)
    values (new.cuenta_id, new.paciente_id, auth.uid(), 'escribir', new.area);
  return new;
end $$;

-- ---------- 8. Nada del expediente se borra ----------
create or replace function public.salud_no_se_borra()
returns trigger language plpgsql as $$
begin
  raise exception 'El expediente clínico se conserva: no se borra.' using errcode = '42501';
end $$;
-- Una nota sólo cambia en una cosa: si se cancela la cita a la que apuntaba, pierde esa liga.
create or replace function public.salud_nota_no_cambia()
returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.cita_id is null and old.cita_id is not null
     and (to_jsonb(new) - 'cita_id') = (to_jsonb(old) - 'cita_id') then
    return new;
  end if;
  raise exception 'El expediente clínico se conserva: una nota no se edita ni se borra. Escribe una corrección.' using errcode = '42501';
end $$;
drop trigger if exists salud_notas_no_se_borra on public.salud_notas;
create trigger salud_notas_no_se_borra before delete or update on public.salud_notas
  for each row execute function public.salud_nota_no_cambia();
drop trigger if exists salud_accesos_no_se_borra on public.salud_accesos;
create trigger salud_accesos_no_se_borra before delete or update on public.salud_accesos
  for each row execute function public.salud_no_se_borra();
drop trigger if exists salud_alergias_no_se_borra on public.salud_alergias;
create trigger salud_alergias_no_se_borra before delete on public.salud_alergias
  for each row execute function public.salud_no_se_borra();

-- ---------- 6. Archivos del expediente ----------
create table if not exists public.salud_archivos (
  id           uuid        primary key default gen_random_uuid(),
  cuenta_id    uuid        not null references public.cuentas(id) on delete cascade,
  paciente_id  uuid        not null,
  area         text        not null check (area = any (public.salud_areas_validas())),
  ruta         text        not null unique,
  nombre       text        not null check (char_length(nombre) between 1 and 120),
  tipo         text        not null check (tipo in ('application/pdf','image/jpeg','image/png','image/webp')),
  bytes        int         not null check (bytes between 1 and 10485760),
  creado       timestamptz not null default now(),
  creado_por   uuid        not null default auth.uid(),
  foreign key (paciente_id, cuenta_id) references public.salud_pacientes(id, cuenta_id) on delete cascade,
  check (ruta = cuenta_id::text || '/' || paciente_id::text || '/' || area || '/' || id::text)
);
create index if not exists salud_archivos_paciente_idx on public.salud_archivos(paciente_id, area);
alter table public.salud_archivos enable row level security;
revoke all on public.salud_archivos from public, anon;
grant select, insert on public.salud_archivos to authenticated;
drop policy if exists salud_archivos_ver on public.salud_archivos;
drop policy if exists salud_archivos_crear on public.salud_archivos;
create policy salud_archivos_ver on public.salud_archivos for select using (public.salud_ve_area(cuenta_id, area));
create policy salud_archivos_crear on public.salud_archivos for insert with check (public.salud_es_de_area(cuenta_id, area));
drop trigger if exists salud_archivos_no_se_borra on public.salud_archivos;
create trigger salud_archivos_no_se_borra before delete or update on public.salud_archivos
  for each row execute function public.salud_no_se_borra();

-- El espacio privado en Supabase Storage (sólo si existe, como en Supabase).
do $$
begin
  if to_regclass('storage.objects') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('salud-expedientes', 'salud-expedientes', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp'])
      on conflict (id) do update set public = false, file_size_limit = 10485760,
        allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/webp'];
    execute 'drop policy if exists salud_exp_leer on storage.objects';
    execute 'drop policy if exists salud_exp_subir on storage.objects';
    -- Se lee un archivo sólo si su registro en salud_archivos se puede ver.
    execute $p$create policy salud_exp_leer on storage.objects for select to authenticated
      using (bucket_id = 'salud-expedientes' and exists (select 1 from public.salud_archivos a where a.ruta = name))$p$;
    -- Se sube sólo a una ruta ya registrada por quien es de esa área.
    execute $p$create policy salud_exp_subir on storage.objects for insert to authenticated
      with check (bucket_id = 'salud-expedientes' and exists (select 1 from public.salud_archivos a
                  where a.ruta = name and a.creado_por = auth.uid() and public.salud_es_de_area(a.cuenta_id, a.area)))$p$;
  end if;
end $$;

-- ---------- 7. Abrir el expediente de un área (queda en la bitácora) ----------
create or replace function public.salud_expediente_area(p_paciente uuid, p_area text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_cuenta uuid; v jsonb;
begin
  select cuenta_id into v_cuenta from public.salud_pacientes where id = p_paciente;
  if v_cuenta is null or not public.salud_ve_area(v_cuenta, p_area) then
    raise exception 'Este expediente sólo lo ven los profesionales de esa área.' using errcode = '42501';
  end if;
  insert into public.salud_accesos (cuenta_id, paciente_id, usuario_id, accion, area)
    values (v_cuenta, p_paciente, auth.uid(), 'abrir', p_area);
  select jsonb_build_object(
    'notas', coalesce((select jsonb_agg(to_jsonb(n) - 'cuenta_id' order by n.creado)
                         from public.salud_notas n
                        where n.paciente_id = p_paciente and n.area = p_area and (not n.privada or n.autor = auth.uid())), '[]'::jsonb),
    'archivos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nombre', a.nombre, 'tipo', a.tipo, 'bytes', a.bytes, 'ruta', a.ruta, 'creado', a.creado) order by a.creado desc)
                         from public.salud_archivos a where a.paciente_id = p_paciente and a.area = p_area), '[]'::jsonb),
    'accesos', coalesce((select jsonb_agg(jsonb_build_object('accion', x.accion, 'creado', x.creado,
                           'quien', coalesce((select nullif(btrim(p.nombre),'') from public.perfiles p where p.id = x.usuario_id), 'Usuario')) order by x.creado desc)
                         from (select * from public.salud_accesos where paciente_id = p_paciente and area = p_area order by creado desc limit 20) x), '[]'::jsonb),
    'alergias', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'tipo', a.tipo, 'clave', a.clave, 'nombre', a.nombre, 'nota', a.nota, 'creado', a.creado) order by a.creado)
                         from public.salud_alergias a where a.paciente_id = p_paciente and a.retirada_en is null), '[]'::jsonb)) into v;
  return v;
end $$;
revoke all on function public.salud_expediente_area(uuid, text) from public, anon;
grant execute on function public.salud_expediente_area(uuid, text) to authenticated;

-- La función vieja (fase 1) ya sólo regresa lo que se puede ver.
create or replace function public.salud_expediente(p_paciente uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_cuenta uuid;
begin
  select cuenta_id into v_cuenta from public.salud_pacientes where id = p_paciente;
  if v_cuenta is null or not public.salud_ve_expediente(v_cuenta) then
    raise exception 'Este expediente sólo lo ven el dueño y los profesionales del consultorio.' using errcode = '42501';
  end if;
  insert into public.salud_accesos (cuenta_id, paciente_id, usuario_id, accion) values (v_cuenta, p_paciente, auth.uid(), 'abrir');
  return jsonb_build_object('notas', coalesce((select jsonb_agg(to_jsonb(n) order by n.creado) from public.salud_notas n
     where n.paciente_id = p_paciente and public.salud_ve_area(n.cuenta_id, n.area) and (not n.privada or n.autor = auth.uid())), '[]'::jsonb),
    'accesos', '[]'::jsonb);
end $$;

-- Para quien imprime una receta: queda en la bitácora.
create or replace function public.salud_registra(p_paciente uuid, p_area text, p_accion text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_cuenta uuid;
begin
  if p_accion not in ('imprimir','archivo') then raise exception 'Acción desconocida.' using errcode = '22023'; end if;
  select cuenta_id into v_cuenta from public.salud_pacientes where id = p_paciente;
  if v_cuenta is null or not public.salud_ve_area(v_cuenta, p_area) then raise exception 'Sin acceso.' using errcode = '42501'; end if;
  insert into public.salud_accesos (cuenta_id, paciente_id, usuario_id, accion, area) values (v_cuenta, p_paciente, auth.uid(), p_accion, p_area);
  return true;
end $$;
revoke all on function public.salud_registra(uuid, text, text) from public, anon;
grant execute on function public.salud_registra(uuid, text, text) to authenticated;

-- Qué áreas del paciente puede abrir quien entró (para la pantalla).
create or replace function public.salud_areas_que_veo(p_paciente uuid)
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(a.area order by a.area), '{}'::text[])
    from public.salud_paciente_areas a where a.paciente_id = p_paciente and public.salud_ve_area(a.cuenta_id, a.area)
$$;
revoke all on function public.salud_areas_que_veo(uuid) from public, anon;
grant execute on function public.salud_areas_que_veo(uuid) to authenticated;

-- ---------- Señal para el Lab ----------
create or replace function public.nuvoor_health_expediente_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_health_expediente_disponible() from public, anon;
grant execute on function public.nuvoor_health_expediente_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '97 · Health & Fitness expediente' as migracion,
       public.nuvoor_health_expediente_disponible() as listo,
       (select count(*) from public.salud_notas) as notas_del_expediente,
       (select count(*) from public.salud_alergias where retirada_en is null) as alergias_vigentes;
