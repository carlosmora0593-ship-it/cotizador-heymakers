-- ============================================================
--  170 · PUERTA ÚNICA: EL ALTA COMPLETA, GUARDADA EN UN SOLO LUGAR
--  2 ene 2027. Correr después de 63 y 71. Es seguro repetirlo. No borra nada.
--  Todavía no lo corras: espera a que se publique la puerta única.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Qué pide Carlos (2 ene): una sola entrada para todo Nuvoor que pregunte
--  idioma, país, edad, dirección y tipo de negocio; que todo se guarde y se
--  vea en la ficha de cada negocio en Lab; y que se administre desde la app.
--
--  Dónde queda cada cosa:
--   · cuentas_registro        todo lo que contestó cada negocio (un renglón por negocio)
--   · usuarios_nacimiento     mes y año de nacimiento de quien abre la cuenta (aparte: sólo administradores de Nuvoor)
--   · aceptaciones_legales    qué documento aceptó, qué versión y cuándo (ya existía, SQL 63)
--   · cuentas_registro_cambios quién cambió qué dato y cuándo
--   · puerta_opciones         qué idiomas, países y sistemas están abiertos (se cambian desde Lab)
--   · puerta_borradores       el alta a medias de una persona, para seguirla en otro aparato
--  Lab lee todo junto con puerta_ficha(cuenta) y corrige con puerta_ficha_guarda(...).
--
--  Lo que NO cambia: la entrada de hoy (acceso.html), el alta con correo y con
--  Google de hoy, y los negocios que ya existen. A ellos les quedan vacíos los
--  datos nuevos y se les piden después, sin detenerlos.
-- ============================================================

begin;

