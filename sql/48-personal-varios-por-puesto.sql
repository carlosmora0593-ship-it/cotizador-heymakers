-- 48 · Personal: varias personas en el mismo puesto a la misma hora (30 nov 2026)
-- Carlos: «limita a 1 persona por área cuando se pueden tener 20 meseros y 10 cocineros».
-- Antes, dos turnos del mismo puesto que se cruzaban daban el aviso «Empalme en servicio»
-- y pedían confirmar cada vez. Ahora sólo se avisa lo que sí es un problema: la misma
-- persona en dos turnos a la vez (error) y las horas de más de cada quien (aviso).
-- Es repetible: sólo reemplaza la función que revisa los turnos (la del SQL 39).
begin;
create or replace function public.rest_personal_revisar(p_cuenta uuid,p_semana date,p_turnos jsonb,p_sucursal text default 'principal')
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare a jsonb;b jsonb;p jsonb;v_h numeric;v_lim numeric;avisos jsonb:='[]';ids text[]:='{}';begin
 if jsonb_typeof(p_turnos)<>'array' or jsonb_array_length(p_turnos)>500 then raise exception 'Revisa los turnos de la semana.';end if;
 for a in select value from jsonb_array_elements(p_turnos) loop
  perform public.rest_personal_intervalo(a);
  if (a->>'fecha')::date<p_semana or (a->>'fecha')::date>p_semana+6 or coalesce(a->>'puesto','') not in ('gerencia','servicio','cocina') or coalesce(a->>'id','')='' or (a->>'id')=any(ids) then raise exception 'El turno no corresponde a la semana o está duplicado.';end if;
  ids:=array_append(ids,a->>'id');
  if coalesce(a->>'persona','')<>'' then
   if exists(select 1 from public.rest_personal_semanas w cross join lateral jsonb_array_elements(w.publicado||w.borrador) z(turno) where w.cuenta_id=p_cuenta and (w.sucursal<>p_sucursal or w.semana<>p_semana) and z.turno->>'persona'=a->>'persona' and public.rest_personal_intervalo(a)&&public.rest_personal_intervalo(z.turno)) then raise exception 'La persona tiene otro turno en otra semana o sucursal.' using errcode='22023';end if;
   select cuerpo into p from public.documentos where cuenta_id=p_cuenta and coleccion='rest_equipo' and cuerpo->>'id'=a->>'persona' and cuerpo->>'activo' is distinct from 'false' and cuerpo->>'_eliminado' is distinct from 'true' and coalesce(cuerpo->>'eventoId','')='';
   if p is null or (case when p->>'rol'='mesero' then 'servicio' when p->>'rol'='cocina' then 'cocina' else 'gerencia' end)<>a->>'puesto' then raise exception 'La persona no corresponde al puesto.';end if;
   for b in select value from jsonb_array_elements(p_turnos) where value->>'id'<>a->>'id' and coalesce(value->>'persona','')<>'' loop
    if public.rest_personal_intervalo(a)&&public.rest_personal_intervalo(b) then
     if a->>'persona'=b->>'persona' then raise exception 'Una persona no puede tener dos turnos a la vez.' using errcode='22023';end if;
    end if;
   end loop;
  end if;
 end loop;
 for p in select jsonb_build_object('id',x->>'persona') from jsonb_array_elements(p_turnos) x where coalesce(x->>'persona','')<>'' group by x->>'persona' loop
  select sum(extract(epoch from (upper(public.rest_personal_intervalo(x))-lower(public.rest_personal_intervalo(x))))/3600) into v_h from jsonb_array_elements(p_turnos) x where x->>'persona'=p->>'id';
  select horas into v_lim from public.rest_personal_perfiles where cuenta_id=p_cuenta and persona=p->>'id';
  if v_h>coalesce(v_lim,48) then avisos:=avisos||jsonb_build_array((p->>'id')||' quedaría con '||v_h||' h de '||coalesce(v_lim,48)||' h');end if;
 end loop;
 return (select coalesce(jsonb_agg(distinct v),'[]') from jsonb_array_elements(avisos) v);
end $$;
revoke all on function public.rest_personal_revisar(uuid,date,jsonb,text) from public;
-- Para que el Lab sepa que ya está puesta.
create or replace function public.nuvoor_personal_varios_por_puesto_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_personal_varios_por_puesto_disponible() from public,anon;
grant execute on function public.nuvoor_personal_varios_por_puesto_disponible() to authenticated;
notify pgrst,'reload schema';
commit;
select '48 · Personal: varias personas por puesto' as migracion;
