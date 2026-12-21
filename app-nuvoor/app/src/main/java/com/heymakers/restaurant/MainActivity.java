package com.heymakers.restaurant;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebResourceError;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.PermissionRequest;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import org.json.JSONArray;
import org.json.JSONObject;

import mx.nuvoor.app.R;

public final class MainActivity extends Activity {
    static final String APP_START_URL = "https://app.nuvoor.mx/acceso.html?app=android";
    static final String APP_URL = "https://app.nuvoor.mx/restaurante/";
    private static final String APP_HOST = "app.nuvoor.mx";
    private static final int FILE_PICKER_REQUEST = 4201;
    static final int BLUETOOTH_PERMISSION_REQUEST = 4202;
    private static final int SAVE_FILE_REQUEST = 4203;
    private static final int CAMERA_PERMISSION_REQUEST = 4204;

    private static final String APP_PAGE_SETUP = "(function(){"
            // data-nuvoor-app y no data-app: Imprenta usa [data-app] en sus renglones y con la marca
            // en <html> sus campos (cliente, cantidad, medidas) dejaban de guardar dentro de la app.
            + "document.documentElement.setAttribute('data-nuvoor-app','android');"
            + "if(!document.querySelector('style[data-nuvoor-app]')){var st=document.createElement('style');"
            + "st.setAttribute('data-nuvoor-app','android');"
            + "st.textContent='#licensePanel,#stripeManage,.soloWeb{display:none!important}';"
            + "(document.head||document.documentElement).appendChild(st);}"
            + "if(window.NuvoorApp&&!window.__nuvoorPrint){window.__nuvoorPrint=true;"
            + "window.print=function(){window.NuvoorApp.printPage(document.title||'Nuvoor');};"
            + "if(!navigator.share)navigator.share=function(d){d=d||{};"
            + "window.NuvoorApp.share(d.text||d.title||'',d.url||'');return Promise.resolve();};}"
            + "['.androidApkLink','#pwaInstall','#androidUpdateButton'].forEach(function(s){"
            + "document.querySelectorAll(s).forEach(function(e){e.hidden=true;});});"
            + "if(window.__nuvoorBlobDownloadInstalled)return;"
            + "window.__nuvoorBlobDownloadInstalled=true;"
            + "document.addEventListener('click',function(ev){"
            + "var el=ev.target;if(el&&el.nodeType===3)el=el.parentElement;"
            + "var a=el&&el.closest?el.closest('a[download]'):null;"
            + "if(!a||!/^blob:/i.test(a.href||''))return;"
            + "ev.preventDefault();ev.stopPropagation();"
            + "fetch(a.href).then(function(r){return r.blob();}).then(function(blob){"
            + "var reader=new FileReader();reader.onload=function(){"
            + "var data=String(reader.result||'');var comma=data.indexOf(',');"
            + "if(comma<0){window.NuvoorDownload.showError();return;}"
            + "window.NuvoorDownload.saveFile(a.download||'respaldo.json',"
            + "blob.type||'application/octet-stream',data.substring(comma+1));};"
            + "reader.onerror=function(){window.NuvoorDownload.showError();};"
            + "reader.readAsDataURL(blob);}).catch(function(){window.NuvoorDownload.showError();});"
            + "},true);})();";

    private WebView webView;
    private ValueCallback<Uri[]> filePickerCallback;
    private BluetoothPrinterBridge printerBridge;
    private RedLocalBridge redLocal;
    private final ExecutorService fileQueue = Executors.newSingleThreadExecutor();
    private byte[] pendingFileBytes;
    private String pendingFileName;
    private String pendingFileMime;
    private final ArrayList<PermissionRequest> pendingCameraRequests = new ArrayList<>();
    private boolean cameraPermissionRequestInFlight;
    private OlaArranqueView arranque;
    private View sinConexion;
    private boolean paginaLista;
    private boolean tiempoMinimo;
    private boolean arranqueFijo;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window window = getWindow();
        window.setStatusBarColor(0xFF0C1220);
        window.setNavigationBarColor(0xFF0C1220);

