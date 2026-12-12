@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Publicar: Lab - Facturar desde la ficha del negocio
echo.
echo  ============================================================
echo   PUBLICAR: boton Facturar en Nuvoor Lab.
echo   - Negocios y cuentas - abrir negocio - Plan y pagos: boton
echo     Facturar junto a Dar de baja y el bloque Pagos y facturas
echo     con cada pago y su estado (por facturar, factura, mes
echo     cerrado o pago real).
echo   - El dialogo arma la factura con Productos y servicios, los
echo     datos fiscales y la forma de pago; tambien un cobro que no
echo     paso por Stripe.
echo   - Por ahora SOLO MODO PRUEBA (sin validez ante el SAT).
echo   Solo cambia el Lab. Despues corre el SQL 52 en Base de datos.
echo  ============================================================
echo.
set BASE=db1135e36e2a7a7f9fecb31a2bcb3a02dc7572b6
set ARBOL=53f483614ad86393e7ce82dfd075e0c1928c54a6
set PAQ=tmp\lab-facturar
set WT=tmp\wlabfact
if not exist "%PAQ%\public\lab.html" goto sinpaquete
if not exist "%PAQ%\public\lab.js" goto sinpaquete
if not exist "%PAQ%\public\lab-facturar.js" goto sinpaquete
if not exist "%PAQ%\public\lab-facturar.css" goto sinpaquete
if not exist "%PAQ%\public\version.json" goto sinpaquete
if not exist "%PAQ%\sql\52-lab-facturar-desde-ficha.sql" goto sinpaquete
git fetch origin main
if errorlevel 1 goto fail
set REMOTO=
for /f %%a in ('git rev-parse origin/main') do set REMOTO=%%a
if not "%REMOTO%"=="%BASE%" goto cambio
if exist "%WT%" git worktree remove --force "%WT%"
git worktree prune
git worktree add --detach "%WT%" origin/main
if errorlevel 1 goto fail
xcopy "%PAQ%" "%WT%" /s /e /i /y /q >nul
if errorlevel 1 goto fallawt
pushd "%WT%"
git add -- public/lab.html public/lab.js public/lab-facturar.js public/lab-facturar.css public/version.json sql/52-lab-facturar-desde-ficha.sql
if errorlevel 1 goto fallapop
git commit -m "Lab: boton Facturar en la ficha del negocio (Plan y pagos, junto a Dar de baja) y bloque Pagos y facturas con cada pago de Stripe o anotado a mano y su estado (por facturar, factura con PDF y XML, timbrando, mes cerrado que va en la global, pago real). El dialogo arma la factura con el concepto de Productos y servicios, la promocion como descuento, los datos fiscales de la ficha (o capturados y guardados en ella) y la forma de pago, y la deja en la cola de facturacion-suscripcion; tambien un cobro que no paso por Stripe. Solo modo prueba; la base revisa permiso, importes, moneda y mes. SQL 52 en Base de datos; sello 20261208-0015" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -m "Claude-Session: https://claude.ai/code/session_01LThfw8QAs6m3zYQ7Ngm53S"
if errorlevel 1 goto fallapop
set ADELANTE=
for /f %%n in ('git rev-list --count origin/main..HEAD') do set ADELANTE=%%n
if not "%ADELANTE%"=="1" goto fallapop
set HECHO=
for /f %%t in ('git rev-parse HEAD:') do set HECHO=%%t
if not "%HECHO%"=="%ARBOL%" goto distinto
echo.
git diff --stat origin/main HEAD
echo.
git push origin HEAD:main
if errorlevel 1 goto fallapop
popd
git -c core.longpaths=true worktree remove --force "%WT%"
if exist "%WT%" rmdir /s /q "\\?\%~dp0%WT%"
git worktree prune
git fetch origin main
echo.
echo  ============================================================
echo   LISTO. En 1 o 2 minutos queda en linea.
echo   Luego, en el Lab: Base de datos - 52 - copiar y correr en
echo   Supabase (SQL Editor). Sin el SQL 52 el bloque lo avisa.
echo  ============================================================
echo.
pause
exit /b 0

:sinpaquete
echo   [X] Falta la carpeta tmp\lab-facturar o uno de sus archivos. No se subio nada; avisale a Claude.
goto fail
:cambio
echo   [X] GitHub cambio desde que Claude preparo esto. No se subio nada; avisale a Claude.
goto fail
:distinto
echo   [X] Lo armado no es identico a lo que Claude probo. No se subio nada; avisale a Claude.
goto fallapop
:fallapop
popd
:fallawt
git worktree remove --force "%WT%" >nul 2>&1
:fail
echo.
echo  ============================================================
echo   NO FUNCIONO. No se perdio nada.
echo   Mandale a Claude una captura de esta ventana.
echo  ============================================================
echo.
pause
exit /b 1
