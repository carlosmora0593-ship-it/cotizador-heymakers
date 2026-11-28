package com.heymakers.restaurant;

import android.app.Activity;
import android.content.Intent;
import android.hardware.Camera;
import android.os.Bundle;
import android.view.Surface;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.widget.Toast;

import com.google.zxing.BinaryBitmap;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@SuppressWarnings("deprecation")
public final class RedLocalCameraActivity extends Activity implements SurfaceHolder.Callback {
    private final ExecutorService reader = Executors.newSingleThreadExecutor();
    private Camera camera;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        SurfaceView view = new SurfaceView(this);
        view.getHolder().addCallback(this);
        setContentView(view);
        Toast.makeText(this,"Apunta al QR de la tablet de la caja",Toast.LENGTH_LONG).show();
    }

    @Override public void surfaceCreated(SurfaceHolder holder) {
        try {
            camera = Camera.open();
            int rotation = getWindowManager().getDefaultDisplay().getRotation();
            int degrees = rotation == Surface.ROTATION_90 ? 90 : rotation == Surface.ROTATION_180 ? 180
                    : rotation == Surface.ROTATION_270 ? 270 : 0;
            Camera.CameraInfo info = new Camera.CameraInfo();
            Camera.getCameraInfo(0,info);
            camera.setDisplayOrientation((info.orientation-degrees+360)%360);
            Camera.Parameters parameters = camera.getParameters();
            if (parameters.getSupportedFocusModes().contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE)) {
                parameters.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
                camera.setParameters(parameters);
            }
            camera.setPreviewDisplay(holder);
            camera.startPreview();
            nextFrame();
        } catch (Exception unavailable) {
            Toast.makeText(this,"No se pudo abrir la cámara.",Toast.LENGTH_LONG).show();
            finish();
        }
    }

    private void nextFrame() {
        if (camera == null || isFinishing()) return;
        camera.setOneShotPreviewCallback((frame, current) -> {
            Camera.Size size = current.getParameters().getPreviewSize();
            reader.execute(() -> {
                try {
                    PlanarYUVLuminanceSource source = new PlanarYUVLuminanceSource(frame,size.width,size.height,
                            0,0,size.width,size.height,false);
                    String qr = new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(source))).getText();
                    RedLocalProtocol.parse(qr);
                    runOnUiThread(() -> {setResult(RESULT_OK,new Intent().putExtra("qr",qr));finish();});
                } catch (Exception reading) {runOnUiThread(this::nextFrame);}
            });
        });
    }

    @Override public void surfaceChanged(SurfaceHolder holder,int format,int width,int height) {}

    @Override public void surfaceDestroyed(SurfaceHolder holder) {
        if (camera != null) { camera.release(); camera=null; }
    }

    @Override protected void onDestroy() {
        reader.shutdownNow();
        super.onDestroy();
    }
}
