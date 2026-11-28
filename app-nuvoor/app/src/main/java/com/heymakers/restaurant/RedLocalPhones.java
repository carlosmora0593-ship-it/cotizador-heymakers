package com.heymakers.restaurant;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.function.LongSupplier;

final class RedLocalPhones {
    private static final String COOKIE = "nuvoor_comanda";
    private final Context context;
    private final RedLocalProtocol sessions;
    private final String account;
    private final ConcurrentHashMap<String, CompletableFuture<JSONObject>> pending = new ConcurrentHashMap<>();
    private volatile boolean closed;

    RedLocalPhones(Context context, LongSupplier clock, String account) {
        this.context = context;
        this.sessions = new RedLocalProtocol(clock);
        this.account = account;
    }

    JSONObject invite(String ssid, String password, String address) throws Exception {
        String url = "http://" + address + ":" + RedLocalProtocol.PORT + "/m?c=" + sessions.newCode();
        return new JSONObject().put("red", ssid).put("clave", password).put("direccion", url)
                .put("wifi", RedLocalBridge.qr(RedLocalProtocol.wifiQr(ssid, password)))
                .put("comanda", RedLocalBridge.qr(url));
    }

    boolean handle(Socket socket, InputStream input, RedLocalProtocol.Headers request,
                   int size, String address, String peer, String snapshot) throws Exception {
        String[] parts = request.start().split(" ");
        if (parts.length != 3 || !(parts[1].equals("/m") || parts[1].startsWith("/m/") || parts[1].startsWith("/m?"))) {
            return false;
        }
        if (closed || !sessions.open()) {reply(socket, 410, "{}"); return true;}
        String host = address + ":" + RedLocalProtocol.PORT;
        String origin = request.fields().get("origin");
        if (!host.equals(request.fields().get("host")) ||
                origin != null && !origin.equals("http://" + host) ||
                "cross-site".equals(request.fields().get("sec-fetch-site")) && parts[1].startsWith("/m/api/")) {
            reply(socket, 403, "{}");
            return true;
        }
        if (size > RedLocalProtocol.MAX_BODY) {reply(socket, 413, "{}"); return true;}
        String path = parts[1].split("\\?", 2)[0];
        if ("GET".equals(parts[0]) && size == 0 && (path.equals("/m") || path.equals("/m/comanda.css") || path.equals("/m/comanda.js"))) {
            String file = path.equals("/m") ? "index.html" : path.substring(3);
            String mime = path.equals("/m") ? "text/html" : file.endsWith(".css") ? "text/css" : "text/javascript";
            try (InputStream asset = context.getAssets().open("red-movil/" + file)) {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] buffer = new byte[4096];
                for (int read; (read = asset.read(buffer)) != -1;) bytes.write(buffer,0,read);
                send(socket, 200, mime, bytes.toByteArray(), "");
            }
            return true;
        }
        if (!sessions.limit(peer)) {reply(socket, 429, "{}"); return true;}
        if ("POST".equals(parts[0]) && size > 0 && "application/json".equals(request.fields().get("content-type"))) {
            try {
                JSONObject body = new JSONObject(RedLocalProtocol.body(input, size, RedLocalProtocol.MAX_BODY));
                if (path.equals("/m/api/entrar")) {
                    login(socket, peer, body);
                    return true;
                }
                if (path.equals("/m/api/pedido")) {
                    RedLocalProtocol.Device device = device(request.fields().get("cookie"));
                    if (device == null) {reply(socket, 401, "{}"); return true;}
                    if (!body.optString("id").matches("mov-[a-f0-9]{32}")) {reply(socket, 422, "{}"); return true;}
                    RedLocalProtocol.identifier(body.optString("mesa"));
                    RedLocalProtocol.identifier(body.optString("comanda"));
                    body.put("cuenta", account).put("persona", device.person()).put("canal", "telefono");
                    JSONObject result = call("telefonoPedido", "pedido", body);
                    if (closed || result == null || result.optBoolean("espera")) reply(socket, 503, "{}");
                    else reply(socket, result.optBoolean("guardado") ? 200 : 422, result.toString());
                    return true;
                }
            } catch (org.json.JSONException | IOException invalid) {
                reply(socket, 422, "{}");
                return true;
            }
        }
        if ("GET".equals(parts[0]) && path.equals("/m/api/estado") && size == 0) {
            RedLocalProtocol.Device device = device(request.fields().get("cookie"));
            if (device == null) reply(socket, 401, "{}");
            else reply(socket, 200, phoneSnapshot(snapshot, device.person()).put("cuenta", account).put("persona", device.person()).put("nombre", device.name()).toString());
        } else reply(socket, 404, "{}");
        return true;
    }

    private void login(Socket socket, String peer, JSONObject body) throws Exception {
        String code = body.optString("codigo"), pin = body.optString("pin");
        if (sessions.locked(peer)) {reply(socket, 429, "{}"); return;}
        if (!sessions.validCode(code)) {sessions.failed(peer); reply(socket, 410, "{}"); return;}
        if (!pin.matches("[0-9]{4,12}")) {sessions.failed(peer); reply(socket, 403, "{}"); return;}
        JSONObject result = call("telefonoPin", "pin", pin);
        if (result == null || closed || result.optBoolean("espera")) {reply(socket, 503, "{}"); return;}
        if (!result.optBoolean("autorizado")) {
            sessions.failed(peer);
            reply(socket, sessions.locked(peer) ? 429 : 403, "{}");
            return;
        }
        String persona = RedLocalProtocol.identifier(result.getString("persona"));
        String name = RedLocalService.cut(result.optString("nombre", "Mesero"), 80);
        String token = sessions.join(peer, new RedLocalProtocol.Device(UUID.randomUUID().toString(), name, persona), code);
        if (token == null) {reply(socket, 410, "{}"); return;}
        send(socket, 200, "application/json", "{}".getBytes(StandardCharsets.UTF_8),
                "Set-Cookie: " + COOKIE + "=" + token + "; Path=/m; HttpOnly; SameSite=Strict\r\n");
    }

    private RedLocalProtocol.Device device(String cookies) {
        if (cookies == null) return null;
        for (String cookie : cookies.split(";")) {
            String value = cookie.trim();
            if (value.startsWith(COOKIE + "=")) return sessions.authenticate("Bearer " + value.substring(COOKIE.length() + 1));
        }
        return null;
    }

    private JSONObject call(String type, String field, Object value) throws Exception {
        String request = UUID.randomUUID().toString();
        CompletableFuture<JSONObject> answer = new CompletableFuture<>();
        pending.put(request, answer);
        try {
            if (closed) return null;
            RedLocalBridge.event(RedLocalService.data(type).put("cuenta", account).put("solicitud", request).put(field, value));
            return answer.get(4500, TimeUnit.MILLISECONDS);
        } catch (java.util.concurrent.TimeoutException timeout) {
            return null;
        } finally {pending.remove(request);}
    }

    void complete(String id, JSONObject result) {
        CompletableFuture<JSONObject> future = pending.get(id);
        if (future != null) future.complete(result);
    }

    void close() {
        closed = true;
        for (CompletableFuture<JSONObject> future : pending.values()) future.complete(null);
    }

    private static JSONObject phoneSnapshot(String snapshot, String person) throws Exception {
        JSONObject state = new JSONObject(snapshot);
        JSONArray open = state.optJSONArray("abiertas");
        JSONArray own = new JSONArray();
        Set<String> busy = new HashSet<>();
        for (int i = 0; open != null && i < open.length(); i++) {
            JSONObject row = open.getJSONObject(i);
            if (person.equals(row.optString("meseroId"))) own.put(row);
            else busy.add(row.optString("mesaId"));
        }
        return state.put("abiertas", own).put("ocupadas", new JSONArray(busy));
    }

    private static void reply(Socket socket, int code, String body) throws IOException {
        send(socket, code, "application/json", body.getBytes(StandardCharsets.UTF_8), "");
    }

    private static void send(Socket socket, int code, String mime, byte[] body, String extra) throws IOException {
        String headers = "HTTP/1.1 " + code + (code == 200 ? " OK" : " Error") + "\r\n"
                + "Content-Type: " + mime + "; charset=utf-8\r\nContent-Length: " + body.length
                + "\r\nConnection: close\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\n"
                + "X-Content-Type-Options: nosniff\r\nContent-Security-Policy: default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'\r\n"
                + extra + "\r\n";
        socket.getOutputStream().write(headers.getBytes(StandardCharsets.US_ASCII));
        socket.getOutputStream().write(body);
        socket.getOutputStream().flush();
    }
}
