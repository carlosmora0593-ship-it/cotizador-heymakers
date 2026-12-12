@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Publicar V2: Lab - Facturar desde la ficha del negocio
echo.
echo  ============================================================
echo   PUBLICAR V2: boton Facturar en Nuvoor Lab.
echo   - Negocios y cuentas - abrir negocio - Plan y pagos: boton
echo     Facturar junto a Dar de baja y el bloque Pagos y facturas.
echo   - Por ahora SOLO MODO PRUEBA (sin validez ante el SAT).
echo   - Solo cambia el Lab. No toca la cancelacion CFDI (SQL 52)
echo     ni la funcion facturacion-suscripcion.
echo  ============================================================
echo.
set BASE=fa824f76e6c929f671ac06994a931a1acb2bdd5a
set ARBOL=5153793048d88bdd8d79af7871b5e4549aedafe7
set SQL53=c0a322ef1a8299a87ff1aff2e252695601589caa
set RAMA=feat/lab-facturar-v2
set PAQ=lab-facturar-v2.bundle
echo   ANTES de publicar corre el SQL 53 en Supabase (SQL Editor):
echo   sql\53_lab_facturar_ficha.sql
echo.
choice /c SN /n /m "  Ya corriste el SQL 53 en Supabase? [S/N] "
if errorlevel 2 goto sinsql
git fetch origin main
if errorlevel 1 goto fail
set REMOTO=
for /f %%a in ('git rev-parse origin/main') do set REMOTO=%%a
if not "%REMOTO%"=="%BASE%" goto cambio
git fetch origin %RAMA% >nul 2>&1
if errorlevel 1 goto desdepaquete
goto tomar
:desdepaquete
if not exist "%PAQ%" goto sinrama
git fetch "%PAQ%" %RAMA%
if errorlevel 1 goto sinrama
:tomar
set LISTO=
for /f %%a in ('git rev-parse FETCH_HEAD') do set LISTO=%%a
if "%LISTO%"=="" goto sinrama
set PADRE=
for /f %%a in ('git rev-parse %LISTO%~1') do set PADRE=%%a
if not "%PADRE%"=="%BASE%" goto distinto
set HECHO=
for /f %%t in ('git rev-parse %LISTO%:public') do set HECHO=%%t
if not "%HECHO%"=="%ARBOL%" goto distinto
set HSQL=
for /f %%t in ('git rev-parse %LISTO%:sql/53_lab_facturar_ficha.sql') do set HSQL=%%t
if not "%HSQL%"=="%SQL53%" goto distinto
git cat-file -e %LISTO%:tmp/lab-facturar >nul 2>&1
if not errorlevel 1 goto distinto
echo.
git diff --stat %BASE% %LISTO%
echo.
git push origin %LISTO%:refs/heads/main
if errorlevel 1 goto fail
git fetch origin main
call :indice
echo.
echo  ============================================================
echo   LISTO. En 1 o 2 minutos queda en linea.
echo   Revisa https://app.nuvoor.mx/version.json: "lab" debe decir
echo   20261211-2000. Luego abre el Lab - Negocios y cuentas -
echo   un negocio - Plan y pagos.
echo  ============================================================
echo.
pause
exit /b 0

:indice
if not exist "HISTORIAL-CODEX\INDICE.md" exit /b 0
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p='HISTORIAL-CODEX\INDICE.md';$ok=[string][char]0x2705;$u=New-Object System.Text.UTF8Encoding($false);$t=[IO.File]::ReadAllText($p,$u);$n=[Environment]::NewLine;$ls=$t -split '\r?\n';$hay=$false;for($i=0;$i -lt $ls.Length;$i++){if($ls[$i] -match 'acturar desde la ficha'){$hay=$true;if($ls[$i] -notmatch $ok){$ls[$i]=$ok+' '+$ls[$i]}}};if(-not $hay){$ls=@($ok+' 2026-12-11 Lab: Facturar desde la ficha del negocio (V2, SQL 53, sello 20261211-2000). Publicado con PUBLICAR-LAB-FACTURAR-V2.bat.')+$ls};[IO.File]::WriteAllText($p,($ls -join $n),$u)"
exit /b 0

:sinsql
echo   No se subio nada. Corre primero el SQL 53 y vuelve a abrir este archivo.
goto fail
:sinrama
echo   [X] No encontre la rama %RAMA% en GitHub ni el archivo %PAQ% junto a este .bat. No se subio nada; avisale a Claude.
goto fail
:cambio
echo   [X] GitHub cambio desde que Claude preparo esto (main ya no esta en fa824f7). No se subio nada; avisale a Claude.
goto fail
:distinto
echo   [X] La rama no es identica a lo que Claude probo. No se subio nada; avisale a Claude.
goto fail
:fail
echo.
echo  ============================================================
echo   NO SE PUBLICO. No se perdio nada.
echo   Mandale a Claude una captura de esta ventana.
echo  ============================================================
echo.
pause
exit /b 1
