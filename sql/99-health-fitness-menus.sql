-- ============================================================
--  99 · NUVOOR HEALTH & FITNESS · MENÚS, ALIMENTOS Y ALERGIAS (etapa 3)
--  26 dic 2026. Correr después del 97. Es seguro repetirlo.
--  No agregues aquí correos, nombres de pacientes ni llaves.
-- ============================================================
--  Qué agrega:
--   1. Alimentos propios del consultorio, cada uno con su fuente
--      (etiqueta del producto, tabla de composición o medición propia) y
--      sus alérgenos. No se borran: se retiran.
--   2. La lista de alérgenos de las dos bases de alimentos que trae la app
--      (Base Nuvoor y USDA SR28), para que la base no dependa de lo que
--      mande la pantalla.
--   3. Platillos del consultorio (con sus ingredientes en gramos). Lo que
--      diga la preparación también se revisa contra las alergias.
--   4. Menús: plantillas del consultorio o el menú de un paciente.
--   5. Un menú de un paciente NO se guarda si algo choca con sus alergias
--      a alimentos. La base reconoce 8 grupos (gluten, lácteos, huevo,
--      pescado, mariscos, cacahuate, nueces y soya) por la base de
--      alimentos, por lo que marcó quien dio de alta el alimento y por el
--      nombre. Una alergia fuera de esos grupos sólo se reconoce si el
--      nombre del alimento o de un ingrediente la contiene.
--   6. Antes de cada PDF se revisa otra vez contra las alergias de ese
--      momento (salud_menu_revisa) y queda en la bitácora quién lo sacó.
--   7. Los menús son de nutrición: los ve el nutriólogo y el dueño; los
--      escribe sólo el nutriólogo. Recepción y coaches no los ven.
--
--  Lo que NO cambia: agenda, pacientes, expediente, recetas, Imprenta,
--  Restaurant, Store.
-- ============================================================

begin;

do $$
begin
  if to_regprocedure('public.salud_ve_area(uuid, text)') is null then
    raise exception 'Primero corre el SQL 97 (Health & Fitness expediente).';
  end if;
end $$;

-- ---------- 1. Cómo se reconoce un alérgeno por el nombre ----------
-- La misma lista está en public/salud/js/alergenos.js (la pantalla avisa antes; aquí se decide).
create or replace function public.salud_alergenos_validos()
returns text[] language sql immutable as $$
  select array['gluten','lacteos','huevo','pescado','mariscos','cacahuate','nueces','soya']::text[]
$$;
create or replace function public.salud_texto(p text)
returns text language sql immutable as $$
  select btrim(regexp_replace(translate(lower(coalesce(p, '')), 'áéíóúüñàèìòùâêîôûäëïöç', 'aeiouunaeiouaeiouaeioc'), '[^a-z0-9]+', '_', 'g'), '_')
$$;
create or replace function public.salud_alergenos_de(p_nombre text)
returns text[] language sql immutable as $$
  with n as (select public.salud_texto(p_nombre) as t)
  select array(select g from (
    select 'gluten' g from n where t ~ '(?:^|_)(?:trigo|harinas?(?!_(?:de_)?(?:maiz|arroz|almendras?|coco|garbanzos?|soya|nixtamal|yuca|papa))|pan(?:es)?|panque(?:s|cillos?)?|pastas?|espagueti|spaghetti|macarron(?:es)?|fideos?|tallarin(?:es)?|lasana|ravioles|cuscus|couscous|bulgur|semola|seitan|avena|cebada|centeno|galletas?|bolillos?|teleras?|baguettes?|pizzas?|hot_?cakes|waffles?|crepas?|pasteles|pastel|donas?|croissants?|cervezas?|malta|salvado|empanizad[oa]s?|capead[oa]s?)(?:_|$)'
    union all select 'lacteos' from n where t ~ '(?:^|_)(?:leches?(?!_(?:de_)?(?:almendras?|soya|coco|arroz|avena|cacahuate|nuez))|lacteos?|quesos?|quesillo|panela|requeson|yogur(?:t|th)?s?|jocoque|cremas?(?!_(?:de_)?(?:cacahuate|mani|almendras?|avellanas?|coco))|mantequillas?(?!_(?:de_)?(?:cacahuate|mani|almendras?|nuez))|lactosa|caseina(?:to)?s?|kefir|helados?|natas?|cajetas?|ghee|mozzarella|cheddar|parmesano|chongos|flan(?:es)?|natillas?)(?:_|$)'
    union all select 'huevo' from n where t ~ '(?:^|_)(?:huevos?|claras?|yemas?|mayonesas?|merengues?|albumina|flan(?:es)?|rompope)(?:_|$)'
    union all select 'pescado' from n where t ~ '(?:^|_)(?:pescados?|atun|salmon|sardinas?|bacalao|tilapia|mojarras?|truchas?|robalo|huachinango|merluza|anchoas?|arenques?|caballa|macarela|mero|lenguado|bagre|surimi|charales?|pez|peces)(?:_|$)'
    union all select 'mariscos' from n where t ~ '(?:^|_)(?:mariscos?|camaron(?:es)?|langostas?|langostinos?|cangrejos?|jaibas?|ostion(?:es)?|ostras?|almejas?|mejillon(?:es)?|pulpos?|calamar(?:es)?|callos?_de_hacha|vieiras?|abulon(?:es)?|caracol(?:es)?|crustaceos?|moluscos?)(?:_|$)'
    union all select 'cacahuate' from n where t ~ '(?:^|_)(?:cacahuates?|cacahuetes?|mani(?:es)?)(?:_|$)'
    union all select 'nueces' from n where t ~ '(?:^|_)(?:nuez(?!_moscada)|nueces|almendras?|pistaches?|pistachos?|avellanas?|anacardos?|macadamias?|pinon(?:es)?|pecanas?|castanas?|maranon(?:es)?)(?:_|$)'
    union all select 'soya' from n where t ~ '(?:^|_)(?:soyas?|soja|tofu|edamames?|tempeh|miso|tamari)(?:_|$)'
  ) x)
$$;
revoke all on function public.salud_alergenos_de(text) from public, anon;
grant execute on function public.salud_alergenos_de(text) to authenticated;

-- ---------- 2. Las dos bases de alimentos de la app ----------
-- ref: «c:avena» (Base Nuvoor) o «u18039» (USDA SR28). Sólo los que llevan algún alérgeno.
create table if not exists public.salud_alimentos_base (
  ref        text   primary key check (ref ~ '^(c:[a-z0-9_]{2,30}|u[0-9]{4,6})$'),
  alergenos  text[] not null check (alergenos <@ public.salud_alergenos_validos())
);
alter table public.salud_alimentos_base enable row level security;
revoke all on public.salud_alimentos_base from public, anon;
grant select on public.salud_alimentos_base to authenticated;
drop policy if exists salud_alimentos_base_ver on public.salud_alimentos_base;
create policy salud_alimentos_base_ver on public.salud_alimentos_base for select using (true);