-- ---------- 1. Opciones de la puerta: se abren y cierran desde Lab ----------
create table if not exists public.puerta_opciones (
  tipo        text not null check (tipo in ('idioma','pais','region','sistema')),
  clave       text not null,
  padre       text not null default '',
  nombre      text not null,
  abierto     boolean not null default false,
  orden       integer not null default 0,
  datos       jsonb not null default '{}'::jsonb,
  actualizado timestamptz not null default now(),
  quien       uuid references auth.users(id) on delete set null,
  primary key (tipo, clave)
);
alter table public.puerta_opciones enable row level security;
revoke all on public.puerta_opciones from anon, authenticated;
-- Repetir este SQL no vuelve a cerrar ni abrir lo que ya se cambió desde Lab.
insert into public.puerta_opciones (tipo, clave, padre, nombre, abierto, orden, datos) values
  ('idioma','es','','Español',true,1,'{}'), ('idioma','en','','English',false,2,'{}'), ('idioma','fr','','Français',false,3,'{}'), ('idioma','pt','','Português',false,4,'{}'),
  ('pais','MX','','México',true,1,'{"moneda":"MXN","lada":"52","tel":[10,10],"incluido":true,"imp":["IVA",16],"cp_ejemplo":"58000"}'),
  ('pais','AR','','Argentina',false,2,'{"moneda":"ARS","lada":"54","tel":[10,11],"incluido":true,"imp":["IVA",21],"cp_ejemplo":"C1001","regiones":["Buenos Aires","Ciudad de Buenos Aires","Catamarca","Chaco","Chubut","Córdoba","Corrientes","Entre Ríos","Formosa","Jujuy","La Pampa","La Rioja","Mendoza","Misiones","Neuquén","Río Negro","Salta","San Juan","San Luis","Santa Cruz","Santa Fe","Santiago del Estero","Tierra del Fuego","Tucumán"]}'),
  ('pais','BO','','Bolivia',false,3,'{"moneda":"BOB","lada":"591","tel":[8,8],"incluido":true,"imp":["IVA",13],"cp":"no","regiones":["Beni","Chuquisaca","Cochabamba","La Paz","Oruro","Pando","Potosí","Santa Cruz","Tarija"]}'),
  ('pais','BR','','Brasil',false,4,'{"moneda":"BRL","lada":"55","tel":[10,11],"incluido":true,"imp":null,"cp_ejemplo":"01310-100","regiones":["Acre","Alagoas","Amapá","Amazonas","Bahia","Ceará","Distrito Federal","Espírito Santo","Goiás","Maranhão","Mato Grosso","Mato Grosso do Sul","Minas Gerais","Pará","Paraíba","Paraná","Pernambuco","Piauí","Rio de Janeiro","Rio Grande do Norte","Rio Grande do Sul","Rondônia","Roraima","Santa Catarina","São Paulo","Sergipe","Tocantins"]}'),
  ('pais','CL','','Chile',false,5,'{"moneda":"CLP","lada":"56","tel":[9,9],"incluido":true,"imp":["IVA",19],"cp_opcional":true,"cp_ejemplo":"8320000","regiones":["Arica y Parinacota","Tarapacá","Antofagasta","Atacama","Coquimbo","Valparaíso","Metropolitana de Santiago","O’Higgins","Maule","Ñuble","Biobío","La Araucanía","Los Ríos","Los Lagos","Aysén","Magallanes"]}'),
  ('pais','CO','','Colombia',false,6,'{"moneda":"COP","lada":"57","tel":[10,10],"incluido":true,"imp":["IVA",19],"comida":["Impuesto al consumo",8],"cp_opcional":true,"cp_ejemplo":"110111","regiones":["Amazonas","Antioquia","Arauca","Atlántico","Bogotá D. C.","Bolívar","Boyacá","Caldas","Caquetá","Casanare","Cauca","Cesar","Chocó","Córdoba","Cundinamarca","Guainía","Guaviare","Huila","La Guajira","Magdalena","Meta","Nariño","Norte de Santander","Putumayo","Quindío","Risaralda","San Andrés y Providencia","Santander","Sucre","Tolima","Valle del Cauca","Vaupés","Vichada"]}'),
  ('pais','CR','','Costa Rica',false,7,'{"moneda":"CRC","lada":"506","tel":[8,8],"incluido":true,"imp":["IVA",13],"cp_ejemplo":"10101","regiones":["Alajuela","Cartago","Guanacaste","Heredia","Limón","Puntarenas","San José"]}'),
  ('pais','EC','','Ecuador',false,8,'{"moneda":"USD","lada":"593","tel":[8,9],"incluido":true,"imp":["IVA",15],"cp_opcional":true,"cp_ejemplo":"170150","regiones":["Azuay","Bolívar","Cañar","Carchi","Chimborazo","Cotopaxi","El Oro","Esmeraldas","Galápagos","Guayas","Imbabura","Loja","Los Ríos","Manabí","Morona Santiago","Napo","Orellana","Pastaza","Pichincha","Santa Elena","Santo Domingo de los Tsáchilas","Sucumbíos","Tungurahua","Zamora Chinchipe"]}'),
  ('pais','SV','','El Salvador',false,9,'{"moneda":"USD","lada":"503","tel":[8,8],"incluido":true,"imp":["IVA",13],"cp_opcional":true,"cp_ejemplo":"1101","regiones":["Ahuachapán","Cabañas","Chalatenango","Cuscatlán","La Libertad","La Paz","La Unión","Morazán","San Miguel","San Salvador","San Vicente","Santa Ana","Sonsonate","Usulután"]}'),
  ('pais','GT','','Guatemala',false,10,'{"moneda":"GTQ","lada":"502","tel":[8,8],"incluido":true,"imp":["IVA",12],"cp_opcional":true,"cp_ejemplo":"01001","regiones":["Alta Verapaz","Baja Verapaz","Chimaltenango","Chiquimula","El Progreso","Escuintla","Guatemala","Huehuetenango","Izabal","Jalapa","Jutiapa","Petén","Quetzaltenango","Quiché","Retalhuleu","Sacatepéquez","San Marcos","Santa Rosa","Sololá","Suchitepéquez","Totonicapán","Zacapa"]}'),
  ('pais','HN','','Honduras',false,11,'{"moneda":"HNL","lada":"504","tel":[8,8],"incluido":true,"imp":["ISV",15],"cp_opcional":true,"cp_ejemplo":"11101","regiones":["Atlántida","Choluteca","Colón","Comayagua","Copán","Cortés","El Paraíso","Francisco Morazán","Gracias a Dios","Intibucá","Islas de la Bahía","La Paz","Lempira","Ocotepeque","Olancho","Santa Bárbara","Valle","Yoro"]}'),
  ('pais','NI','','Nicaragua',false,12,'{"moneda":"NIO","lada":"505","tel":[8,8],"incluido":true,"imp":["IVA",15],"cp_opcional":true,"cp_ejemplo":"11001","regiones":["Boaco","Carazo","Chinandega","Chontales","Costa Caribe Norte","Costa Caribe Sur","Estelí","Granada","Jinotega","León","Madriz","Managua","Masaya","Matagalpa","Nueva Segovia","Río San Juan","Rivas"]}'),
  ('pais','PA','','Panamá',false,13,'{"moneda":"USD","lada":"507","tel":[7,8],"incluido":true,"imp":["ITBMS",7],"cp":"no","regiones":["Bocas del Toro","Chiriquí","Coclé","Colón","Darién","Herrera","Los Santos","Panamá","Panamá Oeste","Veraguas","Comarca Emberá","Comarca Guna Yala","Comarca Ngäbe-Buglé"]}'),
  ('pais','PY','','Paraguay',false,14,'{"moneda":"PYG","lada":"595","tel":[9,9],"incluido":true,"imp":["IVA",10],"cp_opcional":true,"cp_ejemplo":"001001","regiones":["Asunción","Alto Paraguay","Alto Paraná","Amambay","Boquerón","Caaguazú","Caazapá","Canindeyú","Central","Concepción","Cordillera","Guairá","Itapúa","Misiones","Ñeembucú","Paraguarí","Presidente Hayes","San Pedro"]}'),
  ('pais','PE','','Perú',false,15,'{"moneda":"PEN","lada":"51","tel":[9,9],"incluido":true,"imp":["IGV",18],"comida":["IGV",15],"cp_opcional":true,"cp_ejemplo":"15001","regiones":["Amazonas","Áncash","Apurímac","Arequipa","Ayacucho","Cajamarca","Callao","Cusco","Huancavelica","Huánuco","Ica","Junín","La Libertad","Lambayeque","Lima","Loreto","Madre de Dios","Moquegua","Pasco","Piura","Puno","San Martín","Tacna","Tumbes","Ucayali"]}'),
  ('pais','PR','','Puerto Rico',false,16,'{"moneda":"USD","lada":"1","tel":[10,10],"incluido":false,"imp":["IVU",11.5],"cp_ejemplo":"00901","regiones":["Metro","Norte","Este","Centro","Oeste","Sur"]}'),
  ('pais','DO','','República Dominicana',false,17,'{"moneda":"DOP","lada":"1","tel":[10,10],"incluido":true,"imp":["ITBIS",18],"cp_opcional":true,"cp_ejemplo":"10101","regiones":["Distrito Nacional","Azua","Baoruco","Barahona","Dajabón","Duarte","El Seibo","Elías Piña","Espaillat","Hato Mayor","Hermanas Mirabal","Independencia","La Altagracia","La Romana","La Vega","María Trinidad Sánchez","Monseñor Nouel","Monte Cristi","Monte Plata","Pedernales","Peravia","Puerto Plata","Samaná","San Cristóbal","San José de Ocoa","San Juan","San Pedro de Macorís","Sánchez Ramírez","Santiago","Santiago Rodríguez","Santo Domingo","Valverde"]}'),
  ('pais','UY','','Uruguay',false,18,'{"moneda":"UYU","lada":"598","tel":[8,9],"incluido":true,"imp":["IVA",22],"cp_ejemplo":"11000","regiones":["Artigas","Canelones","Cerro Largo","Colonia","Durazno","Flores","Florida","Lavalleja","Maldonado","Montevideo","Paysandú","Río Negro","Rivera","Rocha","Salto","San José","Soriano","Tacuarembó","Treinta y Tres"]}'),
  ('pais','VE','','Venezuela',false,19,'{"moneda":"VES","lada":"58","tel":[10,10],"incluido":true,"imp":["IVA",16],"cp_opcional":true,"cp_ejemplo":"1010","regiones":["Amazonas","Anzoátegui","Apure","Aragua","Barinas","Bolívar","Carabobo","Cojedes","Delta Amacuro","Distrito Capital","Falcón","Guárico","La Guaira","Lara","Mérida","Miranda","Monagas","Nueva Esparta","Portuguesa","Sucre","Táchira","Trujillo","Yaracuy","Zulia"]}'),
  ('pais','CA','','Canadá',false,20,'{"moneda":"CAD","lada":"1","tel":[10,10],"incluido":false,"cp_ejemplo":"M5V 2T6"}'),
  ('pais','US','','Estados Unidos',false,21,'{"moneda":"USD","lada":"1","tel":[10,10],"incluido":false,"imp":["Impuesto de venta",0],"cp_ejemplo":"77002","tasas":{"Alabama":4,"Alaska":0,"Arizona":5.6,"Arkansas":6.5,"California":7.25,"Colorado":2.9,"Connecticut":6.35,"Delaware":0,"District of Columbia":6,"Florida":6,"Georgia":4,"Hawaii":4,"Idaho":6,"Illinois":6.25,"Indiana":7,"Iowa":6,"Kansas":6.5,"Kentucky":6,"Louisiana":5,"Maine":5.5,"Maryland":6,"Massachusetts":6.25,"Michigan":6,"Minnesota":6.875,"Mississippi":7,"Missouri":4.225,"Montana":0,"Nebraska":5.5,"Nevada":6.85,"New Hampshire":0,"New Jersey":6.625,"New Mexico":4.875,"New York":4,"North Carolina":4.75,"North Dakota":5,"Ohio":5.75,"Oklahoma":4.5,"Oregon":0,"Pennsylvania":6,"Rhode Island":7,"South Carolina":6,"South Dakota":4.2,"Tennessee":7,"Texas":6.25,"Utah":6.1,"Vermont":6,"Virginia":5.3,"Washington":6.5,"West Virginia":6,"Wisconsin":5,"Wyoming":4}}'),
  ('sistema','restaurant','','Nuvoor Restaurant',true,1,'{}'), ('sistema','taller','','Nuvoor Imprenta',true,2,'{}'), ('sistema','tiendita','','Nuvoor Store',true,3,'{}'), ('sistema','salud','','Nuvoor Health',false,4,'{}'),
  ('region','ON','CA','Ontario',true,1,'{"imp":[["HST",13]]}'), ('region','QC','CA','Québec',false,2,'{"imp":[["GST",5],["QST",9.975]]}'), ('region','BC','CA','British Columbia',true,3,'{"imp":[["GST",5],["PST",7]]}'),
  ('region','AB','CA','Alberta',true,4,'{"imp":[["GST",5]]}'), ('region','MB','CA','Manitoba',true,5,'{"imp":[["GST",5],["RST",7]]}'), ('region','SK','CA','Saskatchewan',true,6,'{"imp":[["GST",5],["PST",6]]}'),
  ('region','NS','CA','Nova Scotia',true,7,'{"imp":[["HST",14]]}'), ('region','NB','CA','New Brunswick',true,8,'{"imp":[["HST",15]]}'), ('region','NL','CA','Newfoundland and Labrador',true,9,'{"imp":[["HST",15]]}'),
  ('region','PE','CA','Prince Edward Island',true,10,'{"imp":[["HST",15]]}'), ('region','YT','CA','Yukon',true,11,'{"imp":[["GST",5]]}'), ('region','NT','CA','Northwest Territories',true,12,'{"imp":[["GST",5]]}'), ('region','NU','CA','Nunavut',true,13,'{"imp":[["GST",5]]}')
