package com.heymakers.restaurant;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffColorFilter;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.view.View;

import mx.nuvoor.app.R;

/**
 * Pantalla de arranque de la app (19 dic 2026): fondo índigo de Nuvoor, el logo que aparece
 * y olas que corren abajo, igual que la nueva entrada de app.nuvoor.mx y la app de iPhone.
 * Se dibuja aquí mismo, sin la web, para que se vea al instante aunque no haya internet.
 */
final class OlaArranqueView extends View {
    private final Paint fondo = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint brilloCielo = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint brilloLila = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint ola = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint imagen = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Paint palabra = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Paint carga = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path camino = new Path();
    private final Bitmap n, estrella, letras;
    private final long inicio = System.currentTimeMillis();
    private final float d;

    // color, alto de la ola (dp), base (0 arriba, 1 abajo), velocidad, largo de onda
    private static final int[] COLORES = {0xD99B93E3, 0xCC79CCE0, 0xBFE0388F, 0xFFFFFFFF};
    private static final float[] ALTO = {18, 16, 14, 12};
    private static final float[] BASE = {0.22f, 0.38f, 0.55f, 0.72f};
    private static final float[] VELOCIDAD = {0.35f, -0.5f, 0.65f, -0.25f};
    private static final float[] ONDA = {1.1f, 0.9f, 0.8f, 1.3f};

    OlaArranqueView(Context context) {
        super(context);
        d = getResources().getDisplayMetrics().density;
        n = BitmapFactory.decodeResource(getResources(), R.drawable.marca_n);
        estrella = BitmapFactory.decodeResource(getResources(), R.drawable.marca_estrella);
        letras = BitmapFactory.decodeResource(getResources(), R.drawable.marca_palabra);
        palabra.setColorFilter(new PorterDuffColorFilter(Color.WHITE, PorterDuff.Mode.SRC_IN));
        setContentDescription("Nuvoor está abriendo");
        setClickable(true); // mientras se ve, no deja tocar la página de abajo
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldw, int oldh) {
        fondo.setShader(new LinearGradient(0, 0, w, h,
                new int[]{0xFF141C3D, 0xFF2B3C86, 0xFF4458A4, 0xFF5D74D8},
                new float[]{0f, 0.4f, 0.7f, 1f}, Shader.TileMode.CLAMP));
        brilloCielo.setShader(new RadialGradient(w * 0.85f, 0, Math.max(1, h * 0.6f),
                0x6179CCE0, 0x0079CCE0, Shader.TileMode.CLAMP));
        brilloLila.setShader(new RadialGradient(0, h * 0.3f, Math.max(1, h * 0.5f),
                0x529B93E3, 0x009B93E3, Shader.TileMode.CLAMP));
    }

    private static float avance(float t, float empieza, float dura) {
        float x = (t - empieza) / dura;
        if (x <= 0) return 0;
        if (x >= 1) return 1;
        return 1 - (1 - x) * (1 - x) * (1 - x); // sale rápido y frena suave
    }

    @Override
    protected void onDraw(Canvas c) {
        int w = getWidth(), h = getHeight();
        float t = (System.currentTimeMillis() - inicio) / 1000f;
        c.drawRect(0, 0, w, h, fondo);
        c.drawRect(0, 0, w, h, brilloCielo);
        c.drawRect(0, 0, w, h, brilloLila);

        float cx = w / 2f, cy = h * 0.42f;
        // La N aparece de izquierda a derecha.
        float pN = avance(t, 0.15f, 0.85f);
        float lado = 104 * d;
        RectF rN = new RectF(cx - lado / 2, cy - lado - 8 * d + (1 - pN) * 12 * d, cx + lado / 2, cy - 8 * d + (1 - pN) * 12 * d);
        c.save();
        c.clipRect(rN.left, rN.top - 20 * d, rN.left + lado * pN, rN.bottom + 20 * d);
        imagen.setAlpha((int) (255 * Math.min(1, pN * 1.6f)));
        c.drawBitmap(n, null, rN, imagen);
        c.restore();
        // La estrella gira y llega.
        float pE = avance(t, 0.6f, 0.55f);
        if (pE > 0) {
            float le = 32 * d * (0.4f + 0.6f * pE);
            float ex = rN.right + 8 * d - le / 2 - 6 * d, ey = rN.top - 7 * d + le / 2 + 4 * d;
            c.save();
            c.rotate(-120 * (1 - pE), ex, ey);
            imagen.setAlpha((int) (255 * pE));
            c.drawBitmap(estrella, null, new RectF(ex - le / 2, ey - le / 2, ex + le / 2, ey + le / 2), imagen);
            c.restore();
        }
        // La palabra NUVOOR en blanco.
        float pP = avance(t, 0.85f, 0.5f);
        float anchoP = 140 * d, altoP = anchoP * letras.getHeight() / (float) letras.getWidth();
        RectF rP = new RectF(cx - anchoP / 2, cy + 8 * d, cx + anchoP / 2, cy + 8 * d + altoP);
        c.save();
        c.clipRect(rP.left, rP.top, rP.left + anchoP * pP, rP.bottom);
        c.drawBitmap(letras, null, rP, palabra);
        c.restore();
        // Barrita de carga.
        float pC = avance(t, 1.0f, 0.3f);
        if (pC > 0) {
            float bw = 120 * d, bh = 3 * d, by = rP.bottom + 18 * d;
            carga.setShader(null);
            carga.setColor(Color.argb((int) (41 * pC), 255, 255, 255));
            c.drawRoundRect(new RectF(cx - bw / 2, by, cx + bw / 2, by + bh), bh, bh, carga);
            float ciclo = (t % 1.1f) / 1.1f;
            float x0 = cx - bw / 2 - 48 * d + (bw + 48 * d) * ciclo;
            c.save();
            c.clipRect(cx - bw / 2, by, cx + bw / 2, by + bh);
            carga.setShader(new LinearGradient(x0, 0, x0 + 48 * d, 0, 0xFF79CCE0, 0xFFC5F04A, Shader.TileMode.CLAMP));
            carga.setAlpha((int) (255 * pC));
            c.drawRoundRect(new RectF(x0, by, x0 + 48 * d, by + bh), bh, bh, carga);
            c.restore();
        }
        // Las olas.
        float altoOlas = Math.max(130 * d, h * 0.26f), arriba = h - altoOlas;
        for (int i = 0; i < COLORES.length; i++) {
            camino.reset();
            float y0 = arriba + altoOlas * BASE[i];
            camino.moveTo(0, h);
            for (float x = 0; x <= w + 4 * d; x += 4 * d) {
                double fase = x / (w * ONDA[i]) * 2 * Math.PI + t * VELOCIDAD[i] * 2;
                float y = y0 + (float) (Math.sin(fase) * ALTO[i] * d + Math.sin(fase * 0.5 + 1.3) * ALTO[i] * d * 0.4);
                camino.lineTo(x, y);
            }
            camino.lineTo(w, h);
            camino.close();
            ola.setColor(COLORES[i]);
            c.drawPath(camino, ola);
        }
        postInvalidateOnAnimation();
    }
}