-- >>> base de alimentos (generado)
insert into public.salud_alimentos_base (ref, alergenos) values
 ('c:avena','{gluten}'),
 ('c:panint','{gluten}'),
 ('c:leche','{lacteos}'),
 ('c:yogur','{lacteos}'),
 ('c:panela','{lacteos}'),
 ('c:huevo','{huevo}'),
 ('c:claras','{huevo}'),
 ('c:atun','{pescado}'),
 ('c:salmon','{pescado}'),
 ('c:crema_c','{cacahuate}'),
 ('c:almendra','{nueces}'),
 ('c:nuez','{nueces}'),
 ('c:tofu','{soya}'),
 ('u06483','{lacteos}'),
 ('u06528','{gluten}'),
 ('u06736','{lacteos}'),
 ('u06930','{lacteos}'),
 ('u06955','{lacteos}'),
 ('u06966','{gluten}'),
 ('u06968','{lacteos}'),
 ('u06176','{mariscos}'),
 ('u06182','{lacteos}'),
 ('u06189','{soya}'),
 ('u06411','{lacteos}'),
 ('u06416','{lacteos}'),
 ('u06419','{gluten}'),
 ('u06443','{lacteos}'),
 ('u16087','{cacahuate}'),
 ('u16088','{cacahuate}'),
 ('u16089','{cacahuate}'),
 ('u16091','{cacahuate}'),
 ('u16092','{cacahuate}'),
 ('u14006','{gluten}'),
 ('u16100','{gluten,cacahuate}'),
 ('u16108','{soya}'),
 ('u16110','{soya}'),
 ('u16111','{soya}'),
 ('u16114','{soya}'),
 ('u16118','{soya}'),
 ('u16129','{soya}'),
 ('u14054','{nueces}'),
 ('u15004','{pescado}'),
 ('u15008','{pescado}'),
 ('u15009','{pescado}'),
 ('u15010','{pescado}'),
 ('u15011','{gluten,pescado}'),
 ('u15015','{pescado}'),
 ('u15016','{pescado}'),
 ('u16168','{soya}'),
 ('u16174','{soya}'),
 ('u16222','{soya}'),
 ('u15023','{pescado}'),
 ('u15028','{pescado}'),
 ('u15029','{pescado}'),
 ('u15031','{pescado}'),
 ('u15032','{pescado}'),
 ('u15039','{pescado}'),
 ('u15040','{pescado}'),
 ('u16229','{soya}'),
 ('u16230','{soya}'),
 ('u16231','{soya}'),
 ('u15041','{pescado}'),
 ('u15043','{pescado}'),
 ('u15046','{pescado}'),
 ('u15047','{pescado}'),
 ('u15051','{pescado}'),
 ('u15052','{pescado}'),
 ('u15055','{pescado}'),
 ('u15056','{pescado}'),
 ('u15062','{pescado}'),
 ('u15063','{pescado}'),
 ('u15065','{pescado}'),
 ('u15072','{pescado}'),
 ('u15076','{pescado}'),
 ('u15077','{pescado}'),
 ('u15078','{pescado}'),
 ('u15081','{pescado}'),
 ('u15082','{pescado}'),
 ('u15083','{pescado}'),
 ('u15085','{pescado}'),
 ('u15086','{pescado}'),
 ('u14182','{lacteos}'),
 ('u15087','{pescado}'),
 ('u15091','{pescado}'),
 ('u15092','{pescado}'),
 ('u15101','{pescado}'),
 ('u15102','{pescado}'),
 ('u15109','{pescado}'),
 ('u15110','{pescado}'),
 ('u15111','{pescado}'),
 ('u16389','{cacahuate}'),
 ('u16392','{cacahuate}'),
 ('u15115','{pescado}'),
 ('u15116','{pescado}'),
 ('u15119','{pescado}'),
 ('u15124','{pescado}'),
 ('u15126','{pescado}'),
 ('u15139','{mariscos}'),
 ('u15140','{mariscos}'),
 ('u15114','{pescado}'),
 ('u15141','{mariscos}'),
 ('u15145','{mariscos}'),
 ('u15146','{mariscos}'),
 ('u16409','{soya}'),
 ('u16410','{soya}'),
 ('u15147','{mariscos}'),
 ('u15148','{mariscos}'),
 ('u15150','{gluten,mariscos}'),
 ('u15152','{mariscos}'),
 ('u15154','{mariscos}'),
 ('u15155','{mariscos}'),
 ('u15156','{mariscos}'),
 ('u15157','{mariscos}'),
 ('u15158','{gluten,mariscos}'),
 ('u15159','{mariscos}'),
 ('u15160','{mariscos}'),
 ('u15162','{mariscos}'),
 ('u15164','{mariscos}'),
 ('u15165','{mariscos}'),
 ('u15166','{mariscos}'),
 ('u15167','{mariscos}'),
 ('u15168','{gluten,mariscos}'),
 ('u15169','{mariscos}'),
 ('u15170','{mariscos}'),
 ('u15171','{mariscos}'),
 ('u15172','{mariscos}'),
 ('u15173','{gluten,mariscos}'),
 ('u15175','{mariscos}'),
 ('u15176','{mariscos}'),
 ('u15183','{pescado}'),
 ('u15184','{pescado}'),
 ('u15185','{pescado}'),
 ('u15186','{pescado}'),
 ('u15188','{pescado}'),
 ('u15194','{pescado}'),
 ('u15197','{pescado}'),
 ('u15205','{pescado}'),
 ('u15207','{pescado}'),
 ('u15210','{pescado}'),
 ('u15212','{pescado}'),
 ('u15219','{pescado}'),
 ('u15228','{mariscos}'),
 ('u15230','{mariscos}'),
 ('u15231','{mariscos}'),
 ('u15233','{pescado}'),
 ('u15234','{pescado}'),
 ('u15235','{pescado}'),
 ('u15236','{pescado}'),
 ('u15237','{pescado}'),
 ('u15238','{pescado}'),
 ('u15239','{pescado}'),
 ('u15240','{pescado}'),
 ('u15241','{pescado}'),
 ('u15242','{mariscos}'),
 ('u15243','{mariscos}'),
 ('u15245','{mariscos}'),
 ('u15246','{mariscos}'),
 ('u15260','{pescado}'),
 ('u15261','{pescado}'),
 ('u15262','{pescado}'),
 ('u20120','{gluten}'),
 ('u20124','{gluten}'),
 ('u20125','{gluten}'),
 ('u20133','{gluten}'),
 ('u20134','{gluten}'),
 ('u18037','{gluten}'),
 ('u18038','{gluten}'),
 ('u18039','{gluten}'),
 ('u18040','{gluten}'),
 ('u18041','{gluten}'),
 ('u18042','{gluten}'),
 ('u18047','{gluten}'),
 ('u18048','{gluten}'),
 ('u18049','{gluten}'),
 ('u18050','{gluten}'),
 ('u18051','{gluten}'),
 ('u18053','{gluten}'),
 ('u18055','{gluten}'),
 ('u18057','{gluten}'),
 ('u18060','{gluten}'),
 ('u19201','{lacteos}'),
 ('u19202','{lacteos}'),
 ('u19203','{lacteos}'),
 ('u19204','{lacteos}'),
 ('u19205','{lacteos,huevo}'),
 ('u19206','{lacteos}'),
 ('u19207','{lacteos}'),
 ('u19208','{lacteos}'),
 ('u19209','{lacteos}'),
 ('u19212','{lacteos}'),
 ('u20140','{gluten}'),
 ('u20141','{gluten}'),
 ('u20409','{gluten,huevo}'),
 ('u20420','{gluten}'),
 ('u18061','{gluten}'),
 ('u18064','{gluten}'),
 ('u18065','{gluten}'),
 ('u18070','{gluten}'),
 ('u18076','{gluten}'),
 ('u18077','{gluten}'),
 ('u18078','{gluten}'),
 ('u18079','{gluten}'),
 ('u18084','{gluten}'),
 ('u18932','{gluten,lacteos}'),
 ('u18933','{gluten,lacteos}'),
 ('u18934','{gluten,lacteos}'),
 ('u18935','{gluten}'),
 ('u19218','{lacteos}'),
 ('u19219','{lacteos,nueces}'),
 ('u19226','{lacteos}'),
 ('u19230','{lacteos}'),
 ('u19233','{lacteos}'),
 ('u19234','{lacteos}'),
 ('u19235','{lacteos}'),
 ('u20466','{gluten}'),
 ('u20481','{gluten}'),
 ('u18085','{gluten}'),
 ('u18086','{gluten}'),
 ('u18087','{gluten}'),
 ('u18088','{gluten}'),
 ('u18103','{gluten,lacteos}'),
 ('u18106','{gluten}'),
 ('u18946','{gluten}'),
 ('u18949','{gluten}'),
 ('u18950','{gluten}'),
 ('u18951','{gluten}'),
 ('u19240','{lacteos}'),
 ('u19244','{lacteos}'),
 ('u19260','{lacteos}'),
 ('u19265','{lacteos}'),
 ('u19270','{lacteos}'),
 ('u19271','{lacteos}'),
 ('u20648','{gluten}'),
 ('u18133','{gluten}'),
 ('u18134','{gluten}'),
 ('u18144','{gluten}'),
 ('u18965','{gluten,lacteos}'),
 ('u18967','{gluten}'),
 ('u18968','{gluten}'),
 ('u18972','{gluten,lacteos}'),
 ('u18151','{gluten}'),
 ('u18152','{gluten}'),
 ('u18154','{gluten}'),
 ('u18155','{gluten,lacteos}'),
 ('u18161','{gluten}'),
 ('u18163','{gluten}'),
 ('u18164','{gluten}'),
 ('u18166','{gluten}'),
 ('u19312','{gluten}'),
 ('u19314','{gluten}'),
 ('u19318','{lacteos}'),
 ('u19319','{lacteos}'),
 ('u19320','{lacteos}'),
 ('u19321','{lacteos}'),
 ('u19322','{lacteos,nueces}'),
 ('u19323','{lacteos,nueces}'),
 ('u19324','{lacteos,nueces}'),
 ('u19325','{lacteos,nueces}'),
 ('u19330','{lacteos}'),
 ('u19331','{lacteos}'),
 ('u19332','{lacteos}'),
 ('u18178','{gluten}'),
 ('u18180','{gluten}'),
 ('u18182','{gluten}'),
 ('u18183','{gluten}'),
 ('u18185','{gluten,cacahuate}'),
 ('u18187','{gluten,cacahuate}'),
 ('u18188','{gluten,cacahuate}'),
 ('u18189','{gluten,cacahuate}'),
 ('u18192','{gluten}'),
 ('u18196','{gluten}'),
 ('u18205','{gluten}'),
 ('u18206','{gluten}'),
 ('u18214','{gluten,lacteos}'),
 ('u19047','{gluten}'),
 ('u18217','{gluten}'),
 ('u18218','{gluten,huevo}'),
 ('u18219','{gluten}'),
 ('u18220','{gluten}'),
 ('u18222','{gluten}'),
 ('u18229','{gluten}'),
 ('u18232','{gluten}'),
 ('u18235','{gluten}'),
 ('u18239','{gluten,lacteos}'),
 ('u19413','{gluten}'),
 ('u19414','{gluten}'),
 ('u19416','{gluten}'),
 ('u19420','{cacahuate}'),
 ('u18240','{gluten}'),
 ('u18241','{gluten,lacteos}'),
 ('u18242','{gluten}'),
 ('u18244','{gluten}'),
 ('u18245','{gluten,lacteos}'),
 ('u18254','{gluten}'),
 ('u19088','{lacteos}'),
 ('u19095','{lacteos}'),
 ('u19816','{gluten}'),
 ('u19818','{gluten}'),
 ('u18264','{gluten}'),
 ('u18265','{gluten}'),
 ('u18266','{gluten}'),
 ('u18267','{gluten}'),
 ('u18268','{gluten,huevo}'),
 ('u18275','{gluten}'),
 ('u18279','{gluten}'),
 ('u18280','{gluten}'),
 ('u19867','{lacteos}'),
 ('u18283','{gluten}'),
 ('u18293','{gluten}'),
 ('u18294','{gluten}'),
 ('u18302','{gluten}'),
 ('u18305','{gluten}'),
 ('u18306','{gluten}'),
 ('u18308','{gluten}'),
 ('u18309','{gluten}'),
 ('u19114','{lacteos}'),
 ('u19120','{lacteos}'),
 ('u19121','{lacteos}'),
 ('u19122','{lacteos}'),
 ('u19123','{lacteos}'),
 ('u18344','{gluten,huevo}'),
 ('u18345','{gluten}'),
 ('u18346','{gluten}'),
 ('u18347','{gluten}'),
 ('u18348','{gluten}'),
 ('u18349','{gluten}'),
 ('u18355','{gluten,lacteos}'),
 ('u18360','{gluten}'),
 ('u20012','{gluten}'),
 ('u20013','{gluten}'),
 ('u20028','{gluten}'),
 ('u20029','{gluten}'),
 ('u20033','{gluten}'),
 ('u20034','{gluten}'),
 ('u18365','{gluten}'),
 ('u18367','{gluten}'),
 ('u18390','{gluten,lacteos}'),
 ('u19169','{lacteos,huevo}'),
 ('u19170','{lacteos,huevo}'),
 ('u19183','{lacteos}'),
 ('u20063','{gluten}'),
 ('u20065','{gluten}'),
 ('u20066','{gluten}'),
 ('u18003','{gluten,huevo}'),
 ('u18007','{gluten}'),
 ('u18009','{gluten,lacteos}'),
 ('u18010','{gluten,lacteos}'),
 ('u18011','{gluten,lacteos}'),
 ('u18413','{gluten}'),
 ('u18414','{gluten}'),
 ('u18420','{gluten}'),
 ('u18421','{gluten,lacteos}'),
 ('u18424','{gluten}'),
 ('u19184','{lacteos}'),
 ('u19185','{lacteos}'),
 ('u19188','{lacteos}'),
 ('u19189','{lacteos}'),
 ('u19190','{lacteos}'),
 ('u19191','{lacteos,nueces}'),
 ('u19193','{lacteos}'),
 ('u19194','{lacteos}'),
 ('u19195','{lacteos}'),
 ('u19198','{lacteos}'),
 ('u19199','{lacteos}'),
 ('u20080','{gluten}'),
 ('u20081','{gluten}'),
 ('u20082','{gluten}'),
 ('u20087','{gluten}'),
 ('u20091','{gluten}'),
 ('u20092','{gluten}'),
 ('u20093','{gluten}'),
 ('u20094','{gluten}'),
 ('u20105','{gluten}'),
 ('u20106','{gluten}'),
 ('u20109','{gluten,huevo}'),
 ('u20110','{gluten,huevo}'),
 ('u18016','{gluten,lacteos}'),
 ('u18027','{gluten,huevo}'),
 ('u18028','{gluten,huevo}'),
 ('u18033','{gluten}'),
 ('u18433','{gluten}'),
 ('u18434','{gluten,lacteos}'),
 ('u18451','{gluten}'),
 ('u18453','{gluten}'),
 ('u18430','{gluten}'),
 ('u01255','{huevo}'),
 ('u01260','{lacteos}'),
 ('u01265','{lacteos}'),
 ('u01266','{lacteos}'),
 ('u05092','{gluten}'),
 ('u05093','{gluten}'),
 ('u05101','{gluten}'),
 ('u05102','{gluten}'),
 ('u01284','{lacteos}'),
 ('u01285','{lacteos}'),
 ('u01286','{lacteos}'),
 ('u01287','{lacteos}'),
 ('u01292','{lacteos}'),
 ('u01293','{lacteos}'),
 ('u01294','{lacteos}'),
 ('u01297','{lacteos}'),
 ('u06011','{lacteos}'),
 ('u06019','{gluten}'),
 ('u01303','{lacteos}'),
 ('u06043','{lacteos}'),
 ('u06128','{gluten}'),
 ('u06112','{soya}'),
 ('u04025','{huevo}'),
 ('u04027','{huevo,soya}'),
 ('u04042','{cacahuate}'),
 ('u04044','{soya}'),
 ('u04047','{nueces}'),
 ('u01001','{lacteos}'),
 ('u01004','{lacteos}'),
 ('u01006','{lacteos}'),
 ('u01009','{lacteos}'),
 ('u01015','{lacteos}'),
 ('u01016','{lacteos}'),
 ('u01017','{lacteos}'),
 ('u01019','{lacteos}'),
 ('u01022','{lacteos}'),
 ('u05326','{gluten}'),
 ('u05327','{gluten}'),
 ('u01025','{lacteos}'),
 ('u01026','{lacteos}'),
 ('u01027','{lacteos}'),
 ('u01032','{lacteos}'),
 ('u01033','{lacteos}'),
 ('u01035','{lacteos}'),
 ('u01036','{lacteos}'),
 ('u01040','{lacteos}'),
 ('u01042','{lacteos}'),
 ('u04590','{pescado}'),
 ('u04593','{pescado}'),
 ('u04594','{pescado}'),
 ('u01044','{lacteos}'),
 ('u01047','{lacteos}'),
 ('u01048','{lacteos}'),
 ('u01049','{lacteos}'),
 ('u01055','{lacteos}'),
 ('u01056','{lacteos}'),
 ('u01057','{lacteos,huevo}'),
 ('u01061','{lacteos}'),
 ('u01069','{lacteos}'),
 ('u01070','{lacteos}'),
 ('u04638','{lacteos}'),
 ('u04639','{lacteos}'),
 ('u04640','{lacteos}'),
 ('u04641','{huevo}'),
 ('u01074','{lacteos}'),
 ('u01077','{lacteos}'),
 ('u01079','{lacteos}'),
 ('u01082','{lacteos}'),
 ('u01088','{lacteos}'),
 ('u01089','{lacteos}'),
 ('u01090','{lacteos}'),
 ('u01091','{lacteos}'),
 ('u01092','{lacteos}'),
 ('u01094','{lacteos}'),
 ('u01095','{lacteos}'),
 ('u05631','{mariscos}'),
 ('u01097','{lacteos}'),
 ('u01102','{lacteos}'),
 ('u01103','{lacteos}'),
 ('u01104','{lacteos}'),
 ('u01106','{lacteos}'),
 ('u01114','{lacteos}'),
 ('u01115','{lacteos}'),
 ('u05651','{mariscos}'),
 ('u05652','{mariscos}'),
 ('u01125','{huevo}'),
 ('u01126','{huevo}'),
 ('u01128','{huevo}'),
 ('u01133','{huevo}'),
 ('u01137','{huevo}'),
 ('u05002','{gluten}'),
 ('u05003','{gluten}'),
 ('u05007','{gluten}'),
 ('u05008','{gluten}'),
 ('u01141','{huevo}'),
 ('u01144','{huevo}'),
 ('u01145','{lacteos}'),
 ('u01160','{huevo}'),
 ('u01165','{lacteos}'),
 ('u01166','{lacteos}'),
 ('u01167','{lacteos}'),
 ('u01171','{huevo}'),
 ('u01172','{huevo}'),
 ('u01173','{huevo}'),
 ('u05016','{gluten}'),
 ('u05017','{gluten}'),
 ('u05030','{gluten}'),
 ('u05031','{gluten}'),
 ('u05035','{gluten}'),
 ('u05036','{gluten}'),
 ('u01178','{lacteos}'),
 ('u01179','{lacteos}'),
 ('u01180','{lacteos}'),
 ('u01186','{lacteos}'),
 ('u01187','{lacteos}'),
 ('u01199','{lacteos}'),
 ('u05049','{gluten}'),
 ('u05050','{gluten}'),
 ('u05058','{gluten}'),
 ('u05059','{gluten}'),
 ('u01208','{lacteos}'),
 ('u01214','{lacteos}'),
 ('u01215','{lacteos}'),
 ('u01225','{lacteos}'),
 ('u05067','{gluten}'),
 ('u05068','{gluten}'),
 ('u01229','{lacteos}'),
 ('u01230','{lacteos}'),
 ('u01238','{lacteos}'),
 ('u01242','{lacteos}'),
 ('u05085','{gluten}'),
 ('u05086','{gluten}'),
 ('u25024','{gluten}'),
 ('u43340','{lacteos}'),
 ('u43379','{lacteos}'),
 ('u43405','{lacteos}'),
 ('u43410','{gluten}'),
 ('u43589','{lacteos}'),
 ('u43597','{lacteos}'),
 ('u28292','{gluten}'),
 ('u28299','{gluten}'),
 ('u44158','{gluten}'),
 ('u83110','{pescado}'),
 ('u90560','{mariscos}'),
 ('u28301','{gluten,cacahuate}'),
 ('u28303','{gluten,lacteos}'),
 ('u28304','{gluten}'),
 ('u28305','{gluten}'),
 ('u28310','{gluten}'),
 ('u28315','{gluten}'),
 ('u28316','{gluten}'),
 ('u28317','{gluten}'),
 ('u28318','{gluten}'),
 ('u28322','{gluten}'),
 ('u28332','{gluten}'),
 ('u28346','{gluten}'),
 ('u28347','{gluten}'),
 ('u28348','{gluten}'),
 ('u28349','{gluten}'),
 ('u28351','{gluten}'),
 ('u42136','{lacteos}'),
 ('u42141','{lacteos}'),
 ('u42155','{lacteos}'),
 ('u27044','{gluten}'),
 ('u42186','{lacteos}'),
 ('u42189','{lacteos}'),
 ('u42258','{lacteos}'),
 ('u42291','{cacahuate}'),
 ('u42304','{lacteos}'),
 ('u43098','{gluten}'),
 ('u43109','{gluten}'),
 ('u43274','{lacteos}'),
 ('u43275','{lacteos}'),
 ('u11853','{soya}'),
 ('u11860','{mariscos}'),
 ('u11450','{soya}'),
 ('u11451','{soya}'),
 ('u11452','{soya}'),
 ('u11453','{soya}'),
 ('u11454','{soya}'),
 ('u11475','{mariscos}'),
 ('u11476','{mariscos}'),
 ('u11906','{lacteos}'),
 ('u11907','{lacteos}'),
 ('u11923','{soya}'),
 ('u11924','{soya}'),
 ('u12063','{nueces}'),
 ('u12065','{nueces}'),
 ('u12085','{nueces}'),
 ('u12086','{nueces}'),
 ('u12087','{nueces}'),
 ('u12093','{nueces}'),
 ('u12094','{nueces}'),
 ('u12096','{nueces}'),
 ('u12104','{nueces}'),
 ('u12114','{nueces}'),
 ('u12116','{nueces}'),
 ('u12119','{nueces}'),
 ('u12120','{nueces}'),
 ('u12122','{nueces}'),
 ('u12131','{nueces}'),
 ('u11174','{lacteos}'),
 ('u12132','{nueces}'),
 ('u12135','{cacahuate,nueces}'),
 ('u12137','{cacahuate,nueces}'),
 ('u12142','{nueces}'),
 ('u12143','{nueces}'),
 ('u12144','{nueces}'),
 ('u12147','{nueces}'),
 ('u12151','{nueces}'),
 ('u12152','{nueces}'),
 ('u12154','{nueces}'),
 ('u12156','{nueces}'),
 ('u12157','{nueces}'),
 ('u11211','{soya}'),
 ('u11212','{soya}'),
 ('u12175','{nueces}'),
 ('u12179','{nueces}'),
 ('u12195','{nueces}'),
 ('u12202','{nueces}'),
 ('u12204','{nueces}'),
 ('u12563','{nueces}'),
 ('u12565','{nueces}'),
 ('u12585','{nueces}'),
 ('u12586','{nueces}'),
 ('u12632','{nueces}'),
 ('u12635','{cacahuate,nueces}'),
 ('u12637','{cacahuate,nueces}'),
 ('u12643','{nueces}'),
 ('u12644','{nueces}'),
 ('u12652','{nueces}'),
 ('u12695','{nueces}'),
 ('u11772','{lacteos}')