on conflict (tipo, clave) do nothing;

create or replace function public.puerta_abierta(p_tipo text, p_clave text)
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce((select abierto from public.puerta_opciones where tipo = p_tipo and clave = p_clave), false) $$;
revoke all on function public.puerta_abierta(text, text) from public, anon, authenticated;

-- Lo que la pantalla necesita antes de que alguien tenga cuenta. No dice nada de nadie.
create or replace function public.puerta_opciones_ver()
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'altas', public.altas_abiertas(),
    'opciones', (select jsonb_agg(jsonb_build_object('tipo',tipo,'clave',clave,'padre',padre,'nombre',nombre,'abierto',abierto,'datos',datos) order by tipo, orden) from public.puerta_opciones),
    'documentos', (select coalesce(jsonb_object_agg(documento, jsonb_build_object('version',version,'url',url)),'{}'::jsonb) from public.legal_versiones where documento in ('aviso_privacidad','terminos_uso')))
$$;
revoke all on function public.puerta_opciones_ver() from public;
grant execute on function public.puerta_opciones_ver() to anon, authenticated;

create or replace function public.staff_puerta_opcion(p_tipo text, p_clave text, p_abierto boolean)
returns jsonb language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.es_super() then raise exception 'Sólo un administrador de Nuvoor puede abrir o cerrar opciones.' using errcode = '42501'; end if;
  if p_tipo = 'sistema' and p_clave = 'salud' and p_abierto then raise exception 'Health todavía no se publica: no se puede abrir en la puerta.' using errcode = '22023'; end if;
  if p_tipo in ('idioma','pais','sistema') and not p_abierto and not exists (select 1 from public.puerta_opciones where tipo = p_tipo and abierto and clave <> p_clave) then raise exception 'Deja al menos una opción abierta.' using errcode = '22023'; end if;
  update public.puerta_opciones set abierto = coalesce(p_abierto, false), actualizado = now(), quien = auth.uid() where tipo = p_tipo and clave = p_clave;
  if not found then raise exception 'Esa opción no existe.' using errcode = '22023'; end if;
  return public.puerta_opciones_ver();
end $$;
revoke all on function public.staff_puerta_opcion(text, text, boolean) from public, anon;
grant execute on function public.staff_puerta_opcion(text, text, boolean) to authenticated;

-- ---------- 2. Todo lo del alta, en el mismo renglón del negocio ----------
alter table public.cuentas_registro
  add column if not exists correo          text,
  add column if not exists idioma          text,
  add column if not exists pais            text,
  add column if not exists calle           text,
  add column if not exists colonia         text,
  add column if not exists codigo_postal   text,
  add column if not exists sin_local       boolean,
  add column if not exists moneda          text,
  add column if not exists impuesto        jsonb,
  add column if not exists impuesto_incluido boolean,
  add column if not exists frontera        boolean,
  add column if not exists giros           text[],
  add column if not exists otro_giro       text,
  add column if not exists tipos           jsonb,
  add column if not exists atiende         text[],
  add column if not exists entra_con       text,
  add column if not exists plan_alta       text,
  add column if not exists origen          text,
  add column if not exists creado          timestamptz,
  add column if not exists pasa_a          uuid references public.cuentas(id) on delete set null;
comment on column public.cuentas_registro.estado is 'Estado de México o clave de la provincia de Canadá';
comment on column public.cuentas_registro.impuesto is 'Renglones del impuesto: [["IVA",16]] o [["GST",5],["PST",7]]';
comment on column public.cuentas_registro.tipos is 'Detalle por giro: {"taqueria":["pastor","suadero"]}';
comment on column public.cuentas_registro.pasa_a is 'Si en la prueba cambió de sistema: la cuenta donde sigue trabajando';

-- Un negocio de antes puede quedar con datos vacíos: se le piden después.
alter table public.cuentas_registro alter column responsable drop not null, alter column telefono drop not null, alter column ciudad drop not null, alter column estado drop not null;

-- Antes lo podía leer todo el equipo de Nuvoor; ahora trae dirección y correo: sólo el dueño del negocio y los administradores de Nuvoor.
drop policy if exists cuentas_registro_ver on public.cuentas_registro;
create policy cuentas_registro_ver on public.cuentas_registro
  for select using (public.rol_en(cuenta_id) = 'admin' or public.es_super());
revoke insert, update, delete on public.cuentas_registro from anon, authenticated;
revoke all on public.cuentas_registro from anon;

-- Mes y año de nacimiento: aparte, para que ni el negocio ni el resto del equipo lo lean.
create table if not exists public.usuarios_nacimiento (
  usuario_id uuid primary key references auth.users(id) on delete cascade,
  mes        smallint not null check (mes between 1 and 12),
  ano        smallint not null check (ano between 1900 and 2200),
  creado     timestamptz not null default now(),
  corregido  timestamptz,
  corrigio   uuid references auth.users(id) on delete set null
);
alter table public.usuarios_nacimiento enable row level security;
revoke all on public.usuarios_nacimiento from anon, authenticated;

create table if not exists public.cuentas_registro_cambios (
  id        bigserial primary key,
  cuenta_id uuid not null references public.cuentas(id) on delete cascade,
  cuando    timestamptz not null default now(),
  quien     uuid references auth.users(id) on delete set null,
  desde     text not null check (desde in ('alta','negocio','lab')),
  campos    text[] not null,
  antes     jsonb not null default '{}'::jsonb,
  motivo    text
);
create index if not exists cuentas_registro_cambios_idx on public.cuentas_registro_cambios(cuenta_id, cuando desc);
alter table public.cuentas_registro_cambios enable row level security;
revoke all on public.cuentas_registro_cambios from anon, authenticated;

