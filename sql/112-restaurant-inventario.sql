-- ============================================================
--  112 · RESTAURANT: INVENTARIO QUE BAJA SOLO CON CADA VENTA
--  29 dic 2026. Correr después de 20, 38 y 111. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Para qué: saber cuánto queda de cada insumo sin que nadie lo reste a mano.
--  Cómo cuida que nada se descuente dos veces: no hay un número que se vaya
--  restando. Cada vez que se pregunta se calcula desde cero:
--     último conteo + lo que llegó - lo que llevan los platillos vendidos - merma
--  Cada platillo vendido existe una sola vez en la nube, lo mande un equipo,
--  dos, o llegue tarde por falta de señal. Por eso no se repite ni se pierde.
--  No toca ventas, cobros ni comandas: sólo lee. Si esto fallara, se sigue
--  cobrando igual. Un negocio que nunca cuenta su inventario no nota nada.
--  Cuándo descuenta: al mandar el platillo a cocina (o al cobrarlo, si nunca
--  se mandó). Cancelado antes de prepararse: regresa. Ya preparado: es merma.
-- ============================================================
begin;

do $$ begin
 if to_regprocedure('public.rest_compras_guarda(uuid,text,text,jsonb,integer)') is null then raise exception 'Corre primero el SQL 111 (compras de Restaurant) y vuelve a correr este.';end if;
end $$;

-- Encuentra más rápido los platillos de un periodo. No cambia ningún dato.
create index if not exists rest_lineas_inventario_idx on public.documentos(cuenta_id,actualizado) where coleccion='rest_lineas';

create or replace function public.rest_inv_llano(p text)
returns text language sql immutable as $$
 select translate(btrim(regexp_replace(lower(coalesce(p,'')),'\s+',' ','g')),'áàäâéèëêíìïîóòöôúùüûñ','aaaaeeeeiiiioooouuuun')
$$;
revoke all on function public.rest_inv_llano(text) from public,anon,authenticated;

create or replace function public.rest_inv_num(p text)
returns numeric language sql immutable as $$
 select case when p ~ '^-?[0-9]{1,15}(\.[0-9]{1,20})?$' then p::numeric when p ~ '^-?[0-9]{1,15}(\.[0-9]{1,20})?[eE]-?[0-9]{1,2}$' then p::double precision::numeric end
$$;
revoke all on function public.rest_inv_num(text) from public,anon,authenticated;

-- Cuántas unidades del insumo hay en una «p_de»: 500 g de algo que se mide en kg son 0.5. Nulo si no se puede saber.
create or replace function public.rest_inv_factor(p_de text,p_ins jsonb)
returns numeric language sql immutable as $$
 select case
  when coalesce(p_de,'')='' or p_de=p_ins->>'unidad' then 1
  when p_de='g' and p_ins->>'unidad'='kg' or p_de='ml' and p_ins->>'unidad'='L' then 0.001
  when p_de='kg' and p_ins->>'unidad'='g' or p_de='L' and p_ins->>'unidad'='ml' then 1000
  when p_de=p_ins->>'compra' and public.rest_inv_num(p_ins->>'trae')>0 then public.rest_inv_num(p_ins->>'trae')
  when p_de=p_ins->'equi'->>'u' and public.rest_inv_num(p_ins->'equi'->>'n')>0 then public.rest_inv_num(p_ins->'equi'->>'n')
 end
$$;
revoke all on function public.rest_inv_factor(text,jsonb) from public,anon,authenticated;

