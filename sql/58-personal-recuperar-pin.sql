-- 58 · Recuperar el PIN del dueño con un código al correo
-- El dueño que olvidó su PIN pide un código de 6 números al correo de su cuenta (el mismo
-- que usa para entrar). Con el código recién validado puede crear un PIN nuevo sin escribir el viejo.
-- Seguridad: el servidor sólo lo permite si la sesión se confirmó con código de correo en los
-- últimos 10 minutos (lo dice el propio token de Supabase, no la pantalla). Cambiar el PIN cierra
-- los demás aparatos de esa persona. Con ese mismo código también puede leer el equipo para elegir
-- su perfil. Antes de correrlo hace falta haber corrido el 57.
-- Hoy lo usa Store, cuyo PIN vive en el servidor; Imprenta y Restaurant guardan el PIN con sus datos
-- y ya lo pueden cambiar con la sesión del dueño. Se puede correr más de una vez.

-- ¿La sesión se confirmó con un código de correo hace menos de 10 minutos?
create or replace function public.nuvoor_otp_reciente() returns boolean
language sql stable set search_path=public as $$
 select auth.uid() is not null and exists(
  select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]'::jsonb)) a
  where a->>'method' in ('otp','email_otp','magiclink')
    and coalesce((a->>'timestamp')::bigint,0) > extract(epoch from now())::bigint-600);
$$;
revoke all on function public.nuvoor_otp_reciente() from public;
grant execute on function public.nuvoor_otp_reciente() to authenticated, service_role;

