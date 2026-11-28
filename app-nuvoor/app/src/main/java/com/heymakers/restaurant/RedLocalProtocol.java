package com.heymakers.restaurant;

import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.function.LongSupplier;

final class RedLocalProtocol {
    static final int PORT = 8787;
    static final int MAX_BODY = 65536;
    private static final int MAX_HEADERS = 48;
    private static final int MAX_LINE_BYTES = 4096;
    static final long DURATION = 24 * 60 * 60_000L;
    static final long CODE_DURATION = 10 * 60_000L;
    private final LongSupplier now;
    private final SecureRandom random = new SecureRandom();
    private final long expires;
    private final Map<String, Window> rates = new LinkedHashMap<>();
    private final Map<String, Failure> failures = new LinkedHashMap<>();
    private final Map<String, Device> devices = new LinkedHashMap<>();
    private String code;
    private long codeExpires;
    int codesUsed;
    int codesRejected;

    RedLocalProtocol(LongSupplier now) {
        this.now = now;
        expires = now.getAsLong() + DURATION;
    }

    record Device(String id, String name, String person) {}
    record Invite(String ssid, String password, String address, String code) {}
    record Headers(String start, Map<String, String> fields) {}
    private record Window(long start, int calls) {}
    private record Failure(int count, long until) {}

    synchronized boolean open() { return now.getAsLong() < expires; }

    synchronized String newCode() {
        if (!open()) throw new IllegalStateException("La red ya venció.");
        String previous = code;
        do { code = String.format(Locale.ROOT, "%06d", random.nextInt(1000000)); }
        while (code.equals(previous));
        codeExpires = now.getAsLong() + CODE_DURATION;
        return code;
    }

    synchronized boolean limit(String source) {
        if (!open()) return false;
        long time = now.getAsLong();
        rates.entrySet().removeIf(x -> time - x.getValue().start() >= 60_000);
        Window interval = rates.get(source);
        if (interval == null && rates.size() < 160) {
            rates.put(source, new Window(time, 1));
            return true;
        }
        if (interval == null || interval.calls() >= 30) return false;
        rates.put(source, new Window(interval.start(), interval.calls() + 1));
        return true;
    }

    synchronized boolean locked(String source) {
        long time = now.getAsLong();
        failures.entrySet().removeIf(x -> x.getValue().until() <= time);
        Failure failure = failures.get(source);
        return failure != null ? failure.count() >= 5 : failures.size() >= 80;
    }

    synchronized void failed(String source) {
        if (locked(source)) return;
        Failure previous = failures.get(source);
        failures.put(source, new Failure(previous == null ? 1 : previous.count() + 1, now.getAsLong() + 5 * 60_000));
    }

    synchronized boolean validCode(String submitted) {
        return open() && code != null && now.getAsLong() < codeExpires && code.equals(submitted);
    }

    static String wifiQr(String ssid, String password) {
        return "WIFI:T:WPA;S:" + wifiField(ssid) + ";P:" + wifiField(password) + ";;";
    }

    private static String wifiField(String field) {
        StringBuilder result = new StringBuilder();
        for (char c : field.toCharArray()) {
            if ("\\;,:\"".indexOf(c) >= 0) result.append('\\');
            result.append(c);
        }
        return result.toString();
    }

    synchronized String join(String source, Device device, String submitted) {
        long time = now.getAsLong();
        if (!open() || devices.size() >= 40) return null;
        failures.entrySet().removeIf(x -> x.getValue().until() <= time);
        Failure failure = failures.get(source);
        if (failure != null && failure.count() >= 5 || failure == null && failures.size() >= 80) return null;
        if (code == null || time >= codeExpires || !code.equals(submitted)) {
            int attempts = failure == null ? 1 : failure.count() + 1;
            failures.put(source, new Failure(attempts, time + 5 * 60_000));
            codesRejected++;
            return null;
        }
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        StringBuilder token = new StringBuilder(64);
        for (byte b : bytes) token.append(String.format(Locale.ROOT, "%02x", b & 255));
        devices.entrySet().removeIf(x -> x.getValue().id().equals(device.id()));
        devices.put(token.toString(), device);
        code = null;
        failures.remove(source);
        codesUsed++;
        return token.toString();
    }