on conflict (ref) do update set alergenos = excluded.alergenos;
-- <<< base de alimentos (node tools/salud-alergenos-seed.mjs)

-- ---------- 3. Alimentos propios del consultorio ----------
create table if not exists public.salud_alimentos (
  id             uuid        primary key default gen_random_uuid(),
  cuenta_id      uuid        not null references public.cuentas(id) on delete cascade,
  nombre         text        not null check (char_length(btrim(nombre)) between 2 and 80),
  grupo          text        not null default 'Preparados' check (char_length(grupo) between 2 and 30),
  porcion        text        not null default '' check (char_length(porcion) <= 40),
  gramos         numeric     not null check (gramos > 0 and gramos <= 2000),
  kcal           numeric     not null default 0 check (kcal >= 0 and kcal <= 5000),
  prot           numeric     not null default 0 check (prot >= 0 and prot <= 2000),
  carb           numeric     not null default 0 check (carb >= 0 and carb <= 2000),
  grasa          numeric     not null default 0 check (grasa >= 0 and grasa <= 2000),
  alergenos      text[]      not null default '{}' check (alergenos <@ public.salud_alergenos_validos()),
  fuente         text        not null check (fuente in ('etiqueta','tabla','propio')),
  fuente_detalle text        not null default '' check (char_length(fuente_detalle) <= 120),
  dibujo         text        not null default '' check (dibujo ~ '^[a-z0-9_]{0,30}$'),
  creado         timestamptz not null default now(),
  creado_por     uuid        not null default auth.uid(),
  retirado_en    timestamptz
);
alter table public.salud_alimentos add column if not exists dibujo text not null default '' check (dibujo ~ '^[a-z0-9_]{0,30}$');
create index if not exists salud_alimentos_cuenta_idx on public.salud_alimentos(cuenta_id);
alter table public.salud_alimentos enable row level security;
revoke all on public.salud_alimentos from public, anon;
grant select, insert, update on public.salud_alimentos to authenticated;
drop policy if exists salud_alimentos_ver on public.salud_alimentos;
drop policy if exists salud_alimentos_crear on public.salud_alimentos;
drop policy if exists salud_alimentos_cambiar on public.salud_alimentos;
create policy salud_alimentos_ver on public.salud_alimentos for select using (public.salud_ve_area(cuenta_id, 'nutricion'));
create policy salud_alimentos_crear on public.salud_alimentos for insert with check (public.salud_es_de_area(cuenta_id, 'nutricion'));
create policy salud_alimentos_cambiar on public.salud_alimentos for update
  using (public.salud_es_de_area(cuenta_id, 'nutricion')) with check (public.salud_es_de_area(cuenta_id, 'nutricion'));