create table if not exists public.puerta_borradores (
  usuario_id  uuid primary key references auth.users(id) on delete cascade,
  datos       jsonb not null,
  actualizado timestamptz not null default now()
);
alter table public.puerta_borradores enable row level security;
revoke all on public.puerta_borradores from anon, authenticated;

-- ---------- 3. Reglas que se revisan aquí, no sólo en la pantalla ----------
-- Con mes y año: 18 años seguros, ya pasado el mes en que los cumple.
create or replace function public.puerta_mayor(p_mes integer, p_ano integer, p_hoy date default current_date)
returns boolean language sql immutable
as $$ select coalesce(p_mes between 1 and 12 and p_ano between 1900 and extract(year from p_hoy)::int
  and (extract(year from p_hoy)::int * 12 + extract(month from p_hoy)::int) - (p_ano * 12 + p_mes) > 216, false) $$;

create or replace function public.puerta_lista(p jsonb, p_max integer)
returns text[] language sql immutable
as $$ select coalesce(array_agg(x order by n), '{}') from (select lower(btrim(x)) as x, n from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality as t(x, n) limit p_max) q where x ~ '^[a-z0-9_]{1,40}$' $$;

create or replace function public.puerta_textos(p jsonb) returns text[] language sql immutable as $$ select case when jsonb_typeof(p) = 'array' then array(select jsonb_array_elements_text(p)) end $$;

-- Revisa y acomoda los datos del negocio. Falla con una frase que la persona entiende.
-- p_actual vacío: alta nueva, todo es obligatorio. Con p_actual (un negocio que ya existe) se revisa lo que traiga y lo que falta se queda vacío.
create or replace function public.puerta_revisa(p jsonb, p_sistema text, p_actual jsonb default null)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare
  d jsonb := jsonb_strip_nulls(coalesce(p, '{}'::jsonb)); v jsonb := coalesce(p_actual, '{}'::jsonb); nueva boolean := p_actual is null;
  tel text; cp text; edo text; pa text; idi text; sl boolean; fr boolean; lis text[]; ati text[]; tip jsonb := '{}'::jsonb; g text; imp jsonb; o public.puerta_opciones%rowtype; reg public.puerta_opciones%rowtype;
  falta boolean; mn int; mx int; ta numeric;
begin
  idi := lower(coalesce(nullif(btrim(d->>'idioma'), ''), case when nueva then 'es' end));
  if idi is not null and idi is distinct from v->>'idioma' and not public.puerta_abierta('idioma', idi) then raise exception 'Nuvoor todavía no está en ese idioma.' using errcode = '22023'; end if;
  if nueva and not public.puerta_abierta('sistema', p_sistema) then raise exception 'Ese sistema todavía no se puede abrir.' using errcode = '22023'; end if;
  pa := upper(nullif(btrim(coalesce(d->>'pais', '')), ''));
  if nueva or pa is not null then
    select * into o from public.puerta_opciones where tipo = 'pais' and clave = pa;
    if not found or (not o.abierto and pa is distinct from v->>'pais') then raise exception 'Nuvoor todavía no abre cuentas en ese país.' using errcode = '22023'; end if;
  end if;
  if char_length(btrim(coalesce(d->>'negocio', ''))) not between 2 and 100 then raise exception 'Escribe el nombre del negocio.' using errcode = '22023'; end if;
  if (nueva or d ? 'responsable') and char_length(btrim(coalesce(d->>'responsable', ''))) not between 3 and 100 then raise exception 'Escribe el nombre de la persona responsable.' using errcode = '22023'; end if;
  if nueva or d ? 'telefono' then
    tel := regexp_replace(coalesce(d->>'telefono', ''), '\D', '', 'g'); g := coalesce(o.datos->>'lada', '52');
    mn := coalesce((o.datos->'tel'->>0)::int, 10); mx := coalesce((o.datos->'tel'->>1)::int, 10);
    if char_length(tel) > mx and left(tel, char_length(g)) = g then tel := substr(tel, char_length(g) + 1); end if;
    if char_length(tel) not between mn and mx or tel ~ '^(.)\1+$' then raise exception 'El teléfono debe tener % números.', case when mn = mx then mn::text else mn || ' a ' || mx end using errcode = '22023'; end if;
  end if;
  if (nueva or d ? 'ciudad') and char_length(btrim(coalesce(d->>'ciudad', ''))) not between 2 and 80 then raise exception 'Escribe la ciudad del negocio.' using errcode = '22023'; end if;
  edo := nullif(btrim(coalesce(d->>'estado', '')), '');
  sl := (d->>'sin_local')::boolean; if nueva then sl := coalesce(sl, false); end if;
  cp := upper(nullif(btrim(coalesce(d->>'codigo_postal', '')), '')); falta := nueva and not sl;
  if pa = 'MX' or pa is null then
    if (nueva or edo is not null) and not coalesce(edo = any(public.nuvoor_estados_mx()), false) then raise exception 'Elige el estado del negocio.' using errcode = '22023'; end if;
    if (falta or cp is not null) and not coalesce(sl, false) and coalesce(cp, '') !~ '^[0-9]{5}$' then raise exception 'El código postal tiene 5 números.' using errcode = '22023'; end if;
    if pa = 'MX' then
      fr := coalesce((d->>'frontera')::boolean, false) and coalesce(edo = any(array['Baja California','Sonora','Chihuahua','Coahuila','Nuevo León','Tamaulipas','Quintana Roo','Chiapas','Campeche','Tabasco']), false);
      imp := jsonb_build_array(jsonb_build_array('IVA', case when fr then 8 else 16 end));
    end if;
  elsif pa = 'CA' then
    edo := upper(edo);
    select * into reg from public.puerta_opciones where tipo = 'region' and padre = pa and clave = edo;
    if not found then raise exception 'Elige la provincia del negocio.' using errcode = '22023'; end if;
    if not reg.abierto and edo is distinct from v->>'estado' then raise exception 'Nuvoor todavía no abre cuentas en esa provincia.' using errcode = '22023'; end if;
    if (falta or cp is not null) and not coalesce(sl, false) and coalesce(cp, '') !~ '^[A-Z][0-9][A-Z][ -]?[0-9][A-Z][0-9]$' then raise exception 'El código postal va así: A1A 1A1.' using errcode = '22023'; end if;
    imp := reg.datos->'imp';
  else
    -- Los demás países: su lista de regiones, su código postal y su impuesto salen de puerta_opciones.
    if edo is null or not (coalesce(o.datos->'regiones', '[]'::jsonb) ? edo or coalesce(o.datos->'tasas', '{}'::jsonb) ? edo) then raise exception 'Elige una región de la lista.' using errcode = '22023'; end if;
    if o.datos->>'cp' = 'no' then cp := null;
    elsif not coalesce(sl, false) and (cp is not null or falta and not coalesce((o.datos->>'cp_opcional')::boolean, false)) and (char_length(coalesce(cp, '')) not between 3 and 12 or cp !~ coalesce(o.datos->>'cp', '.')) then raise exception 'El código postal va así: %.', o.datos->>'cp_ejemplo' using errcode = '22023'; end if;
    if pa = 'US' then
      -- Tasa total en su dirección: la escribe el negocio; si no la sabe, queda la del estado.
      begin ta := nullif(btrim(d->>'tasa'), '')::numeric; exception when others then ta := null; end;
      if ta is null and v->>'pais' = 'US' and v->>'estado' = edo then ta := (v->'impuesto'->0->>1)::numeric; end if;
      if ta is null then ta := (o.datos->'tasas'->>edo)::numeric; end if;
      if ta not between 0 and 20 then raise exception 'Revisa la tasa del impuesto.' using errcode = '22023'; end if;
      imp := jsonb_build_array(jsonb_build_array(o.datos->'imp'->>0, ta));
    else
      imp := case when p_sistema = 'restaurant' and o.datos ? 'comida' then jsonb_build_array(o.datos->'comida') when jsonb_typeof(o.datos->'imp') = 'array' then jsonb_build_array(o.datos->'imp') else '[]'::jsonb end;
    end if;
  end if;
  if (falta or d ? 'calle') and not coalesce(sl, false) and char_length(btrim(coalesce(d->>'calle', ''))) not between 4 and 120 then raise exception 'Escribe la calle y el número.' using errcode = '22023'; end if;
  lis := public.puerta_lista(d->'giros', 3); ati := public.puerta_lista(d->'atiende', 6);
  if (nueva or d ? 'giros') and cardinality(lis) = 0 then raise exception 'Elige qué vendes.' using errcode = '22023'; end if;
  if (nueva or d ? 'atiende') and cardinality(ati) = 0 then raise exception 'Elige cómo atiendes.' using errcode = '22023'; end if;
  foreach g in array lis loop if jsonb_typeof(d->'tipos'->g) = 'array' then tip := tip || jsonb_build_object(g, to_jsonb(public.puerta_lista(d->'tipos'->g, 20))); end if; end loop;
  return jsonb_build_object('negocio', btrim(d->>'negocio'), 'responsable', btrim(d->>'responsable'), 'telefono', tel, 'ciudad', btrim(d->>'ciudad'), 'estado', edo, 'idioma', idi, 'pais', pa,
    'calle', case when sl then null else btrim(d->>'calle') end, 'colonia', case when sl then null else nullif(left(btrim(coalesce(d->>'colonia', '')), 80), '') end, 'codigo_postal', case when sl then null else cp end, 'sin_local', sl,
    'moneda', o.datos->>'moneda', 'impuesto', imp, 'impuesto_incluido', (o.datos->>'incluido')::boolean, 'frontera', fr,
    'giros', case when cardinality(lis) > 0 then to_jsonb(lis) end, 'tipos', case when cardinality(lis) > 0 then tip end, 'atiende', case when cardinality(ati) > 0 then to_jsonb(ati) end,
    'otro_giro', nullif(left(btrim(coalesce(d->>'otro_giro', '')), 80), ''), 'giro', nullif(left(btrim(coalesce(d->>'giro', array_to_string(lis, ', '))), 80), ''));
