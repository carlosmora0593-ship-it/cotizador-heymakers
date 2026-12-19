import SwiftUI

/// Nuvoor para iPhone y iPad.
/// La app abre en vivo https://app.nuvoor.mx (la misma entrada que la web y la app Android),
/// con una pantalla de arranque propia y lo que la web no puede hacer sola dentro de una app:
/// imprimir, compartir, guardar archivos, cámara y una pantalla para cuando no hay internet.
@main
struct NuvoorApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}
