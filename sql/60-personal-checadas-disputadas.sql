-- 60 · Personal: «Esta no fui yo» y revisión del dueño
-- Una persona con su propia cuenta (Mi jornada) puede marcar una de sus checadas como no suya.
-- El dueño o gerente la ve y decide: confirmarla (sí fue esa persona) o anularla. Todo queda anotado.
-- No borra ni edita checadas: sólo las marca. Anular usa la misma marca que ya existe (anulada_por).
-- Requiere los SQL 38, 39 y 42. Se puede correr más de una vez.

begin;

create table if not exists public.rest_personal_disputas(
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null references public.cuentas(id) on delete cascade,
  checada_id uuid not null unique references public.rest_personal_checadas(id) on delete cascade,
  persona text not null,
  creada timestamptz not null default now(),
  estado text not null default 'abierta' check (estado in ('abierta','confirmada','anulada')),
  resuelta timestamptz,
  resuelta_por uuid
);
alter table public.rest_personal_disputas enable row level security;
revoke all on public.rest_personal_disputas from public, anon, authenticated;
grant all on public.rest_personal_disputas to service_role;
create index if not exists rest_personal_disputas_cuenta on public.rest_personal_disputas(cuenta_id, estado);

-- La persona marca una checada suya (de los últimos 14 días).
create or replace function public.nuvoor_personal_disputar(p_cuenta uuid, p_aparato text, p_checada uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare ctx jsonb; v_persona text; c public.rest_personal_checadas%rowtype;
begin
  ctx := public.nuvoor_personal_sesion(p_cuenta, p_aparato);
  v_persona := ctx->>'persona';
  if coalesce(v_persona,'') = '' then raise exception 'No encontré tu perfil.' using errcode = '42501'; end if;
  select * into c from public.rest_personal_checadas where id = p_checada and cuenta_id = p_cuenta;
  if not found or c.persona <> v_persona then raise exception 'Esa checada no es tuya.' using errcode = '42501'; end if;
  if c.anulada_por is not null then raise exception 'Esa checada ya estaba anulada.' using errcode = '22023'; end if;
  if c.instante < now() - interval '14 days' then raise exception 'Sólo puedes marcar checadas de los últimos 14 días.' using errcode = '22023'; end if;
  insert into public.rest_personal_disputas(cuenta_id, checada_id, persona) values (p_cuenta, p_checada, v_persona) on conflict (checada_id) do nothing;
  begin
    perform public.seguridad_anota('checada_disputada', 'aviso', 'Una persona marcó una checada como no suya', 'rest_personal_disputas', 'insert', p_cuenta,
      jsonb_build_object('persona', v_persona, 'checada', p_checada));
  exception when others then null;
  end;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.nuvoor_personal_disputar(uuid, text, uuid) from public, anon;
grant execute on function public.nuvoor_personal_disputar(uuid, text, uuid) to authenticated;

-- La persona ve cuáles de sus checadas están marcadas y cómo van.
create or replace function public.nuvoor_personal_mis_disputas(p_cuenta uuid, p_aparato text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ctx jsonb;
begin
  ctx := public.nuvoor_personal_sesion(p_cuenta, p_aparato);
  return coalesce((select jsonb_agg(jsonb_build_object('checada', d.checada_id, 'estado', d.estado, 'creada', d.creada) order by d.creada desc)
    from public.rest_personal_disputas d where d.cuenta_id = p_cuenta and d.persona = ctx->>'persona'), '[]'::jsonb);
end $$;
revoke all on function public.nuvoor_personal_mis_disputas(uuid, text) from public, anon;
grant execute on function public.nuvoor_personal_mis_disputas(uuid, text) to authenticated;

-- El dueño o gerente ve las disputas abiertas.
create or replace function public.nuvoor_personal_disputas_dueno(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.rest_personal_admin(p_cuenta) then raise exception 'Sólo la administración puede ver esto.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', d.id, 'persona', d.persona,
      'nombre', coalesce((select q.cuerpo->>'nombre' from public.documentos q where q.cuenta_id = d.cuenta_id and q.coleccion = 'rest_equipo' and q.cuerpo->>'id' = d.persona limit 1), 'Persona'),
      'tipo', c.tipo, 'instante', c.instante, 'origen', c.origen, 'creada', d.creada) order by d.creada)
    from public.rest_personal_disputas d join public.rest_personal_checadas c on c.id = d.checada_id
    where d.cuenta_id = p_cuenta and d.estado = 'abierta'), '[]'::jsonb);
end $$;
revoke all on function public.nuvoor_personal_disputas_dueno(uuid) from public, anon;
grant execute on function public.nuvoor_personal_disputas_dueno(uuid) to authenticated;

-- El dueño o gerente decide: confirmar (sí fue esa persona) o anular la checada.
create or replace function public.nuvoor_personal_disputa_resolver(p_cuenta uuid, p_id uuid, p_accion text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare d public.rest_personal_disputas%rowtype;
begin
  if not public.rest_personal_admin(p_cuenta) then raise exception 'Sólo la administración puede decidir esto.' using errcode = '42501'; end if;
  if p_accion not in ('confirmar', 'anular') then raise exception 'Acción no válida.' using errcode = '22023'; end if;
  select * into d from public.rest_personal_disputas where id = p_id and cuenta_id = p_cuenta and estado = 'abierta' for update;
  if not found then raise exception 'Esa disputa ya se resolvió.' using errcode = '22023'; end if;
  update public.rest_personal_disputas set estado = case when p_accion = 'anular' then 'anulada' else 'confirmada' end, resuelta = now(), resuelta_por = auth.uid() where id = p_id;
  if p_accion = 'anular' then
    update public.rest_personal_checadas set anulada_por = auth.uid() where id = d.checada_id and anulada_por is null;
  end if;
  begin
    perform public.seguridad_anota('checada_disputa_resuelta', 'aviso', 'La administración resolvió una checada disputada', 'rest_personal_disputas', 'update', p_cuenta,
      jsonb_build_object('persona', d.persona, 'decision', p_accion));
  exception when others then null;
  end;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.nuvoor_personal_disputa_resolver(uuid, uuid, text) from public, anon;
grant execute on function public.nuvoor_personal_disputa_resolver(uuid, uuid, text) to authenticated;

-- Marca para que el Lab sepa que este SQL ya está instalado.
create or replace function public.nuvoor_personal_disputas_disponible() returns boolean language sql immutable as $$select true$$;
revoke all on function public.nuvoor_personal_disputas_disponible() from public;
grant execute on function public.nuvoor_personal_disputas_disponible() to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