end $$;
revoke all on function public.puerta_revisa(jsonb, text, jsonb) from public, anon, authenticated;

-- Escribe el renglón y apunta qué cambió. Sólo la usan las funciones de abajo.
create or replace function public.puerta_escribe(p_cuenta uuid, r jsonb, p_desde text, p_motivo text default null)
returns void language plpgsql security definer set search_path = public
as $$
declare v public.cuentas_registro%rowtype; viejo jsonb; C text[]; an jsonb; L text[];
begin
  select * into v from public.cuentas_registro where cuenta_id = p_cuenta for update;
  viejo := case when found then to_jsonb(v) else '{}'::jsonb end;
  insert into public.cuentas_registro as x (cuenta_id, responsable, telefono, ciudad, estado, giro, capturo, creado)
    values (p_cuenta, r->>'responsable', r->>'telefono', r->>'ciudad', r->>'estado', r->>'giro', auth.uid(), now())
    on conflict (cuenta_id) do update set responsable = excluded.responsable, telefono = excluded.telefono, ciudad = excluded.ciudad, estado = excluded.estado, giro = excluded.giro;
  update public.cuentas_registro set
    idioma = r->>'idioma', pais = r->>'pais', calle = r->>'calle', colonia = r->>'colonia', codigo_postal = r->>'codigo_postal', sin_local = (r->>'sin_local')::boolean,
    moneda = r->>'moneda', impuesto = nullif(r->'impuesto', 'null'::jsonb), impuesto_incluido = (r->>'impuesto_incluido')::boolean, frontera = (r->>'frontera')::boolean,
    giros = public.puerta_textos(r->'giros'), otro_giro = r->>'otro_giro', tipos = nullif(r->'tipos', 'null'::jsonb), atiende = public.puerta_textos(r->'atiende'),
    correo = coalesce(r->>'correo', correo), entra_con = coalesce(r->>'entra_con', entra_con), plan_alta = coalesce(r->>'plan_alta', plan_alta), origen = coalesce(r->>'origen', origen),
    capturo = case when p_desde = 'lab' then capturo else auth.uid() end, actualizado = now()
   where cuenta_id = p_cuenta returning * into v;
  select coalesce(array_agg(k), '{}'), coalesce(jsonb_object_agg(k, viejo->k), '{}'::jsonb) into C, an from jsonb_object_keys(to_jsonb(v)) k
   where k not in ('cuenta_id','actualizado','creado','capturo') and (to_jsonb(v)->k) is distinct from coalesce(viejo->k, 'null'::jsonb);
  if cardinality(C) > 0 then insert into public.cuentas_registro_cambios (cuenta_id, quien, desde, campos, antes, motivo) values (p_cuenta, auth.uid(), p_desde, C, case when p_desde = 'alta' then '{}'::jsonb else an end, nullif(left(btrim(coalesce(p_motivo, '')), 200), '')); end if;
end $$;
revoke all on function public.puerta_escribe(uuid, jsonb, text, text) from public, anon, authenticated;

-- El país se cierra después de la primera venta: cambia moneda e impuestos.
create or replace function public.puerta_ya_vendio(p_cuenta uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.documentos where cuenta_id = p_cuenta and coleccion in ('ventas','rest_tickets','caja')) $$;
revoke all on function public.puerta_ya_vendio(uuid) from public, anon, authenticated;

-- ---------- 4. Crear usuario desde la puerta: todavía sin negocio ----------
-- Es la función del SQL 71 con un solo bloque nuevo («Puerta única»).
create or replace function public.al_crear_usuario()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  negocio uuid; sistema text;
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  proveedor text := coalesce(new.raw_app_meta_data->>'provider', 'email');
  vigente text; clave text; con_codigo boolean := false;
begin
  -- Invitados (equipo de Imprenta, personal de Restaurant): no crean negocio.
  if new.invited_at is not null
     or meta->>'nuvoor_personal_invitado' = 'true'
     or meta->>'invitado' = 'true' then
    return new;
  end if;

  -- Google (SQL 71): sin aviso ni datos del negocio. Sólo queda el usuario;
  -- el negocio se pide después con alta_con_google(), que revisa todo.
  if proveedor <> 'email' and nullif(btrim(coalesce(meta->>'aviso_privacidad', '')), '') is null then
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

  -- Puerta única (SQL 170): la cuenta se crea antes que el negocio. El negocio
  -- lo abre puerta_abre(), que revisa edad, documentos y datos completos.
  if meta->>'puerta' = '1' then
    insert into public.aceptaciones_legales (usuario_id, documento, version, origen)
      values (new.id, 'aviso_privacidad', vigente, 'alta')
      on conflict (usuario_id, documento, version) do nothing;
    return new;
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

