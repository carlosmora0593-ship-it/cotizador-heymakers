import SwiftUI

struct ContentView: View {
    @StateObject private var web = ModeloWeb()
    @State private var mostrarArranque = true
    @State private var tiempoMinimo = false

    var body: some View {
        ZStack {
            Color(.systemBackground).ignoresSafeArea()

            NuvoorWebView(modelo: web)

            if web.sinConexion {
                SinConexionView { web.reintentar() }
                    .transition(.opacity)
                    .zIndex(1)
            }

            if mostrarArranque {
                ArranqueOla()
                    .transition(.opacity)
                    .zIndex(2)
            }
        }
        .onAppear {
            // El arranque se ve al menos 1.8 s, para que la animación termine.
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.8) {
                tiempoMinimo = true
                quitarArranqueSiToca()
            }
            // Si la página tarda mucho, el arranque se quita de todos modos.
            DispatchQueue.main.asyncAfter(deadline: .now() + 9) {
                tiempoMinimo = true
                web.primeraCargaLista = true
                quitarArranqueSiToca()
            }
        }
        .onReceive(web.$primeraCargaLista) { _ in quitarArranqueSiToca() }
        .onReceive(web.$sinConexion) { _ in quitarArranqueSiToca() }
        .sheet(item: $web.compartir) { item in
            HojaCompartir(elementos: item.elementos)
        }
    }

    private func quitarArranqueSiToca() {
        if ModeloWeb.arranqueFijo { return }
        guard tiempoMinimo, web.primeraCargaLista || web.sinConexion else { return }
        withAnimation(.easeOut(duration: 0.45)) { mostrarArranque = false }
    }
}

struct HojaCompartir: UIViewControllerRepresentable {
    let elementos: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: elementos, applicationActivities: nil)
    }
    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