create or replace function public.salud_alimento_valida()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Lo que dice el nombre también cuenta, aunque no lo hayan marcado.
  new.alergenos := array(select distinct x from unnest(coalesce(new.alergenos, '{}') || public.salud_alergenos_de(new.nombre)) x order by 1);
  if tg_op = 'INSERT' then
    new.creado := now(); new.creado_por := auth.uid(); new.retirado_en := null;
  else
    if old.retirado_en is not null then raise exception 'Ese alimento ya se retiró.' using errcode = '42501'; end if;
    if (new.cuenta_id, new.creado, new.creado_por) is distinct from (old.cuenta_id, old.creado, old.creado_por) then
      raise exception 'Eso no se cambia.' using errcode = '42501';
    end if;
    -- Un alérgeno marcado no se quita: si fue un error, se retira el alimento y se da de alta bien.
    if not (old.alergenos <@ new.alergenos) then
      raise exception 'Un alérgeno marcado no se quita. Retira el alimento y dalo de alta otra vez.' using errcode = '42501';
    end if;
    if new.retirado_en is not null then new.retirado_en := now(); end if;
  end if;
  return new;
end $$;
drop trigger if exists salud_alimento_valida on public.salud_alimentos;
create trigger salud_alimento_valida before insert or update on public.salud_alimentos
  for each row execute function public.salud_alimento_valida();
