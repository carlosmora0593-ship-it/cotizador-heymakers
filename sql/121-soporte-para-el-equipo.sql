-- ============================================================
--  121 · Cualquier persona del equipo puede pedir ayuda a soporte
-- ------------------------------------------------------------
--  Qué arregla: hoy sólo el administrador puede guardar un reporte de ayuda.
--  Si lo escribía alguien de ventas, diseño o producción con su propio acceso,
--  la app decía «enviado» y la base lo rechazaba: nunca llegaba a Nuvoor.
--  Qué hace: cada persona guarda, ve y contesta sus propios reportes. No ve los
--  de sus compañeros. El administrador sigue viendo los de todo su negocio.
--  No borra nada, no cambia reportes que ya existen y se puede correr dos veces.
--  Requiere el SQL 04 y el 19. No depende del 120.
-- ============================================================
begin;

-- Quién lo escribió lo pone la base, no la pantalla.
create or replace function public.nuvoor121_autor_soporte()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.coleccion <> 'soporte' then return new; end if;
  if tg_op = 'UPDATE' and old.coleccion = 'soporte' then
    if old.cuerpo ? 'autorUid' then
      new.cuerpo := jsonb_set(new.cuerpo, '{autorUid}', old.cuerpo->'autorUid', true);
    else
      new.cuerpo := new.cuerpo - 'autorUid';
    end if;
  elsif auth.uid() is not null then
    new.cuerpo := jsonb_set(new.cuerpo, '{autorUid}', to_jsonb(auth.uid()::text), true);
  end if;
  return new;
end $$;
revoke all on function public.nuvoor121_autor_soporte() from public, anon, authenticated;

drop trigger if exists aa_soporte_autor on public.documentos;
create trigger aa_soporte_autor before insert or update on public.documentos
  for each row execute function public.nuvoor121_autor_soporte();

drop policy if exists soporte_equipo_lee on public.documentos;
create policy soporte_equipo_lee on public.documentos
  for select using (coleccion = 'soporte' and public.rol_en(cuenta_id) is not null and cuerpo->>'autorUid' = auth.uid()::text);

drop policy if exists soporte_equipo_crea on public.documentos;
create policy soporte_equipo_crea on public.documentos
  for insert with check (coleccion = 'soporte' and public.rol_en(cuenta_id) is not null and cuerpo->>'autorUid' = auth.uid()::text);

drop policy if exists soporte_equipo_contesta on public.documentos;
create policy soporte_equipo_contesta on public.documentos
  for update using (coleccion = 'soporte' and public.rol_en(cuenta_id) is not null and cuerpo->>'autorUid' = auth.uid()::text)
  with check (coleccion = 'soporte' and public.rol_en(cuenta_id) is not null and cuerpo->>'autorUid' = auth.uid()::text);

-- La pantalla del Lab pregunta si esta migración ya está puesta.
create or replace function public.nuvoor_soporte_equipo_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_soporte_equipo_disponible() from public, anon;
grant execute on function public.nuvoor_soporte_equipo_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '121 · El equipo puede pedir ayuda' as migracion,
       public.nuvoor_soporte_equipo_disponible() as puesta;