-- La cuenta completa, desde cero, hasta p_hasta. p_dias agrega lo que se usó cada día (para saber qué comprar).
create or replace function public.rest_inv_calcula(p_cuenta uuid,p_dias integer,p_zona text,p_hasta timestamptz)
returns jsonb language plpgsql stable set search_path=public as $$
declare v_h bigint:=floor(extract(epoch from p_hasta)*1000);v_ini bigint;v_d bigint;v_out jsonb;
begin
 select min(t.ts) into v_ini from (
  select distinct on (e.key) e.key,public.rest_inv_num(d.cuerpo->>'ts')::bigint ts from public.documentos d,jsonb_each(case when jsonb_typeof(d.cuerpo->'items')='object' then d.cuerpo->'items' else '{}' end) e
  join public.documentos i on i.cuenta_id=p_cuenta and i.coleccion='abasto_v1' and i.doc_id='ins_'||e.key
  where d.cuenta_id=p_cuenta and d.coleccion='abasto_v1' and d.cuerpo->>'tipo' in ('conteo','base') and d.cuerpo->>'_borrado' is distinct from 'true'
   and public.rest_inv_num(d.cuerpo->>'ts')<=v_h and public.rest_inv_num(e.value->>'n') is not null and public.rest_inv_factor(e.value->>'u',i.cuerpo) is not null order by e.key,public.rest_inv_num(d.cuerpo->>'ts') desc) t;
 v_d:=v_h-greatest(0,least(coalesce(p_dias,0),120))::bigint*86400000;
 v_ini:=least(coalesce(v_ini,v_d),v_d);

 with ab as materialized (
  select d.doc_id,d.cuerpo c from public.documentos d where d.cuenta_id=p_cuenta and d.coleccion='abasto_v1' and d.cuerpo->>'_borrado' is distinct from 'true'
 ), ins as materialized (
  select c->>'id' id,c,public.rest_inv_llano(c->>'nombre') nom from ab where c->>'tipo'='insumo' and c->>'id' is not null
 ), ult as materialized (
  select distinct on (e.key) e.key ins,public.rest_inv_num(a.c->>'ts')::bigint ts,a.c->>'tipo' tipo,public.rest_inv_num(e.value->>'n')*public.rest_inv_factor(e.value->>'u',i.c) n
  from ab a cross join lateral jsonb_each(case when jsonb_typeof(a.c->'items')='object' then a.c->'items' else '{}' end) e join ins i on i.id=e.key
  where a.c->>'tipo' in ('conteo','base') and public.rest_inv_num(a.c->>'ts')<=v_h and public.rest_inv_num(e.value->>'n') is not null and public.rest_inv_factor(e.value->>'u',i.c) is not null
  order by e.key,public.rest_inv_num(a.c->>'ts') desc,a.doc_id desc
 ), ver as (
  -- cada receta con sus versiones: lo que ya se vendió se queda con la receta de ese momento
  select a.c->>'id' plat,v.x->'ings' ings,coalesce(public.rest_inv_num(v.x->>'hasta')::bigint,9000000000000000) hasta
  from ab a left join ab h on h.doc_id='ver_'||(a.c->>'id') and h.c->>'tipo'='version'
  cross join lateral jsonb_array_elements(case when jsonb_typeof(h.c->'antes')='array' then h.c->'antes' else '[]' end||jsonb_build_array(jsonb_build_object('ings',a.c->'ings'))) v(x) where a.c->>'tipo'='receta'
 ), ver2 as (
  select plat,ings,hasta,coalesce(lag(hasta) over (partition by plat order by hasta),0) desde from ver
 ), rec as materialized (
  select v.plat,v.desde,v.hasta,i.id ins,sum(public.rest_inv_num(g.x->>'cant')*public.rest_inv_factor(g.x->>'unidad',i.c)/(1-least(95,greatest(0,coalesce(public.rest_inv_num(g.x->>'merma'),0)))/100)) q
  from ver2 v cross join lateral jsonb_array_elements(case when jsonb_typeof(v.ings)='array' then v.ings else '[]' end) g(x)
  cross join lateral (select z.id,z.c from ins z where z.id=g.x->>'insId' or z.nom=public.rest_inv_llano(g.x->>'nombre') order by (z.id=g.x->>'insId') desc nulls last,z.id limit 1) i
  where public.rest_inv_num(g.x->>'cant')>0 and public.rest_inv_factor(g.x->>'unidad',i.c) is not null
  group by 1,2,3,4
 ), opc as materialized (
  select a.c->>'id' id,i.id ins,sum(public.rest_inv_num(g.x->>'cant')*public.rest_inv_factor(g.x->>'unidad',i.c)) q
  from ab a cross join lateral jsonb_array_elements(case when jsonb_typeof(a.c->'ings')='array' then a.c->'ings' else '[]' end) g(x) join ins i on i.id=g.x->>'insId'
  where a.c->>'tipo'='opcion' and public.rest_inv_num(g.x->>'cant')>0 and public.rest_inv_factor(g.x->>'unidad',i.c) is not null group by 1,2
 ), qui as materialized (
  select a.c->>'id' id,q.x ins from ab a cross join lateral jsonb_array_elements_text(case when jsonb_typeof(a.c->'quita')='array' then a.c->'quita' else '[]' end) q(x) where a.c->>'tipo'='opcion'
 ), lin as materialized (
  select d.doc_id,d.cuerpo c,coalesce(public.rest_inv_num(d.cuerpo->>'enviadaTs'),public.rest_inv_num(d.cuerpo->>'ts'),floor(extract(epoch from d.actualizado)*1000))::bigint ts,coalesce(d.cuerpo->>'enviada','')<>'' mandada
  from public.documentos d where d.cuenta_id=p_cuenta and d.coleccion='rest_lineas' and d.actualizado>=to_timestamp(v_ini/1000.0)-interval '1 day'
 ), usa as materialized (
  select l.c->>'platId' plat,l.c->'mods' mods,l.ts,public.rest_inv_num(l.c->>'cant') cant,false cocina from lin l
  where l.c ? 'platId' and l.c->>'tipo' is distinct from 'cancelacion' and l.c->>'cancelada' is distinct from 'true' and l.ts>=v_ini and l.ts<=v_h
   and (l.mandada or exists(select 1 from public.documentos k where k.cuenta_id=p_cuenta and k.coleccion='rest_comandas' and k.doc_id=regexp_replace(l.doc_id,'linea_.*$','comanda_'||(l.c->>'comandaId')) and k.cuerpo->>'estado'='cobrada'))
  union all
  -- lo que se canceló ya preparado: el ingrediente sí se usó
  select o.cuerpo->>'platId',o.cuerpo->'mods',t.ts,public.rest_inv_num(x.c->>'cant'),true
  from lin x join public.documentos o on o.cuenta_id=p_cuenta and o.coleccion='rest_lineas' and o.doc_id=regexp_replace(x.doc_id,'cancelacion_.*$','linea_'||(x.c->>'linId'))
  cross join lateral (select coalesce(public.rest_inv_num(o.cuerpo->>'enviadaTs'),public.rest_inv_num(o.cuerpo->>'ts'),floor(extract(epoch from o.actualizado)*1000))::bigint ts) t
  where x.c->>'tipo'='cancelacion' and x.c->>'merma'='true' and coalesce(o.cuerpo->>'enviada','')<>'' and t.ts>=v_ini and t.ts<=v_h
 ), con as materialized (
  select r.ins,u.ts,u.cocina,u.cant*r.q q from usa u join rec r on r.plat=u.plat and u.ts>=r.desde and u.ts<r.hasta
   where jsonb_typeof(u.mods) is distinct from 'array' or jsonb_array_length(u.mods)=0 or not exists(select 1 from jsonb_array_elements(u.mods) m join qui on qui.id=m->>'opcionId' where qui.ins=r.ins)
  union all
  select o.ins,u.ts,u.cocina,u.cant*o.q from usa u cross join lateral jsonb_array_elements(case when jsonb_typeof(u.mods)='array' then u.mods else '[]' end) m join opc o on o.id=m->>'opcionId'
 ), lle as (
  -- lo que llegó de los pedidos, en la medida del insumo
  select i.id ins,coalesce(public.rest_inv_num(r.x->>'ts')::bigint,floor(extract(epoch from ((r.x->>'fecha')||' '||coalesce(nullif(r.x->>'hora',''),'12:00'))::timestamp at time zone p_zona)*1000)::bigint) ts,
   public.rest_inv_num(r.x->'lineas'->>(p.x->>'id'))*coalesce(public.rest_inv_num(r.x->'trae'->>(p.x->>'id')),public.rest_inv_factor(p.x->>'unidad',i.c),0) q
  from ab a cross join lateral jsonb_array_elements(case when jsonb_typeof(a.c->'recepciones')='array' then a.c->'recepciones' else '[]' end) r(x)
  cross join lateral jsonb_array_elements(case when jsonb_typeof(a.c->'partidas')='array' then a.c->'partidas' else '[]' end) p(x) join ins i on i.id=p.x->>'ins'
  where a.c->>'tipo'='pedido' and r.x->>'fecha' ~ '^\d{4}-\d{2}-\d{2}$' and coalesce(r.x->>'hora','') ~ '^(\d{1,2}:\d{2})?$' and public.rest_inv_num(r.x->'lineas'->>(p.x->>'id'))>0
  union all
  -- las compras que se apuntan a mano en Costos
  select i.id,coalesce(public.rest_inv_num(a.c->>'ts')::bigint,floor(extract(epoch from ((a.c->>'fecha')||' 12:00')::timestamp at time zone p_zona)*1000)::bigint),public.rest_inv_num(a.c->>'cant')*public.rest_inv_factor(a.c->>'unidad',i.c)
  from ab a join ins i on i.nom=public.rest_inv_llano(a.c->>'insumo') where a.c->>'tipo'='compra' and a.c->>'fecha' ~ '^\d{4}-\d{2}-\d{2}$' and public.rest_inv_num(a.c->>'cant')>0 and public.rest_inv_factor(a.c->>'unidad',i.c) is not null
 ), mer as (
  select i.id ins,public.rest_inv_num(a.c->>'ts')::bigint ts,public.rest_inv_num(a.c->>'cant')*public.rest_inv_factor(a.c->>'unidad',i.c) q from ab a join ins i on i.id=a.c->>'ins' where a.c->>'tipo'='merma' and public.rest_inv_num(a.c->>'cant')>0
 ), a1 as (select c.ins,sum(c.q) filter (where not c.cocina) venta,sum(c.q) filter (where c.cocina) cocina from con c join ult u on u.ins=c.ins and c.ts>u.ts group by 1
 ), a2 as (select l.ins,sum(l.q) q from lle l join ult u on u.ins=l.ins and l.ts>u.ts and l.ts<=v_h group by 1
 ), a3 as (select m.ins,sum(m.q) q from mer m join ult u on u.ins=m.ins and m.ts>u.ts and m.ts<=v_h group by 1)
 select jsonb_build_object('ahora',v_h,
  'existe',coalesce((select jsonb_object_agg(u.ins,jsonb_build_object('n',round(u.n+coalesce(a2.q,0)-coalesce(a1.venta,0)-coalesce(a1.cocina,0)-coalesce(a3.q,0),4),'base',round(u.n,4),'ts',u.ts,'tipo',u.tipo,
    'llego',round(coalesce(a2.q,0),4),'venta',round(coalesce(a1.venta,0),4),'cocina',round(coalesce(a1.cocina,0),4),'merma',round(coalesce(a3.q,0),4)))
   from ult u left join a1 using(ins) left join a2 using(ins) left join a3 using(ins)),'{}'),
  'dias',case when coalesce(p_dias,0)<=0 then '[]' else coalesce((select jsonb_agg(jsonb_build_array(z.ins,z.f,round(z.v,4),round(z.k,4)) order by z.f,z.ins) from (
    select ins,to_char(to_timestamp(ts/1000.0) at time zone p_zona,'YYYY-MM-DD') f,coalesce(sum(q) filter (where not cocina),0) v,coalesce(sum(q) filter (where cocina),0) k from con where ts>=v_d group by 1,2) z),'[]') end,
  'sinReceta',case when coalesce(p_dias,0)<=0 then '[]' else coalesce((select jsonb_agg(jsonb_build_array(z.plat,z.n) order by z.n desc,z.plat) from (
    select u.plat,sum(u.cant) n from usa u where u.ts>=v_h-28::bigint*86400000 and not exists(select 1 from rec r where r.plat=u.plat) group by 1 order by 2 desc limit 200) z),'[]') end,
  'primera',case when coalesce(p_dias,0)<=0 then null else (select min(ts) from usa where ts>=v_d) end) into v_out;
 return v_out;
