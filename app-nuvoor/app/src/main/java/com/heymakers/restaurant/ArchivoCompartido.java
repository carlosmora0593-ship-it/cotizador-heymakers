package com.heymakers.restaurant;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;

/** Deja que WhatsApp (u otra app que el usuario elija) lea, sólo para leer, el PDF que la página
 *  de Nuvoor preparó para mandar. Sólo sirve lo que está en la carpeta «compartir» del caché de la
 *  app, y cada vez que se comparte algo nuevo se borra lo anterior. */
public final class ArchivoCompartido extends ContentProvider {
    static final String CARPETA = "compartir";

    static Uri uri(Context c, String nombre) {
        return new Uri.Builder().scheme("content").authority(c.getPackageName() + ".archivos")
                .appendPath(nombre).build();
    }

    private File archivo(Uri uri) {
        Context c = getContext();
        String nombre = uri.getLastPathSegment();
        if (c == null || nombre == null || nombre.startsWith(".") || nombre.contains("/")) return null;
        File dir = new File(c.getCacheDir(), CARPETA), f = new File(dir, nombre);
        try {
            if (!f.getCanonicalPath().startsWith(dir.getCanonicalPath() + File.separator)) return null;
        } catch (IOException e) {
            return null;
        }
        return f.isFile() ? f : null;
    }

    @Override public boolean onCreate() { return true; }

    @Override
    public Cursor query(Uri uri, String[] columnas, String sel, String[] args, String orden) {
        File f = archivo(uri);
        if (f == null) return null;
        if (columnas == null) columnas = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(columnas, 1);
        Object[] fila = new Object[columnas.length];
        for (int i = 0; i < columnas.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(columnas[i])) fila[i] = f.getName();
            else if (OpenableColumns.SIZE.equals(columnas[i])) fila[i] = f.length();
        }
        cursor.addRow(fila);
        return cursor;
    }

    @Override
    public String getType(Uri uri) {
        String n = String.valueOf(uri.getLastPathSegment()).toLowerCase();
        if (n.endsWith(".pdf")) return "application/pdf";
        if (n.endsWith(".xml")) return "application/xml";
        return "application/octet-stream";
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String modo) throws FileNotFoundException {
        File f = archivo(uri);
        if (f == null || !"r".equals(modo)) throw new FileNotFoundException("No disponible");
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public Uri insert(Uri uri, ContentValues v) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