        FrameLayout root = new FrameLayout(this);
        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        sinConexion = crearVistaSinConexion();
        sinConexion.setVisibility(View.GONE);
        root.addView(sinConexion, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        arranque = new OlaArranqueView(this);
        root.addView(arranque, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
        // Android 15 en adelante dibuja la app debajo de la barra de arriba y la de abajo.
        // La página y la pantalla sin conexión se recorren para no quedar tapadas; el arranque sí ocupa todo.
        root.setBackgroundColor(0xFF0C1220);
        window.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int izq = insets.getSystemWindowInsetLeft(), arriba = insets.getSystemWindowInsetTop();
            int der = insets.getSystemWindowInsetRight(), abajo = insets.getSystemWindowInsetBottom();
            for (View hijo : new View[]{webView, sinConexion}) {
                if (hijo == null) continue;
                FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) hijo.getLayoutParams();
                lp.setMargins(izq, arriba, der, abajo);
                hijo.setLayoutParams(lp);
            }
            return insets;
        });
        arranqueFijo = esPrueba() && getIntent().getBooleanExtra("arranque_fijo", false);
        root.postDelayed(() -> { tiempoMinimo = true; quitarArranqueSiToca(); }, 1800);
        root.postDelayed(() -> { tiempoMinimo = true; paginaLista = true; quitarArranqueSiToca(); }, 9000);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + " NuvoorApp/android-" + versionDeLaApp());
        CookieManager.getInstance().setAcceptCookie(true);

        printerBridge = new BluetoothPrinterBridge(this, webView);
        webView.addJavascriptInterface(printerBridge, "MakersPrinter");
        webView.addJavascriptInterface(new NuvoorDownloadBridge(), "NuvoorDownload");
        webView.addJavascriptInterface(new NuvoorAppBridge(), "NuvoorApp");
        redLocal = new RedLocalBridge(this, webView);
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> handleWebPermissionRequest(request));
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                runOnUiThread(() -> pendingCameraRequests.remove(request));
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (filePickerCallback != null) filePickerCallback.onReceiveValue(null);
                filePickerCallback = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(intent, "Selecciona un archivo"),
                            FILE_PICKER_REQUEST);
                } catch (Exception e) {
                    filePickerCallback = null;
                    callback.onReceiveValue(null);
                    return false;
                }
                return true;
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                view.setKeepScreenOn(false);
                if (KitchenPrintService.isRunning()) stopService(new Intent(MainActivity.this, KitchenPrintService.class));
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (isNuvoorPage(Uri.parse(url))) {
                    view.evaluateJavascript(APP_PAGE_SETUP, null);
                    paginaLista = true;
                    quitarArranqueSiToca();
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request == null || !request.isForMainFrame() || error == null) return;
                int code = error.getErrorCode();
                if (code == ERROR_HOST_LOOKUP || code == ERROR_CONNECT || code == ERROR_TIMEOUT
                        || code == ERROR_IO) {
                    mostrarSinConexion();
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return routeNavigation(request.getUrl());
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return routeNavigation(Uri.parse(url));
            }
        });
        if (esPrueba() && getIntent().getBooleanExtra("sin_conexion", false)) {
            mostrarSinConexion();
        } else {
            webView.loadUrl(urlDeInicio());
        }
    }

    /** Sólo en el APK de prueba (debug): permite abrir otra página de app.nuvoor.mx para las capturas. */
    private boolean esPrueba() {
        return (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }

    private String urlDeInicio() {
        String otra = esPrueba() ? getIntent().getStringExtra("start_url") : null;
        if (otra != null && isNuvoorPage(Uri.parse(otra))) return otra;
        return APP_START_URL;
    }

    private String versionDeLaApp() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "0";
        }
    }

    private void quitarArranqueSiToca() {
        if (arranque == null || arranqueFijo || !tiempoMinimo) return;
        if (!paginaLista && (sinConexion == null || sinConexion.getVisibility() != View.VISIBLE)) return;
        final View vista = arranque;
        arranque = null;
        vista.animate().alpha(0f).setDuration(450).withEndAction(() -> {
            if (vista.getParent() instanceof FrameLayout) ((FrameLayout) vista.getParent()).removeView(vista);
        }).start();
    }

    private void mostrarSinConexion() {
        runOnUiThread(() -> {
            if (sinConexion != null) sinConexion.setVisibility(View.VISIBLE);
            quitarArranqueSiToca();
        });
    }

    /** Pantalla para cuando no se puede abrir app.nuvoor.mx. */
    private View crearVistaSinConexion() {
        float d = getResources().getDisplayMetrics().density;
        LinearLayout caja = new LinearLayout(this);
        caja.setOrientation(LinearLayout.VERTICAL);
        caja.setGravity(Gravity.CENTER);
        caja.setBackgroundColor(Color.WHITE);
        caja.setPadding((int) (24 * d), (int) (24 * d), (int) (24 * d), (int) (24 * d));
        caja.setClickable(true);

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.marca_n);
        caja.addView(logo, new LinearLayout.LayoutParams((int) (72 * d), (int) (72 * d)));

        TextView titulo = new TextView(this);
        titulo.setText("Sin conexión");
        titulo.setTextSize(24);
        titulo.setTextColor(0xFF0C1220);
        titulo.setTypeface(titulo.getTypeface(), android.graphics.Typeface.BOLD);
        titulo.setGravity(Gravity.CENTER);
        titulo.setPadding(0, (int) (18 * d), 0, (int) (8 * d));
        caja.addView(titulo);

        TextView texto = new TextView(this);
        texto.setText("No pudimos abrir Nuvoor. Revisa que tengas internet y vuelve a intentar.");
        texto.setTextSize(16);
        texto.setTextColor(0xFF5B6475);
        texto.setGravity(Gravity.CENTER);
        texto.setMaxWidth((int) (320 * d));
        caja.addView(texto);

        Button reintentar = new Button(this);
        reintentar.setText("Reintentar");
        reintentar.setAllCaps(false);
        reintentar.setTextColor(Color.WHITE);
        reintentar.setTextSize(16);
        android.graphics.drawable.GradientDrawable forma = new android.graphics.drawable.GradientDrawable();
        forma.setColor(0xFF4458A4);
        forma.setCornerRadius(999 * d);
        reintentar.setBackground(forma);
        reintentar.setPadding((int) (28 * d), 0, (int) (28 * d), 0);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, (int) (48 * d));
        lp.topMargin = (int) (20 * d);
        reintentar.setOnClickListener(v -> {
            sinConexion.setVisibility(View.GONE);
            if (webView != null) webView.loadUrl(urlDeInicio());
        });
        caja.addView(reintentar, lp);
        return caja;
    }

    /** Lo que la web de Nuvoor le pide a la app: imprimir y compartir. */
    private final class NuvoorAppBridge {
        @JavascriptInterface
        public String plataforma() {
            return "android";
        }

        @JavascriptInterface
        public void printPage(String title) {
            runOnUiThread(() -> imprimirPagina(title));
        }

        @JavascriptInterface
        public void share(String text, String url) {
            runOnUiThread(() -> compartir(text, url));
        }

        /** El PDF de la cotización, la nota o la factura (y su XML) para mandarlo por WhatsApp.
         *  json: {"archivos":[{"nombre","mime","base64"}],"texto":"…","tel":"52…"} */
        @JavascriptInterface
        public void shareFiles(String json) {
            compartirArchivos(json);
        }
    }

    private void compartirArchivos(String json) {
        fileQueue.execute(() -> {
            try {
                JSONObject datos = new JSONObject(json);
                JSONArray lista = datos.getJSONArray("archivos");
                if (lista.length() == 0 || lista.length() > 4) throw new IOException("archivos");
                File dir = new File(getCacheDir(), ArchivoCompartido.CARPETA);
                File[] viejos = dir.listFiles();
                if (viejos != null) for (File f : viejos) f.delete();
                if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("carpeta");
                ArrayList<Uri> uris = new ArrayList<>();
                String mime = null;
                for (int i = 0; i < lista.length(); i++) {
                    JSONObject a = lista.getJSONObject(i);
                    String nombre = safeFileName(a.optString("nombre", "documento.pdf"));
                    String tipo = a.optString("mime", "application/pdf");
                    if (!tipo.equals("application/pdf") && !tipo.equals("application/xml") && !tipo.equals("text/xml"))
                        tipo = "application/octet-stream";
                    byte[] bytes = Base64.decode(a.getString("base64"), Base64.DEFAULT);
                    try (FileOutputStream out = new FileOutputStream(new File(dir, nombre))) { out.write(bytes); }
                    uris.add(ArchivoCompartido.uri(MainActivity.this, nombre));
                    mime = mime == null ? tipo : (mime.equals(tipo) ? mime : "*/*");
                }
                String texto = datos.optString("texto", "");
                String tel = datos.optString("tel", "").replaceAll("\\D", "");
                String tipoFinal = mime;
                runOnUiThread(() -> lanzarCompartir(uris, tipoFinal, texto, tel));
            } catch (Exception e) {
                showToast("No se pudo preparar el PDF.");
            }
        });
    }

    private void lanzarCompartir(ArrayList<Uri> uris, String mime, String texto, String tel) {
        if (webView == null || !isNuvoorPage(Uri.parse(String.valueOf(webView.getUrl())))) return;
        Intent intent;
        if (uris.size() == 1) {
            intent = new Intent(Intent.ACTION_SEND);
            intent.putExtra(Intent.EXTRA_STREAM, uris.get(0));
        } else {
            intent = new Intent(Intent.ACTION_SEND_MULTIPLE);
            intent.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
        }
        intent.setType(mime);
        if (texto != null && !texto.trim().isEmpty()) intent.putExtra(Intent.EXTRA_TEXT, texto);
        ClipData clip = ClipData.newRawUri("", uris.get(0));
        for (int i = 1; i < uris.size(); i++) clip.addItem(new ClipData.Item(uris.get(i)));
        intent.setClipData(clip);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        // Con el teléfono del cliente y un solo WhatsApp en el aparato, se abre directo su chat.
        String whatsapp = whatsappInstalado();
        if (!tel.isEmpty() && whatsapp != null) {
            Intent directo = new Intent(intent);
            directo.setPackage(whatsapp);
            directo.putExtra("jid", tel + "@s.whatsapp.net");
            try {
                startActivity(directo);
                return;
            } catch (Exception ignored) { }
        }
        try {
            startActivity(Intent.createChooser(intent, "Mandar el PDF"));
        } catch (Exception e) {
            showToast("No hay una aplicación para compartir.");
        }
    }

    /** WhatsApp o WhatsApp Business. Si están los dos, se deja elegir en el menú de compartir. */
    private String whatsappInstalado() {
        boolean normal = instalada("com.whatsapp"), negocio = instalada("com.whatsapp.w4b");
        if (normal && negocio) return null;
        return normal ? "com.whatsapp" : negocio ? "com.whatsapp.w4b" : null;
    }

    private boolean instalada(String paquete) {
        try {
            getPackageManager().getPackageInfo(paquete, 0);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private void imprimirPagina(String title) {
        if (webView == null || !isNuvoorPage(Uri.parse(String.valueOf(webView.getUrl())))) return;
        String nombre = (title == null || title.trim().isEmpty()) ? "Nuvoor" : title.trim();
        try {
            PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
            PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(nombre);
            manager.print(nombre, adapter, new PrintAttributes.Builder().build());
        } catch (Exception e) {
            showToast("No se pudo abrir la impresión.");
        }
    }

    private void compartir(String text, String url) {
        if (webView == null || !isNuvoorPage(Uri.parse(String.valueOf(webView.getUrl())))) return;
        String cuerpo = ((text == null ? "" : text.trim()) + " " + (url == null ? "" : url.trim())).trim();
        if (cuerpo.isEmpty()) return;
        Intent intent = new Intent(Intent.ACTION_SEND);
        intent.setType("text/plain");
        intent.putExtra(Intent.EXTRA_TEXT, cuerpo);
        try {
            startActivity(Intent.createChooser(intent, "Compartir"));
        } catch (Exception e) {
            showToast("No hay una aplicación para compartir.");
        }
    }

    private boolean isAllowedCameraRequest(PermissionRequest request) {
        if (request == null || !isNuvoorPage(request.getOrigin())) return false;
        String[] resources = request.getResources();
        return resources != null && resources.length == 1
                && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0]);
    }

    private void handleWebPermissionRequest(PermissionRequest request) {
        if (!isAllowedCameraRequest(request)) {
            if (request != null) request.deny();
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M
                || checkSelfPermission(android.Manifest.permission.CAMERA)
                == android.content.pm.PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            return;
        }
        if (!pendingCameraRequests.contains(request)) pendingCameraRequests.add(request);
        if (cameraPermissionRequestInFlight) return;
        cameraPermissionRequestInFlight = true;
        requestPermissions(new String[]{android.Manifest.permission.CAMERA}, CAMERA_PERMISSION_REQUEST);
    }

    private void finishCameraPermissionRequest(boolean granted) {
        cameraPermissionRequestInFlight = false;
        ArrayList<PermissionRequest> requests = new ArrayList<>(pendingCameraRequests);
        pendingCameraRequests.clear();
        for (PermissionRequest request : requests) {
            try {
                if (granted && isAllowedCameraRequest(request))
                    request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                else request.deny();
            } catch (Exception ignored) { }
        }
    }

    private boolean isNuvoorPage(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme())
                && APP_HOST.equalsIgnoreCase(uri.getHost());
    }

    private boolean routeNavigation(Uri uri) {
        if (isNuvoorPage(uri)) return false;
        String scheme = uri.getScheme();
        if (scheme == null || "javascript".equalsIgnoreCase(scheme)
                || "data".equalsIgnoreCase(scheme) || "blob".equalsIgnoreCase(scheme)
                || "file".equalsIgnoreCase(scheme) || "about".equalsIgnoreCase(scheme)) {
            return true;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(intent);
        } catch (Exception e) {
            showToast("No hay una aplicación para abrir este enlace.");
        }
        return true;
    }

    private final class NuvoorDownloadBridge {
        @JavascriptInterface
        public void saveFile(String name, String mimeType, String base64Data) {
            try {
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                String safeName = safeFileName(name);
                String safeMime = mimeType == null || mimeType.trim().isEmpty()
                        ? "application/octet-stream" : mimeType;
                runOnUiThread(() -> saveFileToDevice(safeName, safeMime, bytes));
            } catch (Exception e) {
                showToast("No se pudo preparar el respaldo.");
            }
        }

        @JavascriptInterface
        public void showError() {
            showToast("No se pudo preparar el archivo para descargar.");
        }
    }

    private void saveFileToDevice(String name, String mimeType, byte[] bytes) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            fileQueue.execute(() -> saveToDownloads(name, mimeType, bytes));
            return;
        }

        pendingFileName = name;
        pendingFileMime = mimeType;
        pendingFileBytes = bytes;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mimeType);
        intent.putExtra(Intent.EXTRA_TITLE, name);
        try {
            startActivityForResult(intent, SAVE_FILE_REQUEST);
        } catch (Exception e) {
            clearPendingFile();
            showToast("No se pudo abrir Descargas.");
        }
    }

    private void saveToDownloads(String name, String mimeType, byte[] bytes) {
        Uri fileUri = null;
        try {
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            values.put(MediaStore.MediaColumns.IS_PENDING, 1);
            fileUri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (fileUri == null) throw new IOException("No se pudo crear el archivo.");

            OutputStream output = getContentResolver().openOutputStream(fileUri, "w");
            if (output == null) throw new IOException("No se pudo abrir el archivo.");
            try (OutputStream stream = output) {
                stream.write(bytes);
            }

            ContentValues ready = new ContentValues();
            ready.put(MediaStore.MediaColumns.IS_PENDING, 0);
            getContentResolver().update(fileUri, ready, null, null);
            showToast("Respaldo guardado en Descargas.");
        } catch (Exception e) {
            if (fileUri != null) getContentResolver().delete(fileUri, null, null);
            showToast("No se pudo guardar el respaldo en Descargas.");
        }
    }

    private void writeToSelectedUri(Uri uri, String name, byte[] bytes) {
        fileQueue.execute(() -> {
            try {
                OutputStream output = getContentResolver().openOutputStream(uri, "w");
                if (output == null) throw new IOException("No se pudo abrir el archivo.");
                try (OutputStream stream = output) {
                    stream.write(bytes);
                }
                showToast("Respaldo guardado.");
            } catch (Exception e) {
                showToast("No se pudo guardar el respaldo.");
            }
        });
    }

    private String safeFileName(String name) {
        String value = name == null ? "respaldo.json" : name.trim();
        value = value.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
        return value.isEmpty() || ".".equals(value) ? "respaldo.json" : value;
    }

    private void showToast(String message) {
        runOnUiThread(() -> Toast.makeText(MainActivity.this, message, Toast.LENGTH_LONG).show());
    }

    private void clearPendingFile() {
        pendingFileBytes = null;
        pendingFileName = null;
        pendingFileMime = null;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == RedLocalBridge.PERMISSIONS && redLocal != null) {
            redLocal.permissionResult();
            return;
        }
        if (requestCode == CAMERA_PERMISSION_REQUEST) {
            boolean granted = results.length > 0
                    && results[0] == android.content.pm.PackageManager.PERMISSION_GRANTED;
            finishCameraPermissionRequest(granted);
            return;
        }
        if (requestCode == BLUETOOTH_PERMISSION_REQUEST && printerBridge != null) {
            boolean granted = results.length > 0 && results[0] == android.content.pm.PackageManager.PERMISSION_GRANTED;
            printerBridge.permissionResult(granted);
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == RedLocalBridge.CAMERA && redLocal != null) {
            redLocal.scanned(resultCode,data);
            return;
        }
        if (requestCode == FILE_PICKER_REQUEST && filePickerCallback != null) {
            Uri[] selected = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                selected = new Uri[]{data.getData()};
            }
            filePickerCallback.onReceiveValue(selected);
            filePickerCallback = null;
            return;
        }
        if (requestCode == SAVE_FILE_REQUEST) {
            byte[] bytes = pendingFileBytes;
            String name = pendingFileName;
            clearPendingFile();
            if (resultCode == RESULT_OK && data != null && data.getData() != null && bytes != null) {
                writeToSelectedUri(data.getData(), name, bytes);
            } else {
                showToast("No se guardó el respaldo.");
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.evaluateJavascript("window.dispatchEvent(new Event('nuvoor:restaurant-resume'));", null);
        }
    }

    @Override
    protected void onStop() {
        CookieManager.getInstance().flush();
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        finishCameraPermissionRequest(false);
        if (printerBridge != null) printerBridge.close();
        if (redLocal != null) redLocal.close();
        fileQueue.shutdownNow();
        if (webView != null) {
            webView.removeJavascriptInterface("MakersPrinter");
            webView.removeJavascriptInterface("NuvoorDownload");
            webView.removeJavascriptInterface("NuvoorApp");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