create or replace function public.rest_personal_fase1(p_cuenta uuid,p_aparato text,p_accion text,p_datos jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=public as $$
#variable_conflict use_variable
declare ctx jsonb;gerente boolean:=false;dueno boolean;persona text;nombre text;rol text;sem date;sur text;
 w public.rest_personal_semanas%rowtype;r public.rest_personal_peticiones%rowtype;
 t jsonb;xs jsonb;ys jsonb;avisos jsonb;team jsonb;perfiles jsonb;peticiones jsonb;checadas jsonb;dispo jsonb;
 sal text;hash text;pin text;f public.rest_personal_fallos%rowtype;u jsonb;v_cuenta integer;registro public.rest_personal_checadas%rowtype;
 totalmin numeric:=0;tarifa numeric;importe numeric;pd jsonb;dias integer;ultimo timestamptz;dia date;prod42 text;sin_pin42 boolean;rol_nativo42 text;persona42 text;ahora timestamptz:=clock_timestamp();
begin
 if auth.uid() is null then raise exception 'Inicia sesión.' using errcode='42501';end if;
 if length(p_datos::text)>600000 then raise exception 'La operación es demasiado grande.';end if;
 -- SQL 38 también considera administrador al gerente con acceso personal.
 -- Esa sesión puede gestionar horarios, pero nunca habilitar un checador.
 select producto into prod42 from public.cuentas where id=p_cuenta and producto in ('restaurant','tiendita','taller');
 if prod42 is null then raise exception 'Negocio sin Personal.' using errcode='42501';end if;
 dueno:=coalesce(public.rol_en(p_cuenta)='admin',false) or
   (prod42='restaurant' and exists(select 1 from public.staff where id=auth.uid() and rol='dueno'));
 if dueno then
  gerente:=true;nombre:='Administración';rol:='gerente';
  select d.cuerpo into ctx from public.rest_personal_operadores o join public.documentos d on d.cuenta_id=o.cuenta_id and d.coleccion='rest_equipo' and d.cuerpo->>'id'=o.persona where o.cuenta_id=p_cuenta and o.usuario=auth.uid() and o.aparato=p_aparato and o.vence>ahora and d.cuerpo->>'activo' is distinct from 'false' and d.cuerpo->>'_eliminado' is distinct from 'true';
  if ctx is not null and public.nuvoor_personal_rol_perfil(p_cuenta,ctx) is null then ctx:=null;end if;
  if ctx is null and p_accion not in ('identificar','checar','bloquear') and not (p_accion in ('guardar_pin','leer') and public.nuvoor_otp_reciente()) and (exists(select 1 from public.rest_personal_operadores where cuenta_id=p_cuenta and usuario=auth.uid() and aparato=p_aparato) or (prod42<>'restaurant' and exists(select 1 from public.documentos d where d.cuenta_id=p_cuenta and d.coleccion='rest_equipo' and d.cuerpo->>'activo' is distinct from 'false' and d.cuerpo->>'_eliminado' is distinct from 'true' and coalesce(d.cuerpo->>'pin_hash','')<>''))) then raise exception 'Confirma tu PIN para continuar.' using errcode='42501',hint='PIN_REQUERIDO';end if;
  if ctx is not null then persona:=ctx->>'id';nombre:=ctx->>'nombre';rol:=public.nuvoor_personal_rol_perfil(p_cuenta,ctx);gerente:=rol='gerente';end if;
 else ctx:=public.nuvoor_personal_sesion(p_cuenta,p_aparato);persona:=ctx->>'persona';nombre:=ctx->>'nombre';rol:=public.nuvoor_personal_rol_perfil(p_cuenta,ctx);gerente:=rol='gerente';end if;
 if not exists(select 1 from public.cuentas where id=p_cuenta and (prod42='restaurant' or plan<>'ninguno') and estado='activa' and (vence is null or vence>=now())) then raise exception 'El plan no está vigente.' using errcode='42501';end if;
 sem:=coalesce((p_datos->>'semana')::date,date_trunc('week',ahora at time zone 'America/Mexico_City')::date);sur:=coalesce(nullif(p_datos->>'sucursal',''),'principal');
 if prod42<>'restaurant' and sur<>'principal' then raise exception 'Selecciona otra cuenta para cambiar de sucursal.' using errcode='42501';end if;
 if coalesce(p_aparato,'') !~ '^[a-zA-Z0-9_-]{1,120}$' then raise exception 'Dispositivo inválido.' using errcode='22023';end if;
 if extract(isodow from sem)<>1 or length(sur)>120 then raise exception 'Revisa la semana y sucursal.';end if;
 -- Serializa decisiones, revisiones y checadas de cada negocio.
 perform pg_advisory_xact_lock(hashtextextended('personal39:'||p_cuenta::text,0));
 if p_accion in ('guardar_pin','guardar_persona','terminal','borrador','publicar','perfil','resolver','importar_asistencias') and not gerente then raise exception 'Sólo gerencia puede hacer esto.' using errcode='42501';end if;
 if p_accion='bloquear' then
  if prod42='restaurant' or not dueno then raise exception 'Este aparato no puede cerrar la sesión del perfil.' using errcode='42501';end if;
  insert into public.rest_personal_operadores values(p_cuenta,auth.uid(),p_aparato,'bloqueado',ahora)
  on conflict(cuenta_id,usuario,aparato) do update set vence=excluded.vence;
  return jsonb_build_object('ok',true);
 end if;
 select not exists(select 1 from public.documentos d where d.cuenta_id=p_cuenta and d.coleccion='rest_equipo'
   and coalesce(d.cuerpo->>'pin_hash','')<>'' and d.cuerpo->>'activo' is distinct from 'false' and d.cuerpo->>'_eliminado' is distinct from 'true'
   and coalesce(d.cuerpo->>'eventoId','')='') into sin_pin42;
 if p_accion in ('identificar','checar') then
  if not dueno then raise exception 'Checa en un aparato del negocio, no desde tu sesión personal.' using errcode='42501';end if;
  insert into public.rest_personal_fallos values(p_cuenta,auth.uid(),0,null) on conflict do nothing;
  select * into f from public.rest_personal_fallos where cuenta_id=p_cuenta and usuario=auth.uid() for update;
  if f.hasta>ahora then return jsonb_build_object('ok',false,'espera',ceil(extract(epoch from f.hasta-ahora)),'error','Espera 30 segundos antes de intentar otra vez.');end if;
  pin:=p_datos->>'pin';select cuerpo->>'pinSalt' into sal from public.documentos where cuenta_id=p_cuenta and coleccion='rest_config' and doc_id='config_general';
  if prod42<>'restaurant' and p_accion='identificar' and coalesce(pin,'')='' and sin_pin42 then
    select d.cuerpo into u from public.documentos d where d.cuenta_id=p_cuenta and d.coleccion='rest_equipo'
      and public.nuvoor_personal_rol_perfil(d.cuenta_id,d.cuerpo)='gerente' and d.cuerpo->>'activo' is distinct from 'false' and d.cuerpo->>'_eliminado' is distinct from 'true'
    order by (d.cuerpo->>'id'=auth.uid()::text) desc,d.doc_id limit 1;
    if u is not null then v_cuenta:=1;end if;
  elsif (coalesce(pin,'')~'^\d{4,12}$' or (prod42='taller' and p_datos ? 'persona' and length(coalesce(pin,'')) between 1 and 64)) and coalesce(sal,'')<>'' then
   hash:=encode(sha256(convert_to(sal||pin,'UTF8')),'hex');
   select count(*),min(cuerpo::text)::jsonb into v_cuenta,u from public.documentos where cuenta_id=p_cuenta and coleccion='rest_equipo' and cuerpo->>'pin_hash'=hash and cuerpo->>'activo' is distinct from 'false' and cuerpo->>'_eliminado' is distinct from 'true' and coalesce(cuerpo->>'eventoId','')='';
  end if;
  if coalesce(v_cuenta,0)<>1 or public.nuvoor_personal_rol_perfil(p_cuenta,u) is null or (prod42='taller' and p_datos ? 'persona' and p_datos->>'persona' is distinct from u->>'id') then
   update public.rest_personal_fallos set intentos=case when hasta is not null and hasta<=ahora then 1 else intentos+1 end,hasta=case when (case when hasta is not null and hasta<=ahora then 0 else intentos end)>=4 then ahora+interval '30 seconds' else null end where cuenta_id=p_cuenta and usuario=auth.uid();
   return jsonb_build_object('ok',false,'error','PIN incorrecto.');
  end if;
  update public.rest_personal_fallos set intentos=0,hasta=null where cuenta_id=p_cuenta and usuario=auth.uid();
  if p_accion='identificar' then
   if p_datos->>'solo_checar' is distinct from 'true' then insert into public.rest_personal_operadores values(p_cuenta,auth.uid(),p_aparato,u->>'id',ahora+(case when p_datos->>'recordar'='true' and public.nuvoor_personal_rol_perfil(p_cuenta,u)='gerente' then interval '30 days' else interval '12 hours' end)) on conflict(cuenta_id,usuario,aparato) do update set persona=excluded.persona,vence=excluded.vence;end if;
   return jsonb_build_object('ok',true,'persona',u->>'id','nombre',u->>'nombre','rol',public.nuvoor_personal_rol_perfil(p_cuenta,u),'rolPos',u->>'rolPos');
  end if;
  if prod42='taller' and coalesce(p_datos->>'foto','') !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' then
   raise exception 'Toma la foto antes de registrar la checada.' using errcode='22023';
  end if;
  if not exists(select 1 from public.rest_personal_terminales where cuenta_id=p_cuenta and token_hash=encode(sha256(convert_to(coalesce(p_datos->>'terminal',''),'UTF8')),'hex') and usuario=auth.uid() and activo) then raise exception 'Este aparato no está autorizado como checador.' using errcode='42501';end if;
  select * into registro from public.rest_personal_checadas where cuenta_id=p_cuenta and rest_personal_checadas.persona=u->>'id' and anulada_por is null order by instante desc limit 1;
  if registro.instante>ahora-interval '15 seconds' then raise exception 'La checada acaba de registrarse. Espera un momento.';end if;
  insert into public.rest_personal_checadas(cuenta_id,persona,tipo,origen,foto) values(p_cuenta,u->>'id',case when registro.tipo='entrada' then 'salida' else 'entrada' end,'terminal',left(coalesce(p_datos->>'foto',''),500000)) returning * into registro;
  return jsonb_build_object('ok',true,'registro',to_jsonb(registro),'nombre',u->>'nombre');
 elsif p_accion='terminal' then
  if not dueno then raise exception 'Sólo la sesión del negocio puede autorizar un checador.';end if;
  if length(coalesce(p_datos->>'terminal',''))<32 then raise exception 'Identificador inválido.';end if;
  insert into public.rest_personal_terminales values(p_cuenta,encode(sha256(convert_to(p_datos->>'terminal','UTF8')),'hex'),auth.uid(),coalesce((p_datos->>'activo')::boolean,true),left(coalesce(p_datos->>'nombre','Checador'),120)) on conflict(cuenta_id,token_hash) do update set activo=excluded.activo,usuario=excluded.usuario;
 elsif p_accion='guardar_pin' then
  if prod42<>'tiendita' then raise exception 'Cambia el PIN desde el equipo original.' using errcode='42501';end if;
  pin:=p_datos->>'pin';persona42:=p_datos->>'persona';
  if coalesce(pin,'') !~ '^[0-9]{4,12}$' then raise exception 'El PIN debe tener entre 4 y 12 números.' using errcode='22023';end if;
  select cuerpo->>'pinSalt' into sal from public.documentos where cuenta_id=p_cuenta and coleccion='rest_config' and doc_id='config_general';
  if coalesce(sal,'')='' then raise exception 'Prepara Personal antes de asignar PIN.';end if;
  hash:=encode(sha256(convert_to(sal||pin,'UTF8')),'hex');
  if exists(select 1 from public.documentos d where d.cuenta_id=p_cuenta and d.coleccion='rest_equipo' and d.cuerpo->>'id'<>persona42 and d.cuerpo->>'pin_hash'=hash and d.cuerpo->>'activo' is distinct from 'false') then
   raise exception 'Ese PIN ya está asignado.' using errcode='22023';end if;
  update public.documentos set cuerpo=jsonb_set(cuerpo,'{pin_hash}',to_jsonb(hash)),actualizado=ahora
  where cuenta_id=p_cuenta and coleccion='rest_equipo' and cuerpo->>'id'=persona42 and cuerpo->>'activo' is distinct from 'false';
  if not found then raise exception 'Selecciona una persona activa.' using errcode='22023';end if;
  if sin_pin42 and dueno then
   if not exists(select 1 from public.documentos where cuenta_id=p_cuenta and coleccion='rest_equipo' and cuerpo->>'id'=persona42 and cuerpo->>'rol'='gerente') then
     raise exception 'Asigna primero el PIN de administración.' using errcode='22023';
   end if;
   insert into public.rest_personal_operadores values(p_cuenta,auth.uid(),p_aparato,persona42,ahora+(case when p_datos->>'recordar'='true' then interval '30 days' else interval '12 hours' end))
   on conflict(cuenta_id,usuario,aparato) do update set persona=excluded.persona,vence=excluded.vence;
  end if;
  /* Recuperación por correo (SQL 58): con el código reciente, el dueño queda reconocido en este aparato con su PIN nuevo. */
  if dueno and public.nuvoor_otp_reciente() and exists(select 1 from public.documentos where cuenta_id=p_cuenta and coleccion='rest_equipo' and cuerpo->>'id'=persona42 and cuerpo->>'rol'='gerente') then
   insert into public.rest_personal_operadores values(p_cuenta,auth.uid(),p_aparato,persona42,ahora+(case when p_datos->>'recordar'='true' then interval '30 days' else interval '12 hours' end))
   on conflict(cuenta_id,usuario,aparato) do update set persona=excluded.persona,vence=excluded.vence;
  end if;
  update public.rest_personal_operadores set vence=ahora where cuenta_id=p_cuenta and rest_personal_operadores.persona=persona42 and aparato<>p_aparato;
  delete from public.rest_personal_dispositivos where acceso_id in (select id from public.rest_personal_accesos where cuenta_id=p_cuenta and persona_id=persona42);
  sin_pin42:=false;
 elsif p_accion='guardar_persona' then
  if prod42<>'tiendita' then raise exception 'Agrega personas desde el equipo original.' using errcode='42501';end if;
  rol_nativo42:=p_datos->>'rol';persona42:=gen_random_uuid()::text;
  if rol_nativo42 not in ('gerente','cajero','mesero','cocina') or coalesce(btrim(p_datos->>'nombre'),'')='' then raise exception 'Revisa nombre y puesto.';end if;
  insert into public.documentos(cuenta_id,coleccion,doc_id,cuerpo) values(p_cuenta,'rest_equipo','personal42_'||persona42,
    jsonb_build_object('id',persona42,'nombre',left(btrim(p_datos->>'nombre'),120),'rol',rol_nativo42,'rolPos',rol_nativo42,'activo',true,'eventoId','','pin_hash','','fuente42','personal'));
 elsif p_accion='perfil' then
  if not exists(select 1 from public.documentos where cuenta_id=p_cuenta and coleccion='rest_equipo' and cuerpo->>'id'=p_datos->>'persona') or coalesce((p_datos->'pago'->>'monto')::numeric,0)<0 then raise exception 'Revisa el expediente y sueldo.';end if;
  insert into public.rest_personal_perfiles values(p_cuenta,p_datos->>'persona',coalesce((p_datos->>'horas')::numeric,48),coalesce(p_datos->'pago','{}'),coalesce(p_datos->'horario','{}')) on conflict(cuenta_id,persona) do update set horas=excluded.horas,pago=excluded.pago,horario=excluded.horario;
 elsif p_accion in ('borrador','publicar') then
  insert into public.rest_personal_semanas(cuenta_id,sucursal,semana) values(p_cuenta,sur,sem) on conflict do nothing;
  select * into w from public.rest_personal_semanas where cuenta_id=p_cuenta and sucursal=sur and semana=sem for update;
  if coalesce((p_datos->>'revision')::integer,-1)<>w.revision then raise exception 'El horario cambió en otro aparato. Actualiza antes de guardar.' using errcode='40001';end if;
  xs:=case when p_accion='borrador' then p_datos->'turnos' else w.borrador end;
  avisos:=public.rest_personal_revisar(p_cuenta,sem,xs,sur);
  if jsonb_array_length(avisos)>0 and p_datos->>'confirmar' is distinct from 'true' then return jsonb_build_object('ok',false,'confirmar',true,'avisos',avisos);end if;
  update public.rest_personal_semanas set borrador=xs,revision=revision+1,
   publicado=case when p_accion='publicar' then xs else publicado end,
   version=version+case when p_accion='publicar' then 1 else 0 end,
   historial=case when p_accion='publicar' then historial||jsonb_build_array(jsonb_build_object('version',version+1,'quien',nombre,'cuando',ahora,'turnos',xs)) else historial end
   where cuenta_id=p_cuenta and sucursal=sur and semana=sem;
  if p_accion='publicar' then update public.rest_personal_peticiones set estado='Publicado' where cuenta_id=p_cuenta and sucursal=sur and semana=sem and estado='Aprobado (falta publicar)';end if;
 elsif p_accion='solicitar' then
  if not gerente and p_datos->>'tipo' not in ('cambio','descanso','cobertura','vacaciones') then raise exception 'Esta solicitud la registra gerencia.' using errcode='42501';end if;
  if not gerente and rol not in ('mesero','cajero','cocina') then raise exception 'No puedes solicitar cambios.';end if;
  if gerente then persona:=p_datos->>'persona';end if;
  if coalesce(persona,'')='' or length(coalesce(p_datos->>'motivo',''))>2000 or jsonb_typeof(p_datos->'datos')<>'object' then raise exception 'Completa la solicitud.';end if;
  t:=p_datos->'datos';
  if not exists(select 1 from public.documentos where cuenta_id=p_cuenta and coleccion='rest_equipo' and cuerpo->>'id'=persona and cuerpo->>'activo' is distinct from 'false') or length(trim(coalesce(p_datos->>'motivo','')))=0 then raise exception 'Completa la persona y el motivo.';end if;
  dia:=coalesce(t->>'desde',t->>'fecha')::date;
  if dia is null or dia<sem or dia>sem+6 or coalesce(t->>'hasta',t->>'fecha')::date<dia or coalesce(t->>'hasta',t->>'fecha')::date>sem+6 then raise exception 'Registra una solicitud por semana, dentro de la semana seleccionada.';end if;
  if p_datos->>'tipo'='ausencia' and length(trim(coalesce(t->>'justificante','')))=0 then raise exception 'Incluye la descripción o referencia del justificante.';end if;
  if p_datos->>'tipo' in ('cambio','checada') then perform public.rest_personal_intervalo(t);end if;
  if p_datos->>'tipo'='checada' and upper(public.rest_personal_intervalo(t)) at time zone 'America/Mexico_City'>ahora then raise exception 'No corrijas una checada futura.';end if;
  if coalesce((coalesce(t->>'fecha',t->>'desde'))::date,sem)<(ahora at time zone 'America/Mexico_City')::date and p_datos->>'tipo'<>'checada' then raise exception 'Elige un día futuro.';end if;
  select * into w from public.rest_personal_semanas where cuenta_id=p_cuenta and sucursal=sur and semana=sem;
  if p_datos->>'tipo'='cobertura' then
   if not exists(select 1 from public.documentos a join public.documentos b on b.cuenta_id=a.cuenta_id and b.coleccion='rest_equipo' where a.cuenta_id=p_cuenta and a.coleccion='rest_equipo' and a.cuerpo->>'id'=persona and b.cuerpo->>'id'=t->>'companero' and (case a.cuerpo->>'rol' when 'mesero' then 'servicio' when 'cocina' then 'cocina' else 'gerencia' end)=(case b.cuerpo->>'rol' when 'mesero' then 'servicio' when 'cocina' then 'cocina' else 'gerencia' end) and a.cuerpo->>'id'<>b.cuerpo->>'id' and b.cuerpo->>'activo' is distinct from 'false') then raise exception 'Elige un compañero activo del mismo puesto.';end if;
   if exists(select 1 from jsonb_array_elements(w.publicado) a,jsonb_array_elements(w.publicado) b where a->>'persona'=persona and a->>'fecha'=t->>'fecha' and b->>'persona'=t->>'companero' and public.rest_personal_intervalo(a)&&public.rest_personal_intervalo(b)) then raise exception 'Tu compañero ya trabaja en ese horario.';end if;
  end if;
  insert into public.rest_personal_peticiones(cuenta_id,sucursal,semana,persona,tipo,datos,companero,estado,motivo)
   values(p_cuenta,sur,sem,persona,p_datos->>'tipo',t,t->>'companero',case when p_datos->>'tipo'='cobertura' then 'Esperando al compañero' else 'Pendiente' end,coalesce(p_datos->>'motivo',''));
 elsif p_accion in ('aceptar','resolver') then
  select * into r from public.rest_personal_peticiones where id=(p_datos->>'id')::uuid and cuenta_id=p_cuenta for update;
  if not found then raise exception 'No existe esa solicitud.';end if;
  if p_accion='aceptar' then
   if persona is distinct from r.companero or r.estado<>'Esperando al compañero' then raise exception 'Sólo el compañero elegido puede responder.' using errcode='42501';end if;
   update public.rest_personal_peticiones set aceptada=case when p_datos->>'acepto'='true' then ahora else null end,estado=case when p_datos->>'acepto'='true' then 'Pendiente' else 'Rechazado' end,decidida=ahora,decidida_por=nombre where id=r.id;
  else
   if r.estado<>'Pendiente' then raise exception 'La solicitud ya cambió o espera al compañero.';end if;
   if p_datos->>'aprobar'='true' then
    if r.tipo='checada' then
     if (r.datos->>'fecha')::date>(ahora at time zone 'America/Mexico_City')::date then raise exception 'No corrijas una fecha futura.';end if;
     perform public.rest_personal_intervalo(r.datos);
     update public.rest_personal_checadas set anulada_por=r.id where cuenta_id=p_cuenta and rest_personal_checadas.persona=r.persona and anulada_por is null and (instante at time zone 'America/Mexico_City')::date=(r.datos->>'fecha')::date;
     insert into public.rest_personal_checadas(cuenta_id,persona,instante,tipo,origen,corregida_por,solicitud) values(p_cuenta,r.persona,((r.datos->>'fecha')::date+(r.datos->>'entrada')::time) at time zone 'America/Mexico_City','entrada','correccion',auth.uid(),r.id);
     insert into public.rest_personal_checadas(cuenta_id,persona,instante,tipo,origen,corregida_por) values(p_cuenta,r.persona,upper(public.rest_personal_intervalo(r.datos)) at time zone 'America/Mexico_City','salida','correccion',auth.uid());
    else
     select * into w from public.rest_personal_semanas where cuenta_id=p_cuenta and sucursal=r.sucursal and semana=r.semana for update;
     if not found then raise exception 'Publica primero el horario de esa semana.';end if;
     if r.tipo='cobertura' and r.aceptada is null then raise exception 'Primero debe aceptar el compañero.';end if;
     xs:='[]';v_cuenta:=0;
     for t in select value from jsonb_array_elements(w.borrador) loop
      if t->>'persona'=r.persona and (t->>'fecha')::date between coalesce(r.datos->>'desde',r.datos->>'fecha')::date and coalesce(r.datos->>'hasta',r.datos->>'fecha')::date then
       v_cuenta:=v_cuenta+1;
       if r.tipo='cambio' then t:=t||jsonb_build_object('entrada',r.datos->>'entrada','salida',r.datos->>'salida');
       elsif r.tipo='cobertura' then t:=t||jsonb_build_object('persona',r.companero);
       else t:=t||jsonb_build_object('persona','');end if;
      end if;xs:=xs||jsonb_build_array(t);
     end loop;
     if v_cuenta=0 then raise exception 'El turno ya cambió. Revisa el horario.';end if;
     if r.tipo='cambio' and v_cuenta<>1 then raise exception 'Selecciona un solo turno para cambiar sus horas.';end if;
     avisos:=public.rest_personal_revisar(p_cuenta,r.semana,xs,r.sucursal);
     if jsonb_array_length(avisos)>0 and p_datos->>'confirmar' is distinct from 'true' then return jsonb_build_object('ok',false,'confirmar',true,'avisos',avisos);end if;
     update public.rest_personal_semanas set borrador=xs,revision=revision+1 where cuenta_id=p_cuenta and sucursal=r.sucursal and semana=r.semana;
    end if;
   end if;
   update public.rest_personal_peticiones set estado=case when p_datos->>'aprobar'='true' then case when tipo='checada' then 'Aprobado' else 'Aprobado (falta publicar)' end else 'Rechazado' end,decidida=ahora,decidida_por=nombre where id=r.id;
  end if;
 elsif p_accion='importar_asistencias' then
  if jsonb_typeof(p_datos->'registros')<>'array' or jsonb_array_length(p_datos->'registros')>200 then raise exception 'Importa como máximo 200 registros por lote.';end if;
  for t in select value from jsonb_array_elements(p_datos->'registros') loop
   if coalesce(t->>'id','')='' or length(t->>'id')>200 or coalesce(t->>'tipo','') not in ('entrada','salida') or not exists(select 1 from public.documentos where cuenta_id=p_cuenta and coleccion='rest_equipo' and cuerpo->>'id'=t->>'uid') then raise exception 'Revisa la asistencia anterior.';end if;
   ultimo:=((t->>'fecha')::date+(t->>'hora')::time) at time zone 'America/Mexico_City';
   if ultimo>ahora then raise exception 'No se importa una checada futura.';end if;
   insert into public.rest_personal_checadas(cuenta_id,persona,instante,tipo,origen,legacy_id) values(p_cuenta,t->>'uid',ultimo,t->>'tipo','migracion-autorizada',t->>'id') on conflict(cuenta_id,legacy_id) where legacy_id is not null do nothing;
  end loop;
 elsif p_accion='disponibilidad' then
  if prod42<>'restaurant' then raise exception 'Sólo Restaurant comunica disponibilidad de cocina.' using errcode='42501';end if;
  if not gerente and rol<>'cocina' then raise exception 'Sólo cocina o gerencia cambia la disponibilidad.' using errcode='42501';end if;
  t:=case when p_datos->>'agotado'='true' then jsonb_build_object('hora',ahora,'quien',nombre) else null end;
  insert into public.rest_personal_disponibilidad values(p_cuenta,p_datos->>'platillo',t) on conflict(cuenta_id,platillo) do update set agotado=excluded.agotado;
  update public.documentos set cuerpo=jsonb_set(cuerpo,'{agotado}',coalesce(t,'null')),actualizado=ahora where cuenta_id=p_cuenta and coleccion='rest_carta' and cuerpo->>'tipo'='platillo' and cuerpo->>'id'=p_datos->>'platillo';
 elsif p_accion<>'leer' then raise exception 'Operación desconocida.';end if;
 select * into w from public.rest_personal_semanas where cuenta_id=p_cuenta and sucursal=sur and semana=sem;
 select coalesce(jsonb_agg(jsonb_build_object('id',d.cuerpo->>'id','nombre',d.cuerpo->>'nombre','rol',d.cuerpo->>'rol','activo',d.cuerpo->>'activo' is distinct from 'false','tienePin',coalesce(d.cuerpo->>'pin_hash','')<>'','horasSemana',coalesce(p.horas,48))),'[]') into team from public.documentos d left join public.rest_personal_perfiles p on p.cuenta_id=d.cuenta_id and p.persona=d.cuerpo->>'id' where d.cuenta_id=p_cuenta and d.coleccion='rest_equipo' and d.cuerpo->>'_eliminado' is distinct from 'true' and coalesce(d.cuerpo->>'eventoId','')='';
 select coalesce(jsonb_agg(to_jsonb(p)),'[]') into perfiles from public.rest_personal_perfiles p where cuenta_id=p_cuenta and (gerente or p.persona=persona);
 select coalesce(jsonb_agg(to_jsonb(p) order by creada desc),'[]') into peticiones from public.rest_personal_peticiones p where cuenta_id=p_cuenta and (gerente or p.persona=persona or p.companero=persona);
 select coalesce(jsonb_agg((case when prod42='restaurant' then to_jsonb(c) else to_jsonb(c)-'foto' end) order by instante),'[]') into checadas from public.rest_personal_checadas c where cuenta_id=p_cuenta and instante>=(sem-14)::timestamp at time zone 'America/Mexico_City' and (gerente or c.persona=persona);
 select coalesce(jsonb_agg(to_jsonb(d)),'[]') into dispo from public.rest_personal_disponibilidad d where cuenta_id=p_cuenta;
 return jsonb_build_object('ok',true,'producto',prod42,'sinPin',sin_pin42,'gerente',gerente,'persona',persona,'equipo',team,'perfiles',perfiles,'solicitudes',peticiones,'checadas',checadas,'disponibilidad',dispo,
  'semana',jsonb_build_object('fecha',sem,'sucursal',sur,'revision',coalesce(w.revision,0),'version',coalesce(w.version,0),'borrador',case when gerente then coalesce(w.borrador,'[]') else '[]'::jsonb end,'publicado',coalesce(w.publicado,'[]'),'historial',case when gerente then coalesce(w.historial,'[]') else '[]'::jsonb end),
  'prenomina',(select coalesce(jsonb_agg(public.rest_personal_prenomina(p_cuenta,x->>'id',sem,sem+6)),'[]') from jsonb_array_elements(team) x where gerente or x->>'id'=persona),
  'terminal',dueno and exists(select 1 from public.rest_personal_terminales where cuenta_id=p_cuenta and token_hash=encode(sha256(convert_to(coalesce(p_datos->>'terminal',''),'UTF8')),'hex') and usuario=auth.uid() and activo));
end $$;

-- Marca para que el Lab sepa que este SQL ya está instalado.
create or replace function public.nuvoor_pin_recuperacion_disponible() returns boolean language sql immutable as $$select true$$;
revoke all on function public.nuvoor_pin_recuperacion_disponible() from public;
grant execute on function public.nuvoor_pin_recuperacion_disponible() to authenticated, service_role;

notify pgrst,'reload schema';
