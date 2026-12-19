import SwiftUI

/// Se ve cuando la app no puede abrir app.nuvoor.mx (sin internet o sin señal).
struct SinConexionView: View {
    let reintentar: () -> Void

    var body: some View {
        VStack(spacing: 18) {
            Image("MarcaN").resizable().scaledToFit().frame(width: 72, height: 72)
            Text("Sin conexión")
                .font(.title2.weight(.bold))
            Text("No pudimos abrir Nuvoor. Revisa que tengas internet y vuelve a intentar.")
                .font(.body)
                .foregroundColor(.secondary)
                .multilineTextAlignment(.center)
                .frame(maxWidth: 320)
            Button(action: reintentar) {
                Text("Reintentar")
                    .font(.headline)
                    .padding(.horizontal, 28).padding(.vertical, 12)
                    .background(Color(hex: 0x4458A4))
                    .foregroundColor(.white)
                    .clipShape(Capsule())
            }
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(.systemBackground).ignoresSafeArea())
    }
}