    synchronized Device authenticate(String authorization) {
        if (!open() || authorization == null || !authorization.matches("Bearer [0-9a-f]{64}")) return null;
        return devices.get(authorization.substring(7));
    }

    synchronized Device[] tablets() { return devices.values().toArray(new Device[0]); }

    static String identifier(String value) throws IOException {
        if (value == null || !value.matches("[a-zA-Z0-9_-]{1,120}")) throw new IOException("Identificador inválido.");
        return value;
    }

    static Inet4Address localAddress(String value) throws IOException {
        if (!value.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")) throw new IOException("Dirección de la red inválida.");
        InetAddress address = InetAddress.getByName(value);
        if (!(address instanceof Inet4Address) || !address.isSiteLocalAddress()) throw new IOException("Dirección de la red inválida.");
        return (Inet4Address) address;
    }

    static Invite parse(String value) throws IOException {
        if (value == null || value.length() > 210) throw new IOException("Código QR inválido.");
        String[] parts = value.split(";", -1);
        if (parts.length != 6 || !parts[0].equals("NUVOOR-RED:1") || !parts[1].startsWith("S:") ||
                !parts[2].startsWith("P:") || !parts[3].startsWith("IP:") || !parts[4].equals("PO:" + PORT) ||
                !parts[5].matches("C:[0-9]{6}")) throw new IOException("Código QR inválido.");
        String ssid = parts[1].substring(2);
        String password = parts[2].substring(2);
        String address = parts[3].substring(3);
        if (!ssid.matches("[ -~]{1,32}") || !password.matches("[ -~]{8,63}")) throw new IOException("Código QR inválido.");
        localAddress(address);
        return new Invite(ssid, password, address, parts[5].substring(2));
    }

    static Headers headers(InputStream in) throws IOException {
        String start = line(in);
        if (start.indexOf('\t') >= 0) throw new IOException("Solicitud inválida.");
        Map<String, String> fields = new LinkedHashMap<>();
        while (true) {
            String next = line(in);
            if (next.isEmpty()) return new Headers(start, fields);
            if (fields.size() == MAX_HEADERS) throw new IOException("Demasiados encabezados.");
            int colon = next.indexOf(':');
            if (colon < 1) throw new IOException("Encabezado inválido.");
            String key = next.substring(0, colon).toLowerCase(Locale.ROOT);
            if (!key.matches("[a-z0-9-]+") || fields.putIfAbsent(key, next.substring(colon + 1).trim()) != null) {
                throw new IOException("Encabezado inválido.");
            }
        }
    }

    static int length(Headers headers) throws IOException {
        String content = headers.fields().get("content-length");
        if (headers.fields().containsKey("transfer-encoding") || content != null && !content.matches("[0-9]{1,6}")) {
            throw new IOException("Longitud inválida.");
        }
        return content == null ? 0 : Integer.parseInt(content);
    }

    static String body(InputStream in, int size, int max) throws IOException {
        if (size < 0 || size > max) throw new IOException("El pedido supera el tamaño permitido.");
        byte[] bytes = new byte[size];
        for (int offset = 0; offset < bytes.length;) {
            int read = in.read(bytes, offset, bytes.length - offset);
            if (read < 0) throw new EOFException();
            offset += read;
        }
        return new String(bytes, StandardCharsets.UTF_8);
    }

    private static String line(InputStream in) throws IOException {
        ByteArrayOutputStream line = new ByteArrayOutputStream();
        while (true) {
            int b = in.read();
            if (b == '\r' && in.read() == '\n') return new String(line.toByteArray(), StandardCharsets.US_ASCII);
            if (b != '\t' && (b < 32 || b > 126)) throw new IOException("Encabezado inválido.");
            if (line.size() == MAX_LINE_BYTES) throw new IOException("Encabezado demasiado largo.");
            line.write(b);
        }
    }
}