end $$;
revoke all on function public.rest_inv_calcula(uuid,integer,text,timestamptz) from public,anon,authenticated;

-- Lo que pregunta la app. Sin p_aparato: los equipos del negocio. Con p_aparato: el personal que entra con su correo.
create or replace function public.rest_inventario_lee(p_cuenta uuid,p_aparato text default null,p_dias integer default 0,p_zona text default 'America/Mexico_City',p_hasta timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_zona text:=p_zona;
begin
 if p_aparato is null then
  if not coalesce(public.es_miembro(p_cuenta),false) then raise exception 'No tienes acceso a este negocio.' using errcode='42501';end if;
 elsif coalesce(public.rest_personal_sesion(p_cuenta,p_aparato)->>'rol','') not in ('gerente','cajero','cocina') then raise exception 'Tu puesto no ve el inventario.' using errcode='42501';end if;
 if not exists(select 1 from pg_timezone_names where name=v_zona) then v_zona:='America/Mexico_City';end if;
 return public.rest_inv_calcula(p_cuenta,p_dias,v_zona,least(coalesce(p_hasta,clock_timestamp()),clock_timestamp()));
end $$;
revoke all on function public.rest_inventario_lee(uuid,text,integer,text,timestamptz) from public,anon;
grant execute on function public.rest_inventario_lee(uuid,text,integer,text,timestamptz) to authenticated;

-- Conteos y mermas del personal que usa su propio teléfono: se agregan una sola vez, con su nombre, y no se cambian.
create or replace function public.rest_inventario_apunta(p_cuenta uuid,p_aparato text,p_id text,p_cuerpo jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_ctx jsonb;v_n jsonb;v_items jsonb;v_e jsonb;v_ts bigint;v_ya bigint:=floor(extract(epoch from clock_timestamp())*1000);v_row public.documentos%rowtype;v_t text:=p_cuerpo->>'tipo';
begin
 v_ctx:=public.rest_personal_sesion(p_cuenta,p_aparato);
 if coalesce(v_ctx->>'rol','') not in ('gerente','cajero','cocina') then raise exception 'Tu puesto no lleva el inventario.' using errcode='42501';end if;
 if coalesce(p_id,'') !~ '^(con|mer)_[a-zA-Z0-9_-]{1,120}$' or coalesce(v_t,'') not in ('conteo','merma') or (v_t='conteo')<>(left(p_id,4)='con_') or length(p_cuerpo::text)>200000 then raise exception 'Ese dato de inventario no es válido.' using errcode='22023';end if;
 v_ts:=least(coalesce(public.rest_inv_num(p_cuerpo->>'ts')::bigint,v_ya),v_ya);
 v_n:=jsonb_strip_nulls(jsonb_build_object('tipo',v_t,'id',p_cuerpo->'id','ts',v_ts,'f',left(p_cuerpo->>'f',10),'h',left(p_cuerpo->>'h',5),'q',v_ctx->'nombre','rev',1));
 if v_t='conteo' then
  select jsonb_object_agg(e.key,jsonb_build_object('n',round(greatest(0,public.rest_inv_num(e.value->>'n')),4),'u',left(e.value->>'u',20))) into v_items
  from jsonb_each(case when jsonb_typeof(p_cuerpo->'items')='object' then p_cuerpo->'items' else '{}' end) e where public.rest_inv_num(e.value->>'n') is not null
   and exists(select 1 from public.documentos i where i.cuenta_id=p_cuenta and i.coleccion='abasto_v1' and i.doc_id='ins_'||e.key);
  if v_items is null then raise exception 'El conteo no trae nada.' using errcode='22023';end if;
  v_e:=public.rest_inv_calcula(p_cuenta,0,'America/Mexico_City',to_timestamp((v_ts-1)/1000.0))->'existe';
  select jsonb_object_agg(e.key,e.value||case when v_e ? e.key then jsonb_build_object('e',v_e->e.key->'n') else '{}' end) into v_items from jsonb_each(v_items) e;
  v_n:=v_n||jsonb_build_object('items',v_items);
 else
  if coalesce(public.rest_inv_num(p_cuerpo->>'cant'),0)<=0 or not exists(select 1 from public.documentos i where i.cuenta_id=p_cuenta and i.coleccion='abasto_v1' and i.doc_id='ins_'||(p_cuerpo->>'ins')) then raise exception 'Escribe cuánto se perdió.' using errcode='22023';end if;
  v_n:=v_n||jsonb_build_object('ins',p_cuerpo->'ins','cant',public.rest_inv_num(p_cuerpo->>'cant'),'unidad',left(p_cuerpo->>'unidad',20),'motivo',left(p_cuerpo->>'motivo',80));
 end if;
 insert into public.documentos(cuenta_id,coleccion,doc_id,cuerpo) values(p_cuenta,'abasto_v1',p_id,v_n) on conflict(cuenta_id,coleccion,doc_id) do nothing;
 select * into v_row from public.documentos where cuenta_id=p_cuenta and coleccion='abasto_v1' and doc_id=p_id;
 return jsonb_build_object('ok',true,'row',jsonb_build_object('doc_id',p_id,'actualizado',v_row.actualizado,'cuerpo',v_row.cuerpo));
end $$;
revoke all on function public.rest_inventario_apunta(uuid,text,text,jsonb) from public,anon;
grant execute on function public.rest_inventario_apunta(uuid,text,text,jsonb) to authenticated;

-- Lo que llega queda con su momento exacto y con lo que traía cada caja ese día. Lo calcula la nube, no el teléfono.
create or replace function public.rest_inv_llegada(p_cuenta uuid,p_partidas jsonb,p_rec jsonb)
returns jsonb language sql stable set search_path=public as $$
 select jsonb_build_object('ts',least(coalesce(public.rest_inv_num(p_rec->>'ts'),floor(extract(epoch from clock_timestamp())*1000)),floor(extract(epoch from clock_timestamp())*1000))::bigint,
  'trae',coalesce((select jsonb_object_agg(q.x->>'id',f.n) from jsonb_array_elements(case when jsonb_typeof(p_partidas)='array' then p_partidas else '[]' end) q(x)
   join public.documentos i on i.cuenta_id=p_cuenta and i.coleccion='abasto_v1' and i.doc_id='ins_'||(q.x->>'ins')
   cross join lateral (select public.rest_inv_factor(q.x->>'unidad',i.cuerpo) n) f where f.n is not null and p_rec->'lineas' ? (q.x->>'id')),'{}'))
$$;
revoke all on function public.rest_inv_llegada(uuid,jsonb,jsonb) from public,anon,authenticated;

-- Dos ajustes a la función de Compras (SQL 111), sin copiarla: acepta los datos nuevos de gerencia y usa lo de arriba al recibir.
do $$ declare d text:=pg_get_functiondef('public.rest_compras_guarda(uuid,text,text,jsonb,integer)'::regprocedure);
 v_tipos text:='''compra'',''fijos'')';v_rec text:='''quien'',v_ctx->''nombre'')))';