-- «Agregar un negocio» no sirve para saltarse la puerta: quien no tiene negocio lo abre con el alta completa.
create or replace function public.puerta_sin_negocio()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if coalesce(current_setting('nuvoor.puerta', true), '') = 'si' or auth.uid() is null or new.usuario_id <> auth.uid() or new.rol <> 'admin' then return new; end if;
  -- Quien entró con Google ya tiene su propio candado (SQL 71).
  if exists (select 1 from auth.users where id = new.usuario_id and coalesce(raw_app_meta_data->>'provider', 'email') = 'email')
     and not exists (select 1 from public.membresias where usuario_id = new.usuario_id) then
    raise exception 'Primero termina tu alta: faltan datos de tu negocio.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists aa_puerta_sin_negocio on public.membresias;
create trigger aa_puerta_sin_negocio before insert on public.membresias for each row execute function public.puerta_sin_negocio();

-- ---------- 5. El alta a medias ----------
create or replace function public.puerta_borrador_guarda(p_datos jsonb)
returns boolean language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión para continuar.' using errcode = '42501'; end if;
  if jsonb_typeof(p_datos) is distinct from 'object' or octet_length(p_datos::text) > 8000 then raise exception 'No se pudo guardar tu avance.' using errcode = '22023'; end if;
  insert into public.puerta_borradores (usuario_id, datos) values (auth.uid(), p_datos - 'contrasena' - 'password' - 'pw')
    on conflict (usuario_id) do update set datos = excluded.datos, actualizado = now();
  return true;
end $$;
create or replace function public.puerta_borrador()
returns jsonb language sql stable security definer set search_path = public
as $$ select datos from public.puerta_borradores where usuario_id = auth.uid() $$;
revoke all on function public.puerta_borrador_guarda(jsonb), public.puerta_borrador() from public, anon;
grant execute on function public.puerta_borrador_guarda(jsonb), public.puerta_borrador() to authenticated;

-- ---------- 6. Abrir el negocio: todo o nada ----------
-- p_datos: negocio, responsable, telefono, idioma, pais, calle, colonia, codigo_postal, sin_local, ciudad, estado, frontera,
--          sistema, giros, tipos, atiende, otro_giro, nacimiento {mes, ano}, aviso_privacidad, terminos_uso, codigo
-- p_cuenta: un negocio propio que quedó a medias. Vacío: se crea uno.
create or replace function public.puerta_abre(p_datos jsonb, p_cuenta uuid default null)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid(); d jsonb := coalesce(p_datos, '{}'::jsonb); u record; c public.cuentas%rowtype; r jsonb; sis text; cta uuid := p_cuenta; clave text; con_codigo boolean := false; primera boolean; doc record; m int; y int; nac boolean;
begin
  if yo is null then raise exception 'Inicia sesión para continuar.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('puerta:' || yo::text, 0));
  select email, coalesce(raw_app_meta_data->>'provider', 'email') as via, email_confirmed_at into u from auth.users where id = yo;
  primera := not exists (select 1 from public.membresias where usuario_id = yo);

  if cta is not null then
    select * into c from public.cuentas where id = cta for update;
    if not found or public.rol_en(cta) is distinct from 'admin' then raise exception 'Sólo el dueño del negocio puede terminar el registro.' using errcode = '42501'; end if;
    if c.alta_completa then raise exception 'Este negocio ya está abierto.' using errcode = '22023'; end if;
  end if;
  sis := lower(btrim(coalesce(d->>'sistema', c.producto, '')));
  if c.id is not null and sis <> c.producto and exists (select 1 from public.documentos where cuenta_id = c.id) then raise exception 'Este negocio ya tiene datos en otro sistema.' using errcode = '22023'; end if;
  r := public.puerta_revisa(d, sis);

  -- 18 años: sólo para quien abre la cuenta. A los menores no se les guarda nada.
  select true into nac from public.usuarios_nacimiento where usuario_id = yo;
  if nac is null then
    begin m := (d->'nacimiento'->>'mes')::int; y := (d->'nacimiento'->>'ano')::int; exception when others then m := null; end;
    if m is null or y is null or m not between 1 and 12 or y not between 1900 and extract(year from current_date)::int then raise exception 'Falta tu mes y año de nacimiento.' using errcode = '22023'; end if;
    if not public.puerta_mayor(m, y) then raise exception 'La cuenta de un negocio la abre alguien de 18 años o más.' using errcode = '22023'; end if;
  end if;

  -- Cuentas nuevas abiertas o código vigente: sólo para el primer negocio de la persona (igual que hoy).
  if primera then
    clave := upper(btrim(coalesce(d->>'codigo', '')));
    if clave = '' then select upper(btrim(coalesce(raw_user_meta_data->>'codigo', ''))) into clave from auth.users where id = yo; end if;
    if clave <> '' then con_codigo := coalesce((public.revisa_codigo(clave)->>'ok')::boolean, false); end if;
    if not public.altas_abiertas() and not con_codigo then raise exception 'ALTAS_CERRADAS' using errcode = '42501', hint = 'Las cuentas nuevas están cerradas. Usa un código de invitación.'; end if;
  end if;

  -- Documentos vigentes. Los términos de uso se piden solos el día que existan en legal_versiones.
  if not exists (select 1 from public.legal_versiones where documento = 'aviso_privacidad') then raise exception 'Falta instalar el aviso de privacidad (SQL 63).'; end if;
  for doc in select documento, version from public.legal_versiones where documento in ('aviso_privacidad','terminos_uso') loop
    if not exists (select 1 from public.aceptaciones_legales where usuario_id = yo and documento = doc.documento and version = doc.version) then
      if btrim(coalesce(d->>doc.documento, '')) <> doc.version then raise exception '%', case doc.documento when 'aviso_privacidad' then 'Acepta el aviso de privacidad para continuar.' else 'Acepta los términos de uso para continuar.' end using errcode = '22023'; end if;
      insert into public.aceptaciones_legales (usuario_id, documento, version, origen) values (yo, doc.documento, doc.version, 'alta') on conflict (usuario_id, documento, version) do nothing;
    end if;
  end loop;

  perform set_config('nuvoor.puerta', 'si', true), set_config('nuvoor.alta_autorizada', 'si', true), set_config('makers.cambio_autorizado', 'si', true);
  if cta is null then
    insert into public.cuentas (nombre, producto, productos, plan, estado, vence, es_prueba, alta_completa, alta_completada)
      values (r->>'negocio', sis, array[sis], 'prueba', 'activa', now() + interval '15 days', true, true, now()) returning id into cta;
    insert into public.membresias (usuario_id, cuenta_id, rol) values (yo, cta, 'admin');
  else
    update public.cuentas set nombre = r->>'negocio', producto = sis, productos = array[sis], alta_completa = true, alta_completada = coalesce(alta_completada, now()) where id = cta;
  end if;
  insert into public.perfiles (id, cuenta_id, cuenta_activa, nombre, correo, rol) values (yo, cta, cta, r->>'responsable', u.email, 'admin')
    on conflict (id) do update set cuenta_activa = excluded.cuenta_activa, nombre = coalesce(nullif(btrim(public.perfiles.nombre), ''), excluded.nombre);
  perform set_config('nuvoor.puerta', '', true), set_config('nuvoor.alta_autorizada', '', true), set_config('makers.cambio_autorizado', '', true);
  if nac is null then insert into public.usuarios_nacimiento (usuario_id, mes, ano) values (yo, m, y) on conflict do nothing; end if;
  update public.aceptaciones_legales set cuenta_id = cta where usuario_id = yo and cuenta_id is null;
  perform public.puerta_escribe(cta, r || jsonb_build_object('correo', u.email, 'entra_con', u.via, 'plan_alta', 'prueba', 'origen', 'puerta'), 'alta');
  delete from public.puerta_borradores where usuario_id = yo;
  return jsonb_build_object('ok', true, 'cuenta', cta, 'sistema', sis, 'negocio', r->>'negocio', 'codigo', case when con_codigo then clave end);
