import SwiftUI

/// Pantalla de arranque: fondo índigo de Nuvoor, el logo que aparece y olas que se mueven abajo,
/// igual que la nueva entrada de app.nuvoor.mx.
struct ArranqueOla: View {
    @State private var verN = false
    @State private var verEstrella = false
    @State private var verPalabra = false
    @State private var verCarga = false
    @State private var brillo = false

    var body: some View {
        GeometryReader { geo in
            ZStack {
                LinearGradient(
                    colors: [Color(hex: 0x141C3D), Color(hex: 0x2B3C86), Color(hex: 0x4458A4), Color(hex: 0x5D74D8)],
                    startPoint: .topLeading, endPoint: .bottomTrailing)
                RadialGradient(colors: [Color(hex: 0x79CCE0, alpha: 0.38), .clear],
                               center: UnitPoint(x: 0.85, y: 0), startRadius: 0, endRadius: geo.size.height * 0.6)
                RadialGradient(colors: [Color(hex: 0x9B93E3, alpha: 0.32), .clear],
                               center: UnitPoint(x: 0, y: 0.3), startRadius: 0, endRadius: geo.size.height * 0.5)

                VStack(spacing: 16) {
                    ZStack(alignment: .topTrailing) {
                        Image("MarcaN")
                            .resizable().scaledToFit()
                            .frame(width: 104, height: 104)
                            .mask(alignment: .leading) {
                                Rectangle().frame(width: verN ? 104 : 0)
                            }
                            .blur(radius: verN ? 0 : 8)
                            .offset(y: verN ? 0 : 12)
                        Image("MarcaEstrella")
                            .resizable().scaledToFit()
                            .frame(width: 32, height: 32)
                            .offset(x: 8, y: -7)
                            .rotationEffect(.degrees(verEstrella ? 0 : -120))
                            .scaleEffect(verEstrella ? 1 : 0.4)
                            .opacity(verEstrella ? 1 : 0)
                            .shadow(color: Color(hex: 0xC5F04A, alpha: brillo ? 0.85 : 0.2), radius: brillo ? 12 : 2)
                    }
                    Image("MarcaPalabra")
                        .renderingMode(.template)
                        .resizable().scaledToFit()
                        .foregroundColor(.white)
                        .frame(width: 140, height: 30)
                        .mask(alignment: .leading) {
                            Rectangle().frame(width: verPalabra ? 140 : 0)
                        }
                    BarraCarga().opacity(verCarga ? 1 : 0)
                }
                .position(x: geo.size.width / 2, y: geo.size.height * 0.42)

                VStack {
                    Spacer()
                    Olas().frame(height: max(130, geo.size.height * 0.26))
                }
            }
            .ignoresSafeArea()
        }
        .ignoresSafeArea()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Nuvoor está abriendo")
        .onAppear {
            withAnimation(.timingCurve(0.2, 0.8, 0.2, 1, duration: 0.85).delay(0.15)) { verN = true }
            withAnimation(.spring(response: 0.55, dampingFraction: 0.55).delay(0.6)) { verEstrella = true }
            withAnimation(.easeOut(duration: 0.5).delay(0.85)) { verPalabra = true }
            withAnimation(.easeIn(duration: 0.3).delay(1.0)) { verCarga = true }
            withAnimation(.easeInOut(duration: 1.4).delay(1.2).repeatForever(autoreverses: true)) { brillo = true }
        }
    }
}

/// Cuatro cintas de ola que corren a distinta velocidad, como en la web.
struct Olas: View {
    var body: some View {
        TimelineView(.animation) { linea in
            let t = linea.date.timeIntervalSinceReferenceDate
            Canvas { ctx, size in
                let capas: [(Color, Double, Double, Double, Double)] = [
                    // color, alto de la ola, base (0 arriba, 1 abajo), velocidad, largo de onda
                    (Color(hex: 0x9B93E3, alpha: 0.85), 18, 0.22, 0.35, 1.1),
                    (Color(hex: 0x79CCE0, alpha: 0.80), 16, 0.38, -0.5, 0.9),
                    (Color(hex: 0xE0388F, alpha: 0.75), 14, 0.55, 0.65, 0.8),
                    (Color(.systemBackground), 12, 0.72, -0.25, 1.3)
                ]
                for (color, alto, base, vel, onda) in capas {
                    var p = Path()
                    let y0 = size.height * base
                    p.move(to: CGPoint(x: 0, y: size.height))
                    var x: CGFloat = 0
                    while x <= size.width + 4 {
                        let fase = Double(x) / (Double(size.width) * onda) * 2 * .pi + t * vel * 2
                        let y = y0 + CGFloat(sin(fase) * alto + sin(fase * 0.5 + 1.3) * alto * 0.4)
                        p.addLine(to: CGPoint(x: x, y: y))
                        x += 4
                    }
                    p.addLine(to: CGPoint(x: size.width, y: size.height))
                    p.closeSubpath()
                    ctx.fill(p, with: .color(color))
                }
            }
        }
    }
}

struct BarraCarga: View {
    @State private var mover = false
    var body: some View {
        ZStack(alignment: .leading) {
            Capsule().fill(Color.white.opacity(0.16))
            Capsule()
                .fill(LinearGradient(colors: [Color(hex: 0x79CCE0), Color(hex: 0xC5F04A)], startPoint: .leading, endPoint: .trailing))
                .frame(width: 48)
                .offset(x: mover ? 120 : -48)
        }
        .frame(width: 120, height: 3)
        .clipShape(Capsule())
        .onAppear {
            withAnimation(.easeInOut(duration: 1.1).repeatForever(autoreverses: false)) { mover = true }
        }
    }
}

extension Color {
    init(hex: UInt32, alpha: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: alpha)
    }
}
