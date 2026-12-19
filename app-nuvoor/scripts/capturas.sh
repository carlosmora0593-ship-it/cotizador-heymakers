#!/usr/bin/env bash
# Saca capturas del APK de prueba en el emulador (lo corre GitHub Actions). $1 = telefono | tablet
set -eu
PERFIL="$1"; OUT="app-nuvoor/capturas"; mkdir -p "$OUT"
APK="app-nuvoor/app/build/outputs/apk/debug/app-debug.apk"
adb wait-for-device
adb install -r -g "$APK"
adb shell settings put global sysui_demo_allowed 1 || true
adb shell am broadcast -a com.android.systemui.demo -e command enter >/dev/null || true
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941 >/dev/null || true
tiro() { # nombre, segundos, extras de am start...
  local nombre="$1" espera="$2"; shift 2
  adb shell am force-stop mx.nuvoor.app
  adb shell am start -n mx.nuvoor.app/com.heymakers.restaurant.MainActivity "$@"
  sleep "$espera"
  adb exec-out screencap -p > "$OUT/android-$PERFIL-$nombre.png"
}
# La primera vez el emulador tarda en preparar el navegador interno: se abre una vez sin captura.
adb shell am start -n mx.nuvoor.app/com.heymakers.restaurant.MainActivity
sleep 25
tiro 1-arranque 6 --ez arranque_fijo true
tiro 2-entrada 18
tiro 3-sin-conexion 8 --ez sin_conexion true
ls -la "$OUT"
