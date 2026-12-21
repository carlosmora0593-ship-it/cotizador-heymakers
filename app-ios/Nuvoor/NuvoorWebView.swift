import SwiftUI
import WebKit
import UniformTypeIdentifiers

struct ElementoCompartir: Identifiable {
    let id = UUID()
    let elementos: [Any]
}

/// Lleva el WKWebView que abre app.nuvoor.mx y todo lo que la página le pide a la app.
final class ModeloWeb: NSObject, ObservableObject {
    static let host = "app.nuvoor.mx"
    static let inicio = URL(string: "https://app.nuvoor.mx/acceso.html?app=ios")!

    @Published var primeraCargaLista = false
    @Published var sinConexion = false
    @Published var compartir: ElementoCompartir?

    let webView: WKWebView

    /// Sólo en pruebas (Debug): deja fija la pantalla de arranque para sacarle captura.
    static var arranqueFijo: Bool {
        #if DEBUG
        return ProcessInfo.processInfo.environment["NUVOOR_ARRANQUE_FIJO"] == "1"
        #else
        return false
        #endif
    }

    override init() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()          // la sesión se queda al cerrar la app
        config.allowsInlineMediaPlayback = true       // la cámara se ve dentro de la página
        config.mediaTypesRequiringUserActionForPlayback = []
        config.applicationNameForUserAgent = "NuvoorApp/ios-" + (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0")
        let contenido = WKUserContentController()
        contenido.addUserScript(WKUserScript(source: ModeloWeb.scriptDeLaApp,
                                             injectionTime: .atDocumentStart,
                                             forMainFrameOnly: true))
        contenido.addUserScript(WKUserScript(source: ModeloWeb.estiloDeLaApp,
                                             injectionTime: .atDocumentEnd,
                                             forMainFrameOnly: true))
        config.userContentController = contenido

        webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        contenido.add(PuenteDebil(self), name: "nuvoor")
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.contentInsetAdjustmentBehavior = .automatic
        #if DEBUG
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        #endif

        let refrescar = UIRefreshControl()
        refrescar.addTarget(self, action: #selector(recargarDesdeArriba(_:)), for: .valueChanged)
        webView.scrollView.refreshControl = refrescar

        if ModeloWeb.forzarSinConexion {
            sinConexion = true
        } else {
            webView.load(URLRequest(url: ModeloWeb.urlDeInicio()))
        }
    }

    static func esNuvoor(_ url: URL?) -> Bool {
        guard let url else { return false }
        return url.scheme?.lowercased() == "https" && url.host?.lowercased() == host
    }

    static func urlDeInicio() -> URL {
        #if DEBUG
        // Para las capturas: otra página del mismo dominio (por ejemplo demo.html).
        if let texto = ProcessInfo.processInfo.environment["NUVOOR_START_URL"],
           let url = URL(string: texto), esNuvoor(url) {
            return url
        }
        #endif
        return inicio
    }

    static var forzarSinConexion: Bool {
        #if DEBUG
        return ProcessInfo.processInfo.environment["NUVOOR_SIN_CONEXION"] == "1"
        #else
        return false
        #endif
    }

    func reintentar() {
        sinConexion = false
        if webView.url == nil || ModeloWeb.forzarSinConexion {
            webView.load(URLRequest(url: ModeloWeb.urlDeInicio()))
        } else {
            webView.reload()
        }
    }

    @objc private func recargarDesdeArriba(_ control: UIRefreshControl) {
        webView.reload()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { control.endRefreshing() }
    }

    // MARK: - Lo que la página le pide a la app

    fileprivate func recibir(_ mensaje: WKScriptMessage) {
        guard ModeloWeb.esNuvoor(mensaje.frameInfo.request.url) || ModeloWeb.esNuvoor(webView.url),
              let datos = mensaje.body as? [String: Any],
              let tipo = datos["tipo"] as? String else { return }
        switch tipo {
        case "imprimir":
            imprimir(titulo: datos["titulo"] as? String ?? "Nuvoor")
        case "compartir":
            var cosas: [Any] = []
            if let texto = datos["texto"] as? String, !texto.isEmpty { cosas.append(texto) }
            if let enlace = datos["url"] as? String, let url = URL(string: enlace) { cosas.append(url) }
            if !cosas.isEmpty { compartir = ElementoCompartir(elementos: cosas) }
        case "compartirArchivos":
            // El PDF de la cotización, la nota o la factura (y su XML): se abre el menú de compartir
            // con los archivos para elegir WhatsApp y al cliente. El mensaje ya va copiado desde la página.
            compartirArchivos(datos["archivos"] as? [[String: Any]] ?? [])
        case "archivo":
            guardarArchivo(nombre: datos["nombre"] as? String ?? "archivo",
                           base64: datos["base64"] as? String ?? "")
        default:
            break
        }
    }

    private func imprimir(titulo: String) {
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        info.jobName = titulo
        let control = UIPrintInteractionController.shared
        control.printInfo = info
        control.printFormatter = webView.viewPrintFormatter()
        control.present(animated: true, completionHandler: nil)
    }

    private func guardarArchivo(nombre: String, base64: String) {
        guard let datos = Data(base64Encoded: base64) else { return }
        let limpio = nombre.replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: ":", with: "_")
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(limpio.isEmpty ? "archivo" : limpio)
        do {
            try datos.write(to: url, options: .atomic)
            // Abre «Guardar en Archivos», AirDrop, WhatsApp, etc.
            compartir = ElementoCompartir(elementos: [url])
        } catch {
            avisar("No se pudo preparar el archivo.")
        }
    }