drop trigger if exists salud_alimentos_no_se_borra on public.salud_alimentos;
create trigger salud_alimentos_no_se_borra before delete on public.salud_alimentos
  for each row execute function public.salud_no_se_borra();

-- ---------- 4. Platillos ----------
-- ingredientes: [{ "ref": "c:avena" | "u18039" | "p:<id>", "nombre": "...", "g": 40 }]
create table if not exists public.salud_platillos (
  id           uuid        primary key default gen_random_uuid(),
  cuenta_id    uuid        not null references public.cuentas(id) on delete cascade,
  nombre       text        not null check (char_length(btrim(nombre)) between 2 and 80),
  porciones    int         not null default 1 check (porciones between 1 and 20),
  preparacion  text        not null default '' check (char_length(preparacion) <= 2000),
  ingredientes jsonb       not null check (jsonb_typeof(ingredientes) = 'array'),
  creado       timestamptz not null default now(),
  creado_por   uuid        not null default auth.uid(),
  actualizado  timestamptz not null default now(),
  retirado_en  timestamptz
);
create index if not exists salud_platillos_cuenta_idx on public.salud_platillos(cuenta_id);
alter table public.salud_platillos enable row level security;
revoke all on public.salud_platillos from public, anon;
grant select, insert, update on public.salud_platillos to authenticated;
drop policy if exists salud_platillos_ver on public.salud_platillos;
drop policy if exists salud_platillos_crear on public.salud_platillos;
drop policy if exists salud_platillos_cambiar on public.salud_platillos;
create policy salud_platillos_ver on public.salud_platillos for select using (public.salud_ve_area(cuenta_id, 'nutricion'));
create policy salud_platillos_crear on public.salud_platillos for insert with check (public.salud_es_de_area(cuenta_id, 'nutricion'));
create policy salud_platillos_cambiar on public.salud_platillos for update
  using (public.salud_es_de_area(cuenta_id, 'nutricion')) with check (public.salud_es_de_area(cuenta_id, 'nutricion'));

