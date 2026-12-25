# Nuvoor para iPhone y iPad · primera versión (19 dic 2026)

App nativa (SwiftUI + WKWebView) que abre **en vivo** `https://app.nuvoor.mx/acceso.html?app=ios`,
igual que la app Android (`app-nuvoor/`). Cada vez que se publica la web, la app se actualiza sola;
sólo hay que mandar una versión nueva a la App Store cuando cambia algo de aquí.

## Qué trae

- Pantalla de arranque propia: fondo índigo, la N de Nuvoor que aparece, la estrella y olas que corren.
- Sólo `app.nuvoor.mx` se abre dentro. WhatsApp, correo, teléfono y otras páginas se abren fuera.
- `window.print()` abre la impresión de iPhone (AirPrint o «Guardar en Archivos» como PDF).
- Compartir (`navigator.share`) y descargas (`a[download]` con blob) abren el menú de compartir de iPhone.
- Cámara sólo para `app.nuvoor.mx` (escanear códigos, checar asistencia).
- `alert`, `confirm` y `prompt` de la página como ventanas de iPhone.
- Pantalla «Sin conexión» con «Reintentar» y jalar hacia abajo para recargar.
- Dentro de la app se esconden las licencias, precios y botones de pago (`#licensePanel`, `#stripeManage`, `.soloWeb`).
- La página queda marcada con `data-nuvoor-app="ios"` y `window.NuvoorApp`.

## Lo que NO puede (todavía)

- **Impresoras térmicas Bluetooth clásicas:** iPhone no deja usarlas sin el programa MFi de Apple.
  Sirven impresoras WiFi/red (puerto 9100) o Bluetooth LE; ese puente está pendiente.
- Las ventanas emergentes vacías (`window.open("")`) que usan Restaurant y Store para imprimir no abren.

## Cómo se compila

No hace falta una Mac: el workflow `.github/workflows/app-movil-capturas.yml` lo compila en una Mac de
GitHub y saca capturas en iPhone y iPad. Para hacerlo en una Mac:

```
brew install xcodegen
cd app-ios && xcodegen generate && open Nuvoor.xcodeproj
```

Variables sólo para pruebas (Debug): `NUVOOR_START_URL` (otra página de app.nuvoor.mx),
`NUVOOR_ARRANQUE_FIJO=1`, `NUVOOR_SIN_CONEXION=1`.

## Para subirla a la App Store (lo hace Carlos)

1. Cuenta de Apple Developer (99 USD al año). Como empresa pide número D-U-N-S.
2. Firmar con su equipo: certificados y perfil (se guardan como secretos de GitHub, nunca en el repo).
3. TestFlight para probar en su iPhone y iPad.
4. Ficha: capturas, descripción, aviso de privacidad (`aviso-de-privacidad.html`), cuenta de prueba
   para los revisores y formulario de privacidad.