    private func compartirArchivos(_ lista: [[String: Any]]) {
        guard !lista.isEmpty, lista.count <= 4 else { return }
        let carpeta = FileManager.default.temporaryDirectory.appendingPathComponent("compartir", isDirectory: true)
        try? FileManager.default.removeItem(at: carpeta)
        do {
            try FileManager.default.createDirectory(at: carpeta, withIntermediateDirectories: true)
            var urls: [URL] = []
            for a in lista {
                guard let b64 = a["base64"] as? String, let datos = Data(base64Encoded: b64) else { continue }
                var nombre = (a["nombre"] as? String ?? "documento.pdf")
                    .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: ":", with: "_")
                if nombre.isEmpty || nombre.hasPrefix(".") { nombre = "documento.pdf" }
                let url = carpeta.appendingPathComponent(nombre)
                try datos.write(to: url, options: .atomic)
                urls.append(url)
            }
            if !urls.isEmpty { compartir = ElementoCompartir(elementos: urls) }
        } catch {
            avisar("No se pudo preparar el PDF.")
        }
    }

    private func avisar(_ texto: String) {
        let alerta = UIAlertController(title: nil, message: texto, preferredStyle: .alert)
        alerta.addAction(UIAlertAction(title: "Aceptar", style: .default))
        presentar(alerta)
    }

    fileprivate func presentar(_ controlador: UIViewController) {
        guard var arriba = webView.window?.rootViewController else { return }
        while let siguiente = arriba.presentedViewController { arriba = siguiente }
        if let pop = controlador.popoverPresentationController {
            pop.sourceView = webView
            pop.sourceRect = CGRect(x: webView.bounds.midX, y: webView.bounds.midY, width: 1, height: 1)
        }
        arriba.present(controlador, animated: true)
    }

    private func abrirFuera(_ url: URL) {
        UIApplication.shared.open(url, options: [:]) { abierto in
            if !abierto { self.avisar("No hay una aplicación para abrir este enlace.") }
        }
    }

    // MARK: - Lo que se inyecta en la página

    /// Marca la página como «dentro de la app» y conecta imprimir, compartir y descargas.
    /// Se usa data-nuvoor-app (y no data-app) porque Imprenta ya usa data-app en sus renglones.
    static let scriptDeLaApp = """
    (function(){
      if (window.__nuvoorIOS) return; window.__nuvoorIOS = true;
      document.documentElement.setAttribute('data-nuvoor-app', 'ios');
      var enviar = function(m){ try { window.webkit.messageHandlers.nuvoor.postMessage(m); } catch(e) {} };
      window.NuvoorApp = {
        plataforma: 'ios',
        imprimir: function(t){ enviar({tipo:'imprimir', titulo: t || document.title}); },
        compartir: function(texto, url){ enviar({tipo:'compartir', texto: texto || '', url: url || ''}); },
        compartirArchivos: function(lista, texto){ enviar({tipo:'compartirArchivos', archivos: lista || [], texto: texto || ''}); }
      };
      window.print = function(){ enviar({tipo:'imprimir', titulo: document.title}); };
      if (!navigator.share) {
        navigator.share = function(d){ d = d || {}; enviar({tipo:'compartir', texto: d.text || d.title || '', url: d.url || ''}); return Promise.resolve(); };
      }
      document.addEventListener('click', function(ev){
        var el = ev.target; if (el && el.nodeType === 3) el = el.parentElement;
        var a = el && el.closest ? el.closest('a[download]') : null;
        if (!a || !/^(blob|data):/i.test(a.href || '')) return;
        ev.preventDefault(); ev.stopPropagation();
        fetch(a.href).then(function(r){ return r.blob(); }).then(function(b){
          var lector = new FileReader();
          lector.onload = function(){
            var t = String(lector.result || ''), i = t.indexOf(',');
            if (i > 0) enviar({tipo:'archivo', nombre: a.download || 'archivo', base64: t.substring(i + 1)});
          };
          lector.readAsDataURL(b);
        });
      }, true);
    })();
    """

    /// Dentro de la app no se ve lo de instalar la app vieja ni lo de contratar o pagar:
    /// las tiendas de Apple y Google no dejan cobrar suscripciones con otro sistema dentro de la app.
    static let estiloDeLaApp = """
    (function(){
      var css = '.androidApkLink,#pwaInstall,#androidUpdateButton,#licensePanel,#stripeManage,.soloWeb{display:none!important}';
      var s = document.createElement('style'); s.setAttribute('data-nuvoor-app', 'ios'); s.textContent = css;
      (document.head || document.documentElement).appendChild(s);
    })();
    """
}