-- Alérgenos de un alimento de cualquier fuente: los de la base, los marcados y los del nombre.
-- p_nombre es el que trae el menú; para un alimento propio cuenta también el nombre guardado.
create or replace function public.salud_alergenos_alimento(p_cuenta uuid, p_ref text, p_nombre text)
returns text[] language plpgsql stable security definer set search_path = public as $$
declare v text[] := public.salud_alergenos_de(p_nombre); a public.salud_alimentos%rowtype;
begin
  if p_ref ~ '^(c:[a-z0-9_]{2,30}|u[0-9]{4,6})$' then
    v := v || coalesce((select b.alergenos from public.salud_alimentos_base b where b.ref = p_ref), '{}');
  elsif p_ref ~ '^p:[0-9a-f-]{36}$' then
    select * into a from public.salud_alimentos where id = substr(p_ref, 3)::uuid and cuenta_id = p_cuenta;
    if not found then raise exception 'Ese alimento no es de este consultorio.' using errcode = '22023'; end if;
    v := v || a.alergenos || public.salud_alergenos_de(a.nombre);
  else
    raise exception 'Alimento desconocido.' using errcode = '22023';
  end if;
  return array(select distinct x from unnest(v) x order by 1);
end $$;
revoke all on function public.salud_alergenos_alimento(uuid, text, text) from public, anon, authenticated;

create or replace function public.salud_platillo_valida()
returns trigger language plpgsql security definer set search_path = public as $$
declare i jsonb;
begin
  if jsonb_array_length(new.ingredientes) not between 1 and 40 then
    raise exception 'Un platillo lleva de 1 a 40 ingredientes.' using errcode = '22023';
  end if;
  for i in select * from jsonb_array_elements(new.ingredientes) loop
    if jsonb_typeof(i) <> 'object' or coalesce(i->>'ref', '') !~ '^(c:[a-z0-9_]{2,30}|u[0-9]{4,6}|p:[0-9a-f-]{36})$'
       or char_length(coalesce(i->>'nombre', '')) not between 2 and 120
       or jsonb_typeof(i->'g') <> 'number' or (i->>'g')::numeric <= 0 or (i->>'g')::numeric > 3000 then
      raise exception 'Revisa los ingredientes: cada uno lleva su alimento y sus gramos.' using errcode = '22023';
    end if;
    perform public.salud_alergenos_alimento(new.cuenta_id, i->>'ref', i->>'nombre');
  end loop;
  if tg_op = 'INSERT' then new.creado := now(); new.creado_por := auth.uid(); new.retirado_en := null;
  else
    if old.retirado_en is not null then raise exception 'Ese platillo ya se retiró.' using errcode = '42501'; end if;
    if (new.cuenta_id, new.creado, new.creado_por) is distinct from (old.cuenta_id, old.creado, old.creado_por) then
      raise exception 'Eso no se cambia.' using errcode = '42501';
    end if;
    if new.retirado_en is not null then new.retirado_en := now(); end if;
  end if;
  new.actualizado := now();
  return new;
end $$;
drop trigger if exists salud_platillo_valida on public.salud_platillos;
create trigger salud_platillo_valida before insert or update on public.salud_platillos
  for each row execute function public.salud_platillo_valida();
drop trigger if exists salud_platillos_no_se_borra on public.salud_platillos;
create trigger salud_platillos_no_se_borra before delete on public.salud_platillos
  for each row execute function public.salud_no_se_borra();

