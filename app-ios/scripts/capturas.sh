#!/usr/bin/env bash
# Saca capturas de la app de iPhone en el simulador de iPhone y de iPad (lo corre GitHub Actions en una Mac).
set -euo pipefail
APP="$(find app-ios/build/Build/Products -maxdepth 2 -name 'Nuvoor.app' -path '*iphonesimulator*' | head -1)"
OUT="app-ios/capturas"; mkdir -p "$OUT"
[ -n "$APP" ] || { echo "No se encontró Nuvoor.app"; exit 1; }

elige() { # $1 = iphone | ipad
  xcrun simctl list devices available -j | python3 -c '
import json, sys, re
tipo = sys.argv[1]
datos = json.load(sys.stdin)["devices"]
def ver(rt):
    m = re.search(r"iOS-(\d+)-(\d+)", rt); return (int(m.group(1)), int(m.group(2))) if m else (0, 0)
gustos = ["iPhone 16 Pro", "iPhone 17 Pro", "iPhone 15 Pro", "iPhone"] if tipo == "iphone" else ["iPad Pro 13-inch", "iPad Pro (12.9-inch)", "iPad Pro", "iPad Air", "iPad"]
for gusto in gustos:
    for rt in sorted(datos, key=ver, reverse=True):
        if "iOS" not in rt: continue
        for d in datos[rt]:
            if d["name"].startswith(gusto) and "Max" not in d["name"] and "Plus" not in d["name"]:
                print(d["udid"], d["name"].replace(" ", "_").replace("(", "").replace(")", "")); sys.exit(0)
sys.exit(1)' "$1"
}

for tipo in iphone ipad; do
  read -r UDID NOMBRE < <(elige "$tipo")
  echo "== $tipo: $NOMBRE ($UDID)"
  xcrun simctl boot "$UDID" || true
  xcrun simctl bootstatus "$UDID" -b
  xcrun simctl status_bar "$UDID" override --time "9:41" --batteryState charged --batteryLevel 100 --wifiBars 3 --cellularBars 4 || true
  xcrun simctl install "$UDID" "$APP"
  tiro() { # nombre, segundos, variables...
    local nombre="$1" espera="$2"; shift 2
    xcrun simctl terminate "$UDID" mx.nuvoor.app >/dev/null 2>&1 || true
    env "$@" xcrun simctl launch "$UDID" mx.nuvoor.app
    sleep "$espera"
    xcrun simctl io "$UDID" screenshot "$OUT/ios-$tipo-$nombre.png"
  }
  tiro 1-arranque 3 SIMCTL_CHILD_NUVOOR_ARRANQUE_FIJO=1
  tiro 2-entrada 14 SIMCTL_CHILD_NUVOOR_X=0
  tiro 3-demo 14 SIMCTL_CHILD_NUVOOR_START_URL=https://app.nuvoor.mx/demo.html
  tiro 4-sin-conexion 4 SIMCTL_CHILD_NUVOOR_SIN_CONEXION=1
  xcrun simctl shutdown "$UDID" || true
done
ls -la "$OUT"