begin
 if d not like '%''opcion''%' then
  if position(v_tipos in d)=0 or position(v_rec in d)=0 then raise exception 'Corre primero el SQL 111 (compras de Restaurant) y vuelve a correr este.';end if;
  d:=replace(d,v_tipos,'''compra'',''fijos'',''opcion'',''conteo'',''merma'',''base'',''version'')');
  d:=replace(d,v_rec,'''quien'',v_ctx->''nombre''))||public.rest_inv_llegada(p_cuenta,v_o->''partidas'',v_x))');
  execute d;
 end if;
 -- El personal en su teléfono también sabe para cuántos días se le compra a cada proveedor.
 d:=pg_get_functiondef('public.rest_compras_cuerpo(jsonb,text)'::regprocedure);
 if d not like '%''alcanza''%' then
  if position('''dias'',p_cuerpo->''dias'',' in d)=0 then raise exception 'Corre primero el SQL 111 (compras de Restaurant) y vuelve a correr este.';end if;
  execute replace(d,'''dias'',p_cuerpo->''dias'',','''dias'',p_cuerpo->''dias'',''alcanza'',p_cuerpo->''alcanza'',');
 end if;
end $$;

-- El Lab detecta con esto si ya quedó puesto.
create or replace function public.nuvoor_rest_inventario_disponible()
returns boolean language sql stable as $$ select true $$;
revoke all on function public.nuvoor_rest_inventario_disponible() from public;
grant execute on function public.nuvoor_rest_inventario_disponible() to anon,authenticated;

notify pgrst, 'reload schema';
commit;
select public.nuvoor_rest_inventario_disponible() as inventario_listo;