-- ---------- 5. Menús ----------
-- dias: de 1 a 7 días; cada día, 5 tiempos (desayuno, colación, comida, colación, cena);
-- cada tiempo, una lista de { "t": "a" (alimento) | "p" (platillo), "ref": "...", "nombre": "...", "g": gramos, "cant": "1/2 taza" }.
create table if not exists public.salud_menus (
  id             uuid        primary key default gen_random_uuid(),
  cuenta_id      uuid        not null references public.cuentas(id) on delete cascade,
  paciente_id    uuid,
  nombre         text        not null check (char_length(btrim(nombre)) between 2 and 80),
  kcal_meta      int         check (kcal_meta between 800 and 6000),
  indicaciones   text        not null default '' check (char_length(indicaciones) <= 1500),
  dias           jsonb       not null check (jsonb_typeof(dias) = 'array'),
  alergias_vistas jsonb      not null default '[]',
  version        int         not null default 1,
  creado         timestamptz not null default now(),
  creado_por     uuid        not null default auth.uid(),
  actualizado    timestamptz not null default now(),
  actualizado_por uuid       not null default auth.uid(),
  archivado_en   timestamptz,
  foreign key (paciente_id, cuenta_id) references public.salud_pacientes(id, cuenta_id) on delete cascade
);
create index if not exists salud_menus_cuenta_idx on public.salud_menus(cuenta_id);
create index if not exists salud_menus_paciente_idx on public.salud_menus(paciente_id);
alter table public.salud_menus enable row level security;
revoke all on public.salud_menus from public, anon;
grant select, insert, update on public.salud_menus to authenticated;
drop policy if exists salud_menus_ver on public.salud_menus;
drop policy if exists salud_menus_crear on public.salud_menus;
drop policy if exists salud_menus_cambiar on public.salud_menus;
create policy salud_menus_ver on public.salud_menus for select using (public.salud_ve_area(cuenta_id, 'nutricion'));
create policy salud_menus_crear on public.salud_menus for insert with check (public.salud_es_de_area(cuenta_id, 'nutricion'));
create policy salud_menus_cambiar on public.salud_menus for update
  using (public.salud_es_de_area(cuenta_id, 'nutricion')) with check (public.salud_es_de_area(cuenta_id, 'nutricion'));

-- Qué de un menú choca con las alergias a alimentos (vivas) de un paciente.
-- Regresa una fila por cosa que choca: el nombre del alimento o platillo y la alergia.
create or replace function public.salud_menu_choques(p_cuenta uuid, p_paciente uuid, p_dias jsonb)
returns table (item text, alergia text) language plpgsql stable security definer set search_path = public as $$
declare d jsonb; tm jsonb; it jsonb; al text[]; nombres text[]; q public.salud_platillos%rowtype; ing jsonb; a record;
begin
  if p_paciente is null then return; end if;
  for d in select * from jsonb_array_elements(p_dias) loop
    for tm in select * from jsonb_array_elements(d) loop
      for it in select * from jsonb_array_elements(tm) loop
        nombres := array[it->>'nombre'];
        if it->>'t' = 'p' then
          select * into q from public.salud_platillos where id = substr(it->>'ref', 3)::uuid and cuenta_id = p_cuenta;
          if not found then raise exception 'Ese platillo no es de este consultorio.' using errcode = '22023'; end if;
          -- La preparación también cuenta: si dice «sirve con queso», lleva lácteos aunque falte el ingrediente.
          al := public.salud_alergenos_de(it->>'nombre') || public.salud_alergenos_de(q.nombre) || public.salud_alergenos_de(q.preparacion);
          nombres := nombres || q.nombre || q.preparacion;
          for ing in select * from jsonb_array_elements(q.ingredientes) loop
            al := al || public.salud_alergenos_alimento(p_cuenta, ing->>'ref', ing->>'nombre');
            nombres := nombres || (ing->>'nombre');
          end loop;
        else
          al := public.salud_alergenos_alimento(p_cuenta, it->>'ref', it->>'nombre');
          if it->>'ref' like 'p:%' then
            nombres := nombres || (select x.nombre from public.salud_alimentos x where x.id = substr(it->>'ref', 3)::uuid);
          end if;
        end if;
        for a in select s.nombre, s.clave from public.salud_alergias s
                  where s.paciente_id = p_paciente and s.tipo = 'alimento' and s.retirada_en is null
                    and (s.clave = any (al)
                         or (not (s.clave = any (public.salud_alergenos_validos())) and char_length(s.clave) >= 4
                             and exists (select 1 from unnest(nombres) n where position(s.clave in public.salud_texto(n)) > 0))) loop
          item := it->>'nombre'; alergia := a.nombre; return next;
        end loop;
      end loop;
    end loop;
  end loop;
end $$;
revoke all on function public.salud_menu_choques(uuid, uuid, jsonb) from public, anon, authenticated;