end $$;
revoke all on function public.puerta_abre(jsonb, uuid) from public, anon;
grant execute on function public.puerta_abre(jsonb, uuid) to authenticated;

-- ---------- 7. «Mis datos»: lo que el dueño ve y corrige ----------
create or replace function public.puerta_mis_datos(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare c public.cuentas%rowtype; v jsonb; f text[];
begin
  if auth.uid() is null or public.rol_en(p_cuenta) is distinct from 'admin' then raise exception 'Sólo el dueño del negocio puede ver estos datos.' using errcode = '42501'; end if;
  select * into c from public.cuentas where id = p_cuenta;
  select to_jsonb(r) - 'capturo' into v from public.cuentas_registro r where cuenta_id = p_cuenta;
  v := coalesce(v, '{}'::jsonb);
  f := array(select k from unnest(array['idioma','pais','calle','codigo_postal','ciudad','estado','telefono','responsable','giros','atiende']) k
    where coalesce(v->k, 'null'::jsonb) in ('null'::jsonb, '[]'::jsonb) and not (k in ('calle','codigo_postal') and coalesce((v->>'sin_local')::boolean, false)));
  if not exists (select 1 from public.usuarios_nacimiento where usuario_id = auth.uid()) then f := f || 'nacimiento'::text; end if;
  return jsonb_build_object('cuenta', c.id, 'negocio', c.nombre, 'sistema', c.producto, 'plan', c.plan, 'es_prueba', c.es_prueba, 'vence', c.vence, 'completa', c.alta_completa, 'datos', v, 'faltan', to_jsonb(f),
    'pais_fijo', public.puerta_ya_vendio(c.id), 'puede_cambiar_sistema', c.es_prueba and c.plan = 'prueba' and c.vence > now() and v->>'pasa_a' is null);
end $$;
revoke all on function public.puerta_mis_datos(uuid) from public, anon;
grant execute on function public.puerta_mis_datos(uuid) to authenticated;

create or replace function public.puerta_mis_datos_guarda(p_cuenta uuid, p_datos jsonb)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare c public.cuentas%rowtype; v jsonb; r jsonb; m int; y int;
begin
  if auth.uid() is null or public.rol_en(p_cuenta) is distinct from 'admin' then raise exception 'Sólo el dueño del negocio puede cambiar estos datos.' using errcode = '42501'; end if;
  select * into c from public.cuentas where id = p_cuenta for update;
  select to_jsonb(x) into v from public.cuentas_registro x where cuenta_id = p_cuenta; v := coalesce(v, '{}'::jsonb);
  r := public.puerta_revisa(jsonb_build_object('negocio', c.nombre) || jsonb_strip_nulls(v) || (coalesce(p_datos, '{}'::jsonb) - 'nacimiento'), c.producto, v);
  if r->>'pais' is not null and coalesce(v->>'pais', 'MX') <> r->>'pais' and public.puerta_ya_vendio(p_cuenta) then raise exception 'Ya tienes ventas en este negocio: el país sólo lo puede cambiar Nuvoor.' using errcode = '22023'; end if;
  -- La edad se escribe una sola vez; después sólo la corrige Nuvoor.
  if p_datos ? 'nacimiento' and not exists (select 1 from public.usuarios_nacimiento where usuario_id = auth.uid()) then
    begin m := (p_datos->'nacimiento'->>'mes')::int; y := (p_datos->'nacimiento'->>'ano')::int; exception when others then m := null; end;
    if not public.puerta_mayor(m, y) then raise exception 'La cuenta de un negocio la lleva alguien de 18 años o más. Escríbenos para revisarlo.' using errcode = '22023'; end if;
    insert into public.usuarios_nacimiento (usuario_id, mes, ano) values (auth.uid(), m, y);
  end if;
  if r->>'negocio' <> c.nombre then update public.cuentas set nombre = r->>'negocio' where id = p_cuenta; end if;
  perform public.puerta_escribe(p_cuenta, r, 'negocio');
  return public.puerta_mis_datos(p_cuenta);
end $$;
revoke all on function public.puerta_mis_datos_guarda(uuid, jsonb) from public, anon;
grant execute on function public.puerta_mis_datos_guarda(uuid, jsonb) to authenticated;

-- ---------- 8. Cambiar de sistema durante la prueba, sin perder nada ----------
-- Cada sistema guarda distinto, así que no se encima: se abre el sistema nuevo con los mismos días que quedaban
-- y el anterior se queda guardado completo. Regresar al anterior es volver a elegirlo.
create or replace function public.puerta_cambia_sistema(p_cuenta uuid, p_datos jsonb)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare c public.cuentas%rowtype; v jsonb; r jsonb; sis text; cta uuid; an uuid;
begin
  if auth.uid() is null or public.rol_en(p_cuenta) is distinct from 'admin' then raise exception 'Sólo el dueño del negocio puede cambiarlo.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('puerta:' || auth.uid()::text, 0));
  select * into c from public.cuentas where id = p_cuenta for update;
  if not (c.es_prueba and c.plan = 'prueba' and c.vence > now()) then raise exception 'El sistema se cambia durante la prueba gratis. Escríbenos y lo vemos contigo.' using errcode = '22023'; end if;
  select to_jsonb(x) into v from public.cuentas_registro x where cuenta_id = p_cuenta; v := coalesce(v, '{}'::jsonb);
  if v->>'pasa_a' is not null then raise exception 'Este negocio ya cambió de sistema.' using errcode = '22023'; end if;
  sis := lower(btrim(coalesce(p_datos->>'sistema', '')));
  if sis = c.producto then raise exception 'Ya estás en ese sistema.' using errcode = '22023'; end if;
  r := public.puerta_revisa(jsonb_build_object('negocio', c.nombre) || jsonb_strip_nulls(v) || coalesce(p_datos, '{}'::jsonb), sis);
  -- ¿Viene de regreso? Se reabre el que ya tenía, con sus datos.
  select x.cuenta_id into an from public.cuentas_registro x join public.cuentas k on k.id = x.cuenta_id join public.membresias m on m.cuenta_id = k.id and m.usuario_id = auth.uid() and m.rol = 'admin' where x.pasa_a = p_cuenta and k.producto = sis limit 1;
  perform set_config('nuvoor.alta_autorizada', 'si', true), set_config('makers.cambio_autorizado', 'si', true);
  if an is not null then
    cta := an; update public.cuentas_registro set pasa_a = null where cuenta_id = an;
    update public.cuentas set vence = c.vence, estado = 'activa' where id = an;
  else
    insert into public.cuentas (nombre, producto, productos, plan, estado, vence, es_prueba, alta_completa, alta_completada)
      values (r->>'negocio', sis, array[sis], 'prueba', 'activa', c.vence, true, true, now()) returning id into cta;
    insert into public.membresias (usuario_id, cuenta_id, rol) values (auth.uid(), cta, 'admin');
  end if;
  update public.perfiles set cuenta_activa = cta where id = auth.uid();
  perform set_config('nuvoor.alta_autorizada', '', true), set_config('makers.cambio_autorizado', '', true);
  perform public.puerta_escribe(cta, r || jsonb_strip_nulls(jsonb_build_object('correo', v->>'correo', 'entra_con', v->>'entra_con', 'plan_alta', 'prueba', 'origen', 'cambio')), 'negocio');
  update public.cuentas_registro set pasa_a = cta where cuenta_id = p_cuenta;
  return jsonb_build_object('ok', true, 'cuenta', cta, 'sistema', sis, 'guardada', p_cuenta);
end $$;
revoke all on function public.puerta_cambia_sistema(uuid, jsonb) from public, anon;
grant execute on function public.puerta_cambia_sistema(uuid, jsonb) to authenticated;

-- ---------- 9. Lab: la ficha completa, sólo para administradores de Nuvoor ----------
create or replace function public.puerta_ficha(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare c public.cuentas%rowtype; v public.cuentas_registro%rowtype; due uuid;
begin
  if auth.uid() is null or not public.es_super() then raise exception 'Sólo un administrador de Nuvoor puede ver esta ficha.' using errcode = '42501'; end if;
  select * into c from public.cuentas where id = p_cuenta;
  if not found then raise exception 'Ese negocio no existe.' using errcode = '22023'; end if;
  select * into v from public.cuentas_registro where cuenta_id = p_cuenta;
  due := coalesce((select m.usuario_id from public.membresias m where m.cuenta_id = p_cuenta and m.rol = 'admin' order by (m.usuario_id = v.capturo) desc nulls last, m.creado limit 1), v.capturo);
  return jsonb_build_object('cuenta', c.id, 'negocio', c.nombre, 'sistema', c.producto, 'plan', c.plan, 'estado_plan', c.estado, 'es_prueba', c.es_prueba, 'vence', c.vence, 'creada', c.creada, 'alta_completa', c.alta_completa, 'alta_completada', c.alta_completada,
    'datos', case when v.cuenta_id is null then '{}'::jsonb else to_jsonb(v) - 'capturo' end,
    'titular', (select jsonb_build_object('usuario', u.id, 'correo', u.email, 'entra_con', coalesce(u.raw_app_meta_data->>'provider', 'email'), 'ultimo', u.last_sign_in_at) from auth.users u where u.id = due),
    'nacimiento', (select jsonb_build_object('mes', mes, 'ano', ano, 'mayor', public.puerta_mayor(mes, ano), 'corregido', corregido) from public.usuarios_nacimiento where usuario_id = due),
    'documentos', coalesce((select jsonb_agg(jsonb_build_object('documento', documento, 'version', version, 'aceptado', aceptado) order by aceptado) from public.aceptaciones_legales where usuario_id = due), '[]'::jsonb),
    'cambios', coalesce((select jsonb_agg(z) from (select x.cuando, x.desde, x.campos, x.antes, x.motivo, coalesce(p.nombre, s.nombre) as quien from public.cuentas_registro_cambios x left join public.perfiles p on p.id = x.quien left join public.staff s on s.id = x.quien where x.cuenta_id = p_cuenta order by x.cuando desc limit 20) z), '[]'::jsonb));
end $$;
revoke all on function public.puerta_ficha(uuid) from public, anon;
grant execute on function public.puerta_ficha(uuid) to authenticated;

create or replace function public.puerta_ficha_guarda(p_cuenta uuid, p_datos jsonb, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare c public.cuentas%rowtype; v jsonb; r jsonb; due uuid; m int; y int; an jsonb;
begin
  if auth.uid() is null or not public.es_super() then raise exception 'Sólo un administrador de Nuvoor puede corregir esta ficha.' using errcode = '42501'; end if;
  select * into c from public.cuentas where id = p_cuenta for update;
  if not found then raise exception 'Ese negocio no existe.' using errcode = '22023'; end if;
  select to_jsonb(x) into v from public.cuentas_registro x where cuenta_id = p_cuenta; v := coalesce(v, '{}'::jsonb);
  if (coalesce(p_datos, '{}'::jsonb) - 'nacimiento') <> '{}'::jsonb then
    r := public.puerta_revisa(jsonb_build_object('negocio', c.nombre) || jsonb_strip_nulls(v) || (p_datos - 'nacimiento'), c.producto, v);
    if r->>'negocio' <> c.nombre then update public.cuentas set nombre = r->>'negocio' where id = p_cuenta; end if;
    perform public.puerta_escribe(p_cuenta, r, 'lab', p_motivo);
  end if;
  if p_datos ? 'nacimiento' then
    due := (public.puerta_ficha(p_cuenta)->'titular'->>'usuario')::uuid;
    begin m := (p_datos->'nacimiento'->>'mes')::int; y := (p_datos->'nacimiento'->>'ano')::int; exception when others then m := null; end;
    if due is null or m is null or y is null or m not between 1 and 12 or y not between 1900 and extract(year from current_date)::int then raise exception 'Revisa el mes y el año.' using errcode = '22023'; end if;
    insert into public.usuarios_nacimiento (usuario_id, mes, ano, corregido, corrigio) values (due, m, y, now(), auth.uid()) on conflict (usuario_id) do update set mes = excluded.mes, ano = excluded.ano, corregido = now(), corrigio = auth.uid();
    insert into public.cuentas_registro_cambios (cuenta_id, quien, desde, campos, motivo) values (p_cuenta, auth.uid(), 'lab', '{nacimiento}', nullif(left(btrim(coalesce(p_motivo, '')), 200), ''));
  end if;
  return public.puerta_ficha(p_cuenta);
end $$;
revoke all on function public.puerta_ficha_guarda(uuid, jsonb, text) from public, anon;
grant execute on function public.puerta_ficha_guarda(uuid, jsonb, text) to authenticated;

-- ---------- 10. Señal para la pantalla y el Lab ----------
create or replace function public.nuvoor_puerta_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_puerta_disponible() from public;
grant execute on function public.nuvoor_puerta_disponible() to anon, authenticated;

notify pgrst, 'reload schema';
commit;

select '170 · Puerta única' as migracion,
       (select string_agg(nombre, ', ' order by orden) from public.puerta_opciones where tipo = 'pais' and abierto) as paises_abiertos,
       (select count(*) from public.cuentas_registro where pais is null) as negocios_sin_datos_nuevos;
