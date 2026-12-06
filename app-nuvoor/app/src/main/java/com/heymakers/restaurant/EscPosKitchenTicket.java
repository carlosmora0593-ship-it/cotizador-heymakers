package com.heymakers.restaurant;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;

final class EscPosKitchenTicket {
    enum Style {
        TITLE(0x11, true, true), SUBTITLE(0x00, true, true),
        ITEM(0x11, true, false), EMPHASIS(0x01, true, false),
        DETAIL(0x00, false, false), RULE(0x00, false, false);

        final int size;
        final boolean bold;
        final boolean centered;

        Style(int size, boolean bold, boolean centered) {
            this.size = size;
            this.bold = bold;
            this.centered = centered;
        }
    }

    static final class Line {
        final Style style;
        final String text;
        // 0.1.11: lo que la web manda además del estilo. Null o cero = lo que dice el estilo.
        final Boolean bold;
        final boolean center;
        final boolean tall;
        final int indent;
        final String left;
        final String right;

        Line(Style style, String text) {
            this(style, text, null, false, false, 0, null, null);
        }

        Line(Style style, String text, Boolean bold, boolean center, boolean tall,
             int indent, String left, String right) {
            this.style = style;
            this.text = text;
            this.bold = bold;
            this.center = center;
            this.tall = tall;
            this.indent = Math.max(0, Math.min(8, indent));
            this.left = left;
            this.right = right;
        }
    }

    static byte[] encode(List<Line> lines, int paperWidthMm, int advanceLines) throws IOException {
        int columns = paperWidthMm <= 58 ? 32 : 48;
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(new byte[]{0x1B, 0x40}); // ESC @: iniciar impresora.
        for (Line line : lines) {
            Style style = line.style;
            boolean bold = line.bold != null ? line.bold : style.bold;
            boolean centered = style.centered || line.center;
            boolean doubleWidth = (style.size & 0x10) != 0;
            boolean doubleHeight = (style.size & 0x01) != 0 || line.tall;
            int size = (doubleWidth ? 0x10 : 0) | (doubleHeight ? 0x01 : 0);
            // ESC ! and GS ! express the same size using different bits.
            int printMode = (bold ? 0x08 : 0) | (doubleHeight ? 0x10 : 0) | (doubleWidth ? 0x20 : 0);
            /* 0.1.12: siempre a la izquierda y el centrado se hace con espacios. Hay impresoras de 80 mm
               con rollo de 58 que centran sobre su cabezal completo: el texto quedaba corrido y se cortaba. */
            out.write(new byte[]{0x1B, 0x61, 0});
            out.write(new byte[]{0x1B, 0x21, (byte) printMode});
            out.write(new byte[]{0x1B, 0x45, (byte) (bold ? 1 : 0)});
            out.write(new byte[]{0x1D, 0x21, (byte) size});
            if (style == Style.RULE) {
                for (int i = 0; i < columns; i++) out.write('-');
                out.write('\n');
                continue;
            }
            int usableColumns = doubleWidth ? columns / 2 : columns;
            for (String row : layout(line, usableColumns, centered)) {
                out.write(row.getBytes(StandardCharsets.US_ASCII));
                out.write('\n');
            }
        }
        out.write(new byte[]{0x1B, 0x21, 0, 0x1D, 0x21, 0, 0x1B, 0x45, 0, 0x1B, 0x61, 0});
        for (int i = 0; i < advanceLines; i++) out.write('\n');
        return out.toByteArray();
    }

    static void send(OutputStream output, byte[] ticket, boolean cut) throws IOException, InterruptedException {
        // Los bloques cortos dejan margen al búfer de recepción Bluetooth.
        final int blockSize = 128;
        for (int offset = 0; offset < ticket.length; offset += blockSize) {
            output.write(ticket, offset, Math.min(blockSize, ticket.length - offset));
            output.flush();
            if (offset + blockSize < ticket.length) Thread.sleep(35);
        }
        if (cut) {
            Thread.sleep(180);
            output.write(new byte[]{0x1D, 0x56, 0x01}); // GS V 1: corte parcial.
            output.flush();
        }
        // El socket permanece abierto mientras salen los últimos bytes.
        Thread.sleep(250);
    }

    /* 0.1.11: sangría y renglones con importe a la derecha. Los espacios se agregan después de
       normalizar, así que la impresora los recibe tal cual (normalizeAndWrap junta los seguidos). */
    static String[] layout(Line line, int columns) {
        return layout(line, columns, false);
    }

    static String[] layout(Line line, int columns, boolean centered) {
        int indent = Math.min(line.indent, Math.max(0, columns - 8));
        String pad = spaces(indent);
        int width = columns - indent;
        ArrayList<String> out = new ArrayList<>();
        String right = line.right == null ? "" : String.join(" ", normalizeAndWrap(line.right, 1000)).trim();
        if (!right.isEmpty() && right.length() <= width - 2) {
            String[] left = normalizeAndWrap(line.left == null ? "" : line.left, width - right.length() - 1);
            for (int i = 0; i < left.length - 1; i++) out.add(pad + left[i]);
            String last = left.length == 0 ? "" : left[left.length - 1];
            out.add(pad + last + spaces(Math.max(1, width - last.length() - right.length())) + right);
            return out.toArray(new String[0]);
        }
        for (String row : normalizeAndWrap(line.text, width)) {
            if (row.isEmpty()) { out.add(row); continue; }
            // Centrado dentro del ancho del rollo que se configuró, no del cabezal de la impresora.
            out.add(pad + (centered ? spaces((width - row.length()) / 2) : "") + row);
        }
        return out.toArray(new String[0]);
    }

    // String.repeat no existe en todos los Android que soporta la app (minSdk 23).
    private static String spaces(int count) {
        char[] chars = new char[Math.max(0, count)];
        java.util.Arrays.fill(chars, ' ');
        return new String(chars);
    }

    static String[] normalizeAndWrap(String input, int columns) {
        String normalized = Normalizer.normalize(input == null ? "" : input, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .replace("×", "x").replace("·", "-").replace("—", "-")
                .replace("–", "-").replace("“", "\"").replace("”", "\"")
                .replace("’", "'").replace("‘", "'").replace("\u00A0", " ")
                .replaceAll("[^\\x20-\\x7E\\n\\r\\t]", "?");
        ArrayList<String> lines = new ArrayList<>();
        for (String raw : normalized.split("\\r?\\n", -1)) {
            String line = raw.replaceAll("[\\t ]+", " ").trim();
            if (line.isEmpty()) { lines.add(""); continue; }
            StringBuilder current = new StringBuilder();
            for (String word : line.split(" ")) {
                while (word.length() > columns) {
                    if (current.length() > 0) { lines.add(current.toString()); current.setLength(0); }
                    lines.add(word.substring(0, columns));
                    word = word.substring(columns);
                }
                if (current.length() == 0) current.append(word);
                else if (current.length() + 1 + word.length() <= columns) current.append(' ').append(word);
                else { lines.add(current.toString()); current.setLength(0); current.append(word); }
            }
            if (current.length() > 0) lines.add(current.toString());
        }
        return lines.toArray(new String[0]);
    }
}