create or replace function public.salud_menu_valida()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_pac public.salud_pacientes%rowtype; d jsonb; tm jsonb; it jsonb; v_choca text; n int := 0;
begin
  if tg_op = 'UPDATE' then
    if (new.cuenta_id, new.paciente_id, new.creado, new.creado_por) is distinct from (old.cuenta_id, old.paciente_id, old.creado, old.creado_por) then
      raise exception 'Un menú no cambia de paciente ni de consultorio. Haz una copia.' using errcode = '42501';
    end if;
    if old.archivado_en is not null then raise exception 'Ese menú está archivado.' using errcode = '42501'; end if;
    if new.archivado_en is not null then
      if (to_jsonb(new) - 'archivado_en' - 'actualizado' - 'actualizado_por') <> (to_jsonb(old) - 'archivado_en' - 'actualizado' - 'actualizado_por') then
        raise exception 'Archiva el menú sin cambiarlo.' using errcode = '22023';
      end if;
      new.archivado_en := now(); new.actualizado := now(); new.actualizado_por := auth.uid();
      return new;
    end if;
    new.version := old.version + 1;
  else
    new.creado := now(); new.creado_por := auth.uid(); new.version := 1; new.archivado_en := null;
  end if;
  new.actualizado := now(); new.actualizado_por := auth.uid();
  -- Forma: de 1 a 7 días, 5 tiempos cada uno, hasta 30 cosas por tiempo.
  if jsonb_array_length(new.dias) not between 1 and 7 then raise exception 'Un menú lleva de 1 a 7 días.' using errcode = '22023'; end if;
  for d in select * from jsonb_array_elements(new.dias) loop
    if jsonb_typeof(d) <> 'array' or jsonb_array_length(d) <> 5 then raise exception 'Cada día lleva sus 5 tiempos.' using errcode = '22023'; end if;
    for tm in select * from jsonb_array_elements(d) loop
      if jsonb_typeof(tm) <> 'array' or jsonb_array_length(tm) > 30 then raise exception 'Revisa los tiempos del menú.' using errcode = '22023'; end if;
      for it in select * from jsonb_array_elements(tm) loop
        n := n + 1;
        if jsonb_typeof(it) <> 'object' or coalesce(it->>'t', '') not in ('a','p')
           or (it->>'t' = 'p' and coalesce(it->>'ref', '') !~ '^q:[0-9a-f-]{36}$')
           or (it->>'t' = 'a' and coalesce(it->>'ref', '') !~ '^(c:[a-z0-9_]{2,30}|u[0-9]{4,6}|p:[0-9a-f-]{36})$')
           or char_length(coalesce(it->>'nombre', '')) not between 2 and 120 or char_length(coalesce(it->>'cant', '')) > 40
           or jsonb_typeof(it->'g') <> 'number' or (it->>'g')::numeric <= 0 or (it->>'g')::numeric > 3000 then
          raise exception 'Revisa el menú: cada renglón lleva su alimento y sus gramos.' using errcode = '22023';
        end if;
        if it->>'t' = 'a' then perform public.salud_alergenos_alimento(new.cuenta_id, it->>'ref', it->>'nombre');
        elsif not exists (select 1 from public.salud_platillos q where q.id = substr(it->>'ref', 3)::uuid and q.cuenta_id = new.cuenta_id) then
          raise exception 'Ese platillo no es de este consultorio.' using errcode = '22023';
        end if;
      end loop;
    end loop;
  end loop;
  if n = 0 then raise exception 'El menú está vacío.' using errcode = '22023'; end if;
  if new.paciente_id is not null then
    select * into v_pac from public.salud_pacientes where id = new.paciente_id and cuenta_id = new.cuenta_id;
    if v_pac.consentimiento_en is null then
      raise exception 'Falta registrar el consentimiento del paciente antes de escribir en su expediente.' using errcode = '22023';
    end if;
    if not exists (select 1 from public.salud_paciente_areas a where a.paciente_id = new.paciente_id and a.area = 'nutricion') then
      raise exception 'El paciente todavía no está en nutrición. Agrégalo primero.' using errcode = '22023';
    end if;
    -- Lo más importante: nada a lo que sea alérgico.
    select string_agg(distinct c.item || ' (' || c.alergia || ')', ', ') into v_choca
      from public.salud_menu_choques(new.cuenta_id, new.paciente_id, new.dias) c;
    if v_choca is not null then
      raise exception 'No se guardó: el paciente es alérgico a algo del menú: %.', v_choca using errcode = '22023', hint = 'ALERGIA';
    end if;
    new.alergias_vistas := coalesce((select jsonb_agg(jsonb_build_object('clave', s.clave, 'nombre', s.nombre) order by s.nombre)
      from public.salud_alergias s where s.paciente_id = new.paciente_id and s.tipo = 'alimento' and s.retirada_en is null), '[]');
    insert into public.salud_accesos (cuenta_id, paciente_id, usuario_id, accion, area)
      values (new.cuenta_id, new.paciente_id, auth.uid(), 'escribir', 'nutricion');
  else
    new.alergias_vistas := '[]';
  end if;
  return new;
end $$;
drop trigger if exists salud_menu_valida on public.salud_menus;
create trigger salud_menu_valida before insert or update on public.salud_menus
  for each row execute function public.salud_menu_valida();
drop trigger if exists salud_menus_no_se_borra on public.salud_menus;
create trigger salud_menus_no_se_borra before delete on public.salud_menus
  for each row execute function public.salud_no_se_borra();

-- ---------- 6. Antes de cada PDF ----------
-- Revisa el menú contra las alergias de AHORA (pudieron agregarse después de guardarlo).
-- Si algo choca, no regresa el menú: la pantalla no puede armar el PDF.
create or replace function public.salud_menu_revisa(p_menu uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.salud_menus%rowtype; v_choques jsonb; v_al jsonb;
begin
  select * into m from public.salud_menus where id = p_menu;
  if not found or not public.salud_ve_area(m.cuenta_id, 'nutricion') then
    raise exception 'Sin acceso a ese menú.' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(distinct jsonb_build_object('item', c.item, 'alergia', c.alergia)), '[]') into v_choques
    from public.salud_menu_choques(m.cuenta_id, m.paciente_id, m.dias) c;
  if m.paciente_id is not null then
    v_al := coalesce((select jsonb_agg(jsonb_build_object('clave', s.clave, 'nombre', s.nombre) order by s.nombre)
      from public.salud_alergias s where s.paciente_id = m.paciente_id and s.tipo = 'alimento' and s.retirada_en is null), '[]');
  else v_al := '[]'; end if;
  if jsonb_array_length(v_choques) > 0 then
    return jsonb_build_object('ok', false, 'choques', v_choques, 'alergias', v_al);
  end if;
  if m.paciente_id is not null then
    insert into public.salud_accesos (cuenta_id, paciente_id, usuario_id, accion, area)
      values (m.cuenta_id, m.paciente_id, auth.uid(), 'imprimir', 'nutricion');
  end if;
  return jsonb_build_object('ok', true, 'choques', '[]'::jsonb, 'alergias', v_al, 'revisado', now(),
    'menu', to_jsonb(m) - 'alergias_vistas',
    'platillos', coalesce((select jsonb_agg(to_jsonb(q)) from public.salud_platillos q
       where q.cuenta_id = m.cuenta_id and q.id in (select substr(it->>'ref', 3)::uuid from jsonb_array_elements(m.dias) d,
         jsonb_array_elements(d) tm, jsonb_array_elements(tm) it where it->>'t' = 'p')), '[]'));
end $$;
revoke all on function public.salud_menu_revisa(uuid) from public, anon;
grant execute on function public.salud_menu_revisa(uuid) to authenticated;

-- Para la pantalla: revisar un menú sin guardarlo (sólo dice si choca y con qué).
create or replace function public.salud_menu_prueba(p_cuenta uuid, p_paciente uuid, p_dias jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.salud_ve_area(p_cuenta, 'nutricion') then raise exception 'Sin acceso.' using errcode = '42501'; end if;
  if p_paciente is not null and not exists (select 1 from public.salud_pacientes where id = p_paciente and cuenta_id = p_cuenta) then
    raise exception 'Ese paciente no es de este consultorio.' using errcode = '22023';
  end if;
  return coalesce((select jsonb_agg(distinct jsonb_build_object('item', c.item, 'alergia', c.alergia))
    from public.salud_menu_choques(p_cuenta, p_paciente, p_dias) c), '[]');
end $$;
revoke all on function public.salud_menu_prueba(uuid, uuid, jsonb) from public, anon;
grant execute on function public.salud_menu_prueba(uuid, uuid, jsonb) to authenticated;

-- ---------- Señal para el Lab ----------
create or replace function public.nuvoor_health_menus_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_health_menus_disponible() from public, anon;
grant execute on function public.nuvoor_health_menus_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '99 · Health & Fitness menús' as migracion,
       public.nuvoor_health_menus_disponible() as listo,
       (select count(*) from public.salud_alimentos_base) as alimentos_base_con_alergenos,
       (select count(*) from public.salud_menus) as menus;
