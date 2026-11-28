package com.heymakers.restaurant;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

public final class RedLocalHeadersTest {
    private static final String HOST = "192.168.49.1:8787";
    private static final String START = "POST /m/api/pedido HTTP/1.1\r\n";

    // Host, Content-Length, Content-Type and Cookie complete the 30-header request.
    static String browserHeaders(String host) {
        return "Connection: keep-alive\r\n"
                + "Pragma: no-cache\r\n"
                + "Cache-Control: no-cache\r\n"
                + "sec-ch-ua-platform: \"Android\"\r\n"
                + "User-Agent: Mozilla/5.0 Chrome/145.0.0.0 Mobile Safari/537.36\r\n"
                + "sec-ch-ua: \"Chromium\";v=\"145\"\r\n"
                + "sec-ch-ua-mobile: ?1\r\n"
                + "Accept-Language: es-MX,es;q=0.9\r\n"
                + "Accept: */*\r\n"
                + "Origin: http://" + host + "\r\n"
                + "Sec-Fetch-Site: same-origin\r\n"
                + "Sec-Fetch-Mode: cors\r\n"
                + "Sec-Fetch-Dest: empty\r\n"
                + "Referer: http://" + host + "/m\r\n"
                + "Accept-Encoding: gzip, deflate\r\n"
                + "DNT: 1\r\n"
                + "Save-Data: on\r\n"
                + "sec-ch-ua-model: \"\"\r\n"
                + "sec-ch-ua-arch: \"\"\r\n"
                + "sec-ch-ua-platform-version: \"16\"\r\n"
                + "sec-ch-viewport-width: 390\r\n"
                + "sec-ch-dpr: 2\r\n"
                + "Priority: u=1,\ti\r\n"
                + "If-Match: *\r\n"
                + "Via: 1.1 prueba\r\n"
                + "X-Request-ID: prueba\r\n";
    }

    public static void main(String[] args) throws Exception {
        String request = START + "Host: " + HOST + "\r\n"
                + "Content-Length: 2\r\nContent-Type: application/json\r\nCookie: nuvoor_comanda=prueba\r\n"
                + browserHeaders(HOST);
        var input = bytes(request + "\r\n{}");
        var headers = RedLocalProtocol.headers(input);
        check(headers.fields().size() == 30, "30 encabezados de navegador");
        check("u=1,\ti".equals(headers.fields().get("priority")), "Tabulador dentro del valor");
        check("{}".equals(RedLocalProtocol.body(input, RedLocalProtocol.length(headers), RedLocalProtocol.MAX_BODY)),
                "Lee el cuerpo completo después de los 30 encabezados");

        var extra = new StringBuilder();
        for (int i = 0; i < 18; i++) extra.append("X-Prueba-").append(i).append(": ok\r\n");
        check(RedLocalProtocol.headers(bytes(request + extra + "\r\n")).fields().size() == 48, "Admite 48");
        reject(request + extra + "X-Uno-Mas: no\r\n\r\n", "Demasiados encabezados.");
        String line = "X-Largo: " + "a".repeat(4096 - "X-Largo: ".length());
        check(RedLocalProtocol.headers(bytes(START + line + "\r\n\r\n")).fields().containsKey("x-largo"),
                "Línea de 4096 bytes");
        reject(START + line + "b\r\n\r\n", "Encabezado demasiado largo.");
        reject(START + "X-Tab\t: no\r\n\r\n", "Encabezado inválido.");
        reject(START + "X-Control: \u0001\r\n\r\n", "Encabezado inválido.");
        reject(START.replace(" /m", "\t/m") + "\r\n", "Solicitud inválida.");
        System.out.println("Encabezados HTTP del APK: 10 comprobaciones.");
    }

    private static ByteArrayInputStream bytes(String value) {
        return new ByteArrayInputStream(value.getBytes(StandardCharsets.US_ASCII));
    }

    private static void reject(String value, String message) throws Exception {
        try {
            RedLocalProtocol.headers(bytes(value));
        } catch (IOException expected) {
            check(message.equals(expected.getMessage()), "Error inesperado: " + expected.getMessage());
            return;
        }
        throw new AssertionError("Se aceptó una solicitud inválida");
    }

    private static void check(boolean condition, String name) {
        if (!condition) throw new AssertionError(name);
    }
}
