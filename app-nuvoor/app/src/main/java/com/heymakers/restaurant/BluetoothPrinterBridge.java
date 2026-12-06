package com.heymakers.restaurant;

import android.Manifest;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class BluetoothPrinterBridge {
    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private final Activity activity;
    private final WebView appWebView;
    private final ExecutorService printQueue = Executors.newSingleThreadExecutor();
    private final ExecutorService updateQueue = Executors.newSingleThreadExecutor();
    private final ArrayList<WebView> systemPrintViews = new ArrayList<>();
    private volatile long pendingUpdateVersion;

    BluetoothPrinterBridge(Activity activity, WebView appWebView) {
        this.activity = activity;
        this.appWebView = appWebView;
    }

    @JavascriptInterface
    public void setKitchenScreenOn(boolean active) {
        activity.runOnUiThread(() -> {
            String url = appWebView.getUrl();
            appWebView.setKeepScreenOn(active && !KitchenPrintService.isRunning()
                    && url != null && url.startsWith(MainActivity.APP_URL));
        });
    }

    @JavascriptInterface
    public boolean kitchenBackgroundActive() {
        return KitchenPrintService.isRunning();
    }

    @JavascriptInterface
    public String kitchenBackgroundPrerequisite() {
        if (Build.VERSION.SDK_INT >= 31 && activity.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
                != PackageManager.PERMISSION_GRANTED) return "bluetooth";
        if (Build.VERSION.SDK_INT >= 33 && activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) return "notificaciones";
        PowerManager power = activity.getSystemService(PowerManager.class);
        return power != null && power.isIgnoringBatteryOptimizations(activity.getPackageName()) ? "ok" : "bateria";
    }

    @JavascriptInterface
    public void openKitchenBackgroundSettings(String step) {
        activity.runOnUiThread(() -> {
            if ("bateria".equals(step)) {
                try {
                    activity.startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
                } catch (ActivityNotFoundException unavailable) {
                    activity.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:" + activity.getPackageName())));
                }
            } else if ("notificaciones".equals(step) && Build.VERSION.SDK_INT >= 33) {
                activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 4204);
            } else if ("bluetooth".equals(step) && Build.VERSION.SDK_INT >= 31) {
                activity.requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT}, 4204);
            }
        });
    }

    @JavascriptInterface
    public void startKitchenBackground(String config) {
        activity.runOnUiThread(() -> {
            String url = appWebView.getUrl();
            if (url == null || !url.startsWith(MainActivity.APP_URL) || !"ok".equals(kitchenBackgroundPrerequisite())
                    || config == null || config.length() > 20000) return;
            Intent intent = new Intent(activity, KitchenPrintService.class).putExtra("config", config);
            try {
                if (Build.VERSION.SDK_INT >= 26) activity.startForegroundService(intent);
                else activity.startService(intent);
            } catch (IllegalStateException ignored) {
                // Android requiere iniciar desde Ajustes de Nuvoor con la aplicación al frente.
            }
        });
    }

    @JavascriptInterface
    public void stopKitchenBackground() {
        activity.stopService(new Intent(activity, KitchenPrintService.class));
    }

    @JavascriptInterface
    public String listPairedDevices() {
        JSONObject result = new JSONObject();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                    && activity.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
                    != PackageManager.PERMISSION_GRANTED) {
                result.put("error", "permission_required");
                return result.toString();
            }
            BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
            if (adapter == null) {
                result.put("error", "bluetooth_unavailable");
                result.put("devices", new JSONArray());
                return result.toString();
            }
            if (!adapter.isEnabled()) {
                result.put("error", "bluetooth_off");
                result.put("devices", new JSONArray());
                return result.toString();
            }
            Set<BluetoothDevice> bonded = adapter.getBondedDevices();
            ArrayList<BluetoothDevice> devices = new ArrayList<>(bonded);
            Collections.sort(devices, Comparator.comparing(d -> safeDeviceName(d).toLowerCase()));
            JSONArray values = new JSONArray();
            for (BluetoothDevice device : devices) {
                JSONObject item = new JSONObject();
                item.put("name", safeDeviceName(device));
                item.put("address", device.getAddress());
                values.put(item);
            }
            result.put("devices", values);
        } catch (SecurityException e) {
            putError(result, "permission_required");
        } catch (Exception e) {
            putError(result, "device_list_failed");
        }
        return result.toString();
    }

    @JavascriptInterface
    public void requestBluetoothPermission() {
        activity.runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
                permissionResult(true);
                return;
            }
            if (activity.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
                    == PackageManager.PERMISSION_GRANTED) {
                permissionResult(true);
            } else {
                activity.requestPermissions(
                        new String[]{Manifest.permission.BLUETOOTH_CONNECT},
                        MainActivity.BLUETOOTH_PERMISSION_REQUEST);
            }
        });
    }

    @JavascriptInterface
    public void printText(String jobId, String address, int paperWidthMm, String text) {
        printQueue.execute(() -> {
            String error = null;
            try {
                sendBluetooth(address, paperWidthMm, text);
            } catch (Exception e) {
                error = friendlyError(e);
            }
            report(jobId, error == null, error == null ? "sent" : error);
        });
    }

    @JavascriptInterface
    public void printTicket(String jobId, String address, int paperWidthMm, String text, String optionsJson) {
        printQueue.execute(() -> {
            String error = null;
            try {
                JSONObject options = new JSONObject(optionsJson == null ? "{}" : optionsJson);
                boolean cut = options.optBoolean("corte", false);
                int defaultAdvance = cut ? 3 : 8;
                int advance = Math.max(0, Math.min(30, options.optInt("avance", defaultAdvance)));
                sendBluetooth(address, paperWidthMm, text, cut, advance);
            } catch (Exception e) {
                error = friendlyError(e);
            }
            report(jobId, error == null, error == null ? "sent" : error);
        });
    }

    @JavascriptInterface
    public void printKitchenTicket(String jobId, String address, int paperWidthMm,
                                   String linesJson, String optionsJson) {
        printQueue.execute(() -> {
            try {
                if (linesJson == null || linesJson.length() > 128_000)
                    throw new IllegalArgumentException("La comanda es demasiado larga para imprimir.");
                JSONArray rows = new JSONArray(linesJson);
                if (rows.length() == 0) throw new IllegalArgumentException("La comanda está vacía.");
                ArrayList<EscPosKitchenTicket.Line> lines = new ArrayList<>();
                for (int i = 0; i < rows.length(); i++) {
                    JSONObject row = rows.getJSONObject(i);
                    // 0.1.11: un renglón `legacy` es sólo para apps anteriores; esta acomoda nombre e importe sola.
                    if (row.optBoolean("legacy", false)) continue;
                    EscPosKitchenTicket.Style style = EscPosKitchenTicket.Style.valueOf(row.getString("style"));
                    // 0.1.11: centrado, negritas, letra alta, sangría e importe a la derecha cuando la web los manda.
                    Boolean bold = row.has("bold") && !row.isNull("bold") ? row.optBoolean("bold") : null;
                    lines.add(new EscPosKitchenTicket.Line(style, row.optString("text"), bold,
                            "center".equals(row.optString("align", "")), row.optBoolean("tall", false),
                            row.optInt("indent", 0),
                            row.has("left") && !row.isNull("left") ? row.optString("left") : null,
                            row.has("right") && !row.isNull("right") ? row.optString("right") : null));
                }
                JSONObject options = new JSONObject(optionsJson == null ? "{}" : optionsJson);
                boolean cut = options.optBoolean("corte", false);
                int advance = Math.max(0, Math.min(30, options.optInt("avance", cut ? 3 : 8)));
                byte[] ticket = EscPosKitchenTicket.encode(lines, paperWidthMm, advance);
                if (ticket.length > 32_000) throw new IllegalArgumentException("La comanda es demasiado larga para imprimir.");
                printKitchenBluetooth(activity, address, ticket, cut);
                report(jobId, true, "sent");
            } catch (Exception e) {
                report(jobId, false, friendlyError(e));
            }
        });
    }

    @JavascriptInterface
    public void printImage(String jobId, String address, int paperWidthMm,
                           String pngBase64, String optionsJson) {
        printQueue.execute(() -> {
            String error = null;
            Bitmap bitmap = null;
            try {
                JSONObject options = new JSONObject(optionsJson == null ? "{}" : optionsJson);
                boolean cut = options.optBoolean("corte", false);
                int defaultAdvance = cut ? 3 : 8;
                int advance = Math.max(0, Math.min(30, options.optInt("avance", defaultAdvance)));
                int threshold = Math.max(16, Math.min(240, options.optInt("umbral", 190)));
                if (pngBase64 == null || pngBase64.length() > 8 * 1024 * 1024)
                    throw new IllegalArgumentException("La imagen del ticket está vacía o es demasiado grande.");
                byte[] png = Base64.decode(pngBase64, Base64.DEFAULT);
                BitmapFactory.Options bounds = new BitmapFactory.Options();
                bounds.inJustDecodeBounds = true;
                BitmapFactory.decodeByteArray(png, 0, png.length, bounds);
                int expectedWidth = paperWidthMm <= 58 ? 384 : 576;
                if (bounds.outWidth != expectedWidth || bounds.outHeight < 1 || bounds.outHeight > 16000)
                    throw new IllegalArgumentException("El ancho o alto de la imagen no coincide con el rollo.");
                bitmap = BitmapFactory.decodeByteArray(png, 0, png.length);
                if (bitmap == null) throw new IllegalArgumentException("No se pudo leer la imagen del ticket.");
                sendBluetoothImage(address, bitmap, threshold, cut, advance);
            } catch (Exception e) {
                error = friendlyError(e);
            } finally {
                if (bitmap != null && !bitmap.isRecycled()) bitmap.recycle();
            }
            report(jobId, error == null, error == null ? "sent" : error);
        });
    }

    @JavascriptInterface
    public void printHtmlSystem(String jobId, String title, int paperWidthMm, String bodyHtml, String ticketCss) {
        activity.runOnUiThread(() -> openSystemPrint(jobId, title, paperWidthMm, bodyHtml, ticketCss));
    }

    @JavascriptInterface
    public void checkForAppUpdate() {
        updateQueue.execute(() -> {
            JSONObject result = new JSONObject();
            HttpURLConnection connection = null;
            try {
                URL url = new URL(MainActivity.APP_URL + "version.json?t=" + System.currentTimeMillis());
                connection = (HttpURLConnection) url.openConnection();
                connection.setRequestMethod("GET");
                connection.setConnectTimeout(12000);
                connection.setReadTimeout(12000);
                connection.setUseCaches(false);
                connection.setRequestProperty("Cache-Control", "no-cache");
                connection.setRequestProperty("Pragma", "no-cache");
                int responseCode = connection.getResponseCode();
                if (responseCode != HttpURLConnection.HTTP_OK)
                    throw new IOException("No se encontró la versión publicada. Publica primero la actualización.");

                StringBuilder body = new StringBuilder();
                try (BufferedReader reader = new BufferedReader(
                        new InputStreamReader(connection.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = reader.readLine()) != null) body.append(line);
                }
                JSONObject published = new JSONObject(body.toString());
                if (!"com.heymakers.restaurant".equals(published.optString("packageName")))
                    throw new IOException("La versión publicada no corresponde a Nuvor Restaurant.");

                long latestVersion = published.getLong("versionCode");
                long installedVersion = installedVersionCode();
                if (latestVersion > installedVersion) {
                    pendingUpdateVersion = latestVersion;
                    result.put("status", "available");
                    result.put("versionCode", latestVersion);
                    result.put("versionName", published.optString("versionName", "nueva"));
                } else {
                    pendingUpdateVersion = 0L;
                    result.put("status", "current");
                }
            } catch (Exception e) {
                pendingUpdateVersion = 0L;
                try {
                    result.put("status", "error");
                    result.put("message", e.getMessage() == null
                            ? "No se pudo consultar la versión. Revisa tu conexión."
                            : e.getMessage());
                } catch (Exception ignored) { }
            } finally {
                if (connection != null) connection.disconnect();
            }
            reportUpdateResult(result);
        });
    }

    @JavascriptInterface
    public void openAppUpdate() {
        activity.runOnUiThread(() -> {
            JSONObject result = new JSONObject();
            try {
                if (pendingUpdateVersion <= installedVersionCode()) {
                    pendingUpdateVersion = 0L;
                    result.put("status", "error");
                    result.put("message", "Vuelve a buscar; no hay una actualización pendiente.");
                } else {
                    Intent intent = new Intent(Intent.ACTION_VIEW,
                            Uri.parse(MainActivity.APP_URL + "Makers-Restaurant.apk"));
                    intent.addCategory(Intent.CATEGORY_BROWSABLE);
                    activity.startActivity(intent);
                    pendingUpdateVersion = 0L;
                    result.put("status", "download_started");
                }
            } catch (Exception e) {
                try {
                    result.put("status", "error");
                    result.put("message", "No se pudo abrir la descarga del APK.");
                } catch (Exception ignored) { }
            }
            reportUpdateResult(result);
        });
    }

    private long installedVersionCode() throws Exception {
        PackageInfo info = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? info.getLongVersionCode() : info.versionCode;
    }

    private void reportUpdateResult(JSONObject result) {
        String js = "window.onMakersAppUpdateResult&&window.onMakersAppUpdateResult("
                + JSONObject.quote(result.toString()) + ");";
        appWebView.post(() -> appWebView.evaluateJavascript(js, null));
    }

    void close() {
        printQueue.shutdownNow();
        updateQueue.shutdownNow();
    }

    private void openSystemPrint(String jobId, String title, int paperWidthMm,
                                 String bodyHtml, String ticketCss) {
        try {
            WebView printView = new WebView(activity);
            printView.getSettings().setJavaScriptEnabled(false);
            printView.setBackgroundColor(android.graphics.Color.WHITE);
            systemPrintViews.add(printView);
            String html = "<!doctype html><html lang=\"es\"><head><meta charset=\"utf-8\"><style>"
                    + ticketCss + "</style></head><body>" + bodyHtml + "</body></html>";
            printView.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView view, String url) {
                    try {
                        PrintManager manager = (PrintManager) activity.getSystemService(Activity.PRINT_SERVICE);
                        String safeTitle = title == null || title.trim().isEmpty() ? "Nuvor Restaurant" : title;
                        PrintAttributes.MediaSize roll = paperWidthMm <= 58
                                ? new PrintAttributes.MediaSize("MAKERS_58", "Rollo 58 mm", 2283, 40000)
                                : new PrintAttributes.MediaSize("MAKERS_80", "Rollo 80 mm", 3150, 40000);
                        PrintAttributes attributes = new PrintAttributes.Builder()
                                .setMediaSize(roll)
                                .setColorMode(PrintAttributes.COLOR_MODE_MONOCHROME)
                                .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                                .build();
                        manager.print(safeTitle, printView.createPrintDocumentAdapter(safeTitle), attributes);
                        report(jobId, true, "system-dialog");
                    } catch (Exception e) {
                        report(jobId, false, "No se pudo abrir la impresión del sistema.");
                    }
                }
            });
            printView.loadDataWithBaseURL(MainActivity.APP_URL, html, "text/html", "UTF-8", null);
        } catch (Exception e) {
            report(jobId, false, "No se pudo preparar el documento para imprimir.");
        }
    }

    private void sendBluetooth(String address, int paperWidthMm, String text) throws Exception {
        // Conserva la salida exacta de printText: tres avances y sin comando de corte.
        sendBluetooth(address, paperWidthMm, text, false, 3);
    }

    private BluetoothSocket connectBluetoothPrinter(String address) throws IOException {
        return connectBluetoothPrinter(activity,address);
    }

    static synchronized void printKitchenBluetooth(Context context, String address, byte[] ticket, boolean cut)
            throws IOException, InterruptedException {
        try (BluetoothSocket socket = connectBluetoothPrinter(context,address)) {
            EscPosKitchenTicket.send(socket.getOutputStream(), ticket, cut);
        }
    }

    private static BluetoothSocket connectBluetoothPrinter(Context context, String address) throws IOException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                && context.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
                != PackageManager.PERMISSION_GRANTED) {
            throw new IOException("Falta permiso Bluetooth. Abre Ajustes de impresión y vuelve a buscar.");
        }
        BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
        if (adapter == null || !adapter.isEnabled()) throw new IOException("Activa Bluetooth en Android.");
        BluetoothDevice device = adapter.getRemoteDevice(address);
        boolean paired = false;
        for (BluetoothDevice item : adapter.getBondedDevices()) {
            if (address.equalsIgnoreCase(item.getAddress())) { paired = true; break; }
        }
        if (!paired) throw new IOException("La impresora ya no aparece emparejada. Vuelve a vincularla en Android.");

        BluetoothSocket socket = null;
        try {
            socket = device.createRfcommSocketToServiceRecord(SPP_UUID);
            socket.connect();
            return socket;
        } catch (IOException secureFailure) {
            if (socket != null) try { socket.close(); } catch (IOException ignored) { }
            socket = device.createInsecureRfcommSocketToServiceRecord(SPP_UUID);
            try {
                socket.connect();
                return socket;
            } catch (IOException insecureFailure) {
                try { socket.close(); } catch (IOException ignored) { }
                throw insecureFailure;
            }
        }
    }

    private void sendBluetooth(String address, int paperWidthMm, String text,
                               boolean cut, int advanceLines) throws Exception {
        try (BluetoothSocket connected = connectBluetoothPrinter(address);
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            output.write(new byte[]{0x1B, 0x40});       // ESC @: iniciar impresora
            output.write(new byte[]{0x1B, 0x61, 0x00}); // alineación izquierda
            output.write(new byte[]{0x1B, 0x45, 0x01}); // primera línea en negritas
            String[] lines = EscPosKitchenTicket.normalizeAndWrap(text, paperWidthMm <= 58 ? 32 : 48);
            for (int i = 0; i < lines.length; i++) {
                if (i == 1) output.write(new byte[]{0x1B, 0x45, 0x00});
                output.write(lines[i].getBytes(StandardCharsets.US_ASCII));
                output.write(0x0A);
            }
            for (int i = 0; i < advanceLines; i++) output.write(0x0A);
            if (cut) output.write(new byte[]{0x1D, 0x56, 0x01}); // GS V 1: corte parcial ESC/POS
            connected.getOutputStream().write(output.toByteArray());
            connected.getOutputStream().flush();
        }
    }

    private void sendBluetoothImage(String address, Bitmap bitmap, int threshold,
                                    boolean cut, int advanceLines) throws Exception {
        final int width = bitmap.getWidth();
        final int bytesPerRow = (width + 7) / 8;
        final int blockHeight = 128;
        final int[] pixels = new int[width];
        try (BluetoothSocket connected = connectBluetoothPrinter(address)) {
            OutputStream output = connected.getOutputStream();
            output.write(new byte[]{0x1B, 0x40});       // ESC @: iniciar impresora
            output.write(new byte[]{0x1B, 0x61, 0x00}); // alineación izquierda
            for (int top = 0; top < bitmap.getHeight(); top += blockHeight) {
                int rows = Math.min(blockHeight, bitmap.getHeight() - top);
                byte[] raster = new byte[bytesPerRow * rows];
                for (int row = 0; row < rows; row++) {
                    bitmap.getPixels(pixels, 0, width, 0, top + row, width, 1);
                    int offset = row * bytesPerRow;
                    for (int x = 0; x < width; x++) {
                        int color = pixels[x];
                        int alpha = (color >>> 24) & 0xFF;
                        int red = (color >>> 16) & 0xFF;
                        int green = (color >>> 8) & 0xFF;
                        int blue = color & 0xFF;
                        int luminance = (red * 299 + green * 587 + blue * 114) / 1000;
                        luminance = (luminance * alpha + 255 * (255 - alpha)) / 255;
                        if (luminance < threshold)
                            raster[offset + (x / 8)] |= (byte) (0x80 >>> (x % 8));
                    }
                }
                output.write(new byte[]{0x1D, 0x76, 0x30, 0x00,
                        (byte) (bytesPerRow & 0xFF), (byte) ((bytesPerRow >> 8) & 0xFF),
                        (byte) (rows & 0xFF), (byte) ((rows >> 8) & 0xFF)});
                output.write(raster);
            }
            for (int i = 0; i < advanceLines; i++) output.write(0x0A);
            if (cut) output.write(new byte[]{0x1D, 0x56, 0x01}); // GS V 1: corte parcial ESC/POS
            output.flush();
        }
    }

    private String safeDeviceName(BluetoothDevice device) {
        try {
            String name = device.getName();
            return name == null || name.trim().isEmpty() ? "Impresora Bluetooth" : name.trim();
        } catch (SecurityException e) {
            return "Impresora Bluetooth";
        }
    }

    void permissionResult(boolean granted) {
        String code = "window.onMakersPrinterPermissionResult&&window.onMakersPrinterPermissionResult(" + granted + ");";
        appWebView.post(() -> appWebView.evaluateJavascript(code, null));
    }

    private void report(String jobId, boolean ok, String message) {
        String js = "window.onMakersPrinterResult&&window.onMakersPrinterResult("
                + JSONObject.quote(jobId == null ? "" : jobId) + "," + ok + ","
                + JSONObject.quote(message == null ? "" : message) + ");";
        appWebView.post(() -> appWebView.evaluateJavascript(js, null));
    }

    private void putError(JSONObject object, String code) {
        try { object.put("error", code); object.put("devices", new JSONArray()); }
        catch (Exception ignored) { }
    }

    private String friendlyError(Exception error) {
        String message = error.getMessage() == null ? "" : error.getMessage();
        if (message.contains("permission")) return message;
        if (error instanceof IllegalArgumentException && !message.isEmpty()) return message;
        if (message.toLowerCase().contains("connect") || error instanceof IOException)
            return "No conectó. Confirma que esté encendida, cerca y sin conexión a otro teléfono.";
        return "No se pudo imprimir. Comprueba el emparejamiento y el protocolo ESC/POS.";
    }
}