// MARK: - Navegación

extension ModeloWeb: WKNavigationDelegate, WKUIDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor accion: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = accion.request.url else { decisionHandler(.cancel); return }
        let esPrincipal = accion.targetFrame?.isMainFrame ?? true
        let esquema = url.scheme?.lowercased() ?? ""
        if !esPrincipal || ModeloWeb.esNuvoor(url) || esquema == "about" || esquema == "blob" {
            decisionHandler(.allow)
            return
        }
        // Todo lo que no es app.nuvoor.mx (WhatsApp, correo, teléfono, otras páginas) se abre fuera.
        decisionHandler(.cancel)
        if ["http", "https", "mailto", "tel", "sms", "whatsapp", "maps"].contains(esquema) {
            abrirFuera(url)
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        primeraCargaLista = true
        sinConexion = false
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        revisarError(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        revisarError(error)
    }

    private func revisarError(_ error: Error) {
        let e = error as NSError
        guard e.domain == NSURLErrorDomain else { return }
        let sinRed: Set<Int> = [NSURLErrorNotConnectedToInternet, NSURLErrorTimedOut, NSURLErrorCannotFindHost,
                                NSURLErrorCannotConnectToHost, NSURLErrorNetworkConnectionLost,
                                NSURLErrorDNSLookupFailed, NSURLErrorDataNotAllowed, NSURLErrorInternationalRoamingOff]
        if sinRed.contains(e.code) { sinConexion = true }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    /// window.open y target=_blank: lo de Nuvoor se abre aquí mismo; lo demás, fuera.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for accion: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = accion.request.url {
            if ModeloWeb.esNuvoor(url) { webView.load(URLRequest(url: url)) }
            else if url.scheme?.lowercased().hasPrefix("http") == true { abrirFuera(url) }
        }
        return nil
    }

    /// Cámara: sólo para app.nuvoor.mx y sólo la cámara.
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origen: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type tipo: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let permitido = origen.protocol == "https" && origen.host == ModeloWeb.host && tipo == .camera
        decisionHandler(permitido ? .grant : .deny)
    }

    // alert(), confirm() y prompt() de la página, como ventanas de iPhone.
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage mensaje: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: mensaje, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Aceptar", style: .default) { _ in completionHandler() })
        presentarOCerrar(a) { completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage mensaje: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: mensaje, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "Aceptar", style: .default) { _ in completionHandler(true) })
        presentarOCerrar(a) { completionHandler(false) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt pregunta: String,
                 defaultText texto: String?, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (String?) -> Void) {
        let a = UIAlertController(title: nil, message: pregunta, preferredStyle: .alert)
        a.addTextField { $0.text = texto }
        a.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(nil) })
        a.addAction(UIAlertAction(title: "Aceptar", style: .default) { _ in completionHandler(a.textFields?.first?.text) })
        presentarOCerrar(a) { completionHandler(nil) }
    }

    private func presentarOCerrar(_ alerta: UIAlertController, siNoSePuede: () -> Void) {
        if webView.window == nil { siNoSePuede(); return }
        presentar(alerta)
    }
}

/// Evita que la página y la app se retengan una a la otra.
private final class PuenteDebil: NSObject, WKScriptMessageHandler {
    weak var modelo: ModeloWeb?
    init(_ modelo: ModeloWeb) { self.modelo = modelo }
    func userContentController(_ c: WKUserContentController, didReceive mensaje: WKScriptMessage) {
        modelo?.recibir(mensaje)
    }
}

struct NuvoorWebView: UIViewRepresentable {
    @ObservedObject var modelo: ModeloWeb
    func makeUIView(context: Context) -> WKWebView { modelo.webView }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
