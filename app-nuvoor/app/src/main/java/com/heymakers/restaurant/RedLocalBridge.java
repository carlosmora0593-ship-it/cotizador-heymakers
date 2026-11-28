package com.heymakers.restaurant;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.location.LocationManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.Uri;
import android.net.wifi.WifiConfiguration;
import android.net.wifi.WifiManager;
import android.net.wifi.WifiNetworkSpecifier;
import android.os.Build;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.WebView;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.qrcode.QRCodeWriter;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

final class RedLocalBridge {
    static final int PERMISSIONS = 4788;
    static final int CAMERA = 4789;
    private static final String HOST = "https://app.nuvoor.mx";
    private static final String LOCAL_NETWORK = "android.permission.ACCESS_LOCAL_NETWORK";
    private static volatile RedLocalBridge current;
    private final Activity activity;
    private final WebView web;
    private final WifiManager wifi;
    private final ConnectivityManager connectivity;
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor();
    private JavaScriptReplyProxy page;
    private JSONObject permissionAction;
    private JSONObject joinRequest;
    private Client client;
    private ConnectivityManager.NetworkCallback callback;
    private int legacyNetwork = -1, previousNetwork = -1, failedPolls;
    private int connectionGeneration;
    private boolean polling;

    private record Client(Network network, RedLocalProtocol.Invite invite, String account, String token) {}
    private record Response(int code, String body) {}

    RedLocalBridge(Activity activity,WebView web) {
        this.activity=activity;
        this.web=web;
        wifi=activity.getApplicationContext().getSystemService(WifiManager.class);
        connectivity=activity.getSystemService(ConnectivityManager.class);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web,"NuvoorRed",Collections.singleton(HOST),
                    (view,message,origin,mainFrame,reply)->{
                        if (!mainFrame || !HOST.equals(origin.toString()) || !trusted()) return;
                        String payload=message.getData();
                        if (payload == null || payload.length()>540_000) return;
                        page=reply;
                        try {handle(new JSONObject(payload));}
                        catch(Exception failure) {error("No se pudo completar la acción de la red.");}
                    });
        }
        current=this;
        worker.scheduleWithFixedDelay(()->activity.runOnUiThread(this::poll),3,3,TimeUnit.SECONDS);
    }

    private boolean trusted() {
        String url=web.getUrl();
        if (url==null) return false;
        Uri uri=Uri.parse(url);
        return "https".equals(uri.getScheme()) && "app.nuvoor.mx".equals(uri.getHost())
                && uri.getPort()==-1 && ("/restaurante/".equals(uri.getPath()) || "/restaurante/index.html".equals(uri.getPath()));
    }

    private boolean capable() {
        return Build.VERSION.SDK_INT>=26 && wifi!=null &&
                activity.getPackageManager().hasSystemFeature(PackageManager.FEATURE_WIFI);
    }

    private void handle(JSONObject action) throws Exception {
        String method=action.getString("accion");
        if (method.equals("disponible")) {
            send(RedLocalService.data("capacidad").put("api",Build.VERSION.SDK_INT).put("ok",capable())
                    .put("central",capable()).put("telefonos",capable()).put("motivo",capable()?"":"Se requiere Nuvoor en una tablet con Android 8 o más nuevo."));
            return;
        }
        if (!capable()) {error("Este aparato no puede usar la red del restaurante.");return;}
        String account=UUID.fromString(action.getString("cuenta")).toString();
        RedLocalService server=RedLocalService.instance;
        boolean central=server!=null && account.equals(server.account());
        switch (method) {
            case "crear":
                if (server!=null) {if(central)server.newCode();return;}
                if (!permissions(action,false)) return;
                if (Build.VERSION.SDK_INT<=32 && !locationEnabled()) {
                    error("Enciende la ubicación de Android para crear la red y vuelve a intentarlo.");
                    activity.startActivity(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
                    return;
                }
                Intent launch=new Intent(activity,RedLocalService.class).putExtra("cuenta",account)
                        .putExtra("central",RedLocalProtocol.identifier(action.optString("aparato")))
                        .putExtra("gerente",RedLocalProtocol.identifier(action.optString("persona")));
                activity.startForegroundService(launch);
                break;
            case "nuevoCodigo":
                if(central)server.newCode();
                break;
            case "cerrar":
                if(central)server.close(RedLocalProtocol.identifier(action.optString("persona")));
                break;
            case "publicaEstado":
                if(central)server.publish(action.getJSONObject("estado"));
                break;
            case "recupera":
                recovered(account);
                break;
            case "telefonoRespuesta":
                if (central) server.phoneResult(RedLocalProtocol.identifier(action.getString("id")),action.getJSONObject("resultado"));
                break;
            case "aplicado":
                RedLocalService.inbox(activity).edit().remove(account+":"+RedLocalProtocol.identifier(action.optString("id"))).commit();
                break;
            case "resumenGuardado":
                RedLocalService.reports(activity).edit().remove(account+":"+UUID.fromString(action.getString("id"))).commit();
                break;
            case "escanea":
                if (permissions(action,true)) {
                    joinRequest=action;
                    activity.startActivityForResult(new Intent(activity,RedLocalCameraActivity.class),CAMERA);
                }
                break;
            case "unirse":
                if (permissions(action,false)) join(action,RedLocalProtocol.parse(action.getString("qr")));
                break;
            case "enviar":
                if (client!=null && client.account.equals(account)) deliver(client,action.getJSONObject("pedido"));
                break;
            case "salir":
                leave();
                break;
            default:
                break;
        }
    }

    private void recovered(String account) throws JSONException {
        RedLocalService server=RedLocalService.instance;
        if (server!=null && account.equals(server.account())) {
            send(RedLocalService.data("central").put("cuenta",account));
        }
        if (client!=null && account.equals(client.account)) {
            send(RedLocalService.data("unida").put("cuenta",account));
        }
        for (Map.Entry<String,?> entry:RedLocalService.inbox(activity).getAll().entrySet()) {
            if(entry.getKey().startsWith(account+":")) send(RedLocalService.data("pedido").put("cuenta",account)
                    .put("pedido",new JSONObject((String)entry.getValue())));
        }
        for (Map.Entry<String,?> entry:RedLocalService.reports(activity).getAll().entrySet()) {
            if(entry.getKey().startsWith(account+":")) send(RedLocalService.data("resumen").put("cuenta",account)
                    .put("resumen",new JSONObject((String)entry.getValue())));
        }
    }

    private boolean permissions(JSONObject action,boolean scan) {
        ArrayList<String> required=new ArrayList<>();
        if (scan && activity.checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED) required.add(Manifest.permission.CAMERA);
        String wifiPermission=Build.VERSION.SDK_INT>=33?Manifest.permission.NEARBY_WIFI_DEVICES:Manifest.permission.ACCESS_FINE_LOCATION;
        if (activity.checkSelfPermission(wifiPermission)!=PackageManager.PERMISSION_GRANTED) {
            required.add(wifiPermission);
            if(Build.VERSION.SDK_INT<=32) required.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        }
        if(Build.VERSION.SDK_INT>=37 && activity.checkSelfPermission(LOCAL_NETWORK)!=PackageManager.PERMISSION_GRANTED) required.add(LOCAL_NETWORK);
        if (required.isEmpty()) return true;
        if (permissionAction!=null) return false;
        permissionAction=action;
        activity.requestPermissions(required.toArray(new String[0]),PERMISSIONS);
        return false;
    }

    void permissionResult() {
        JSONObject action=permissionAction;
        permissionAction=null;
        if(action==null || !trusted()) return;
        String wifiPermission=Build.VERSION.SDK_INT>=33?Manifest.permission.NEARBY_WIFI_DEVICES:Manifest.permission.ACCESS_FINE_LOCATION;
        if (activity.checkSelfPermission(wifiPermission)!=PackageManager.PERMISSION_GRANTED ||
                Build.VERSION.SDK_INT>=37 && activity.checkSelfPermission(LOCAL_NETWORK)!=PackageManager.PERMISSION_GRANTED ||
                "escanea".equals(action.optString("accion")) && activity.checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED) {
            error("Autoriza los permisos de Wi-Fi y cámara para usar esta función.");
            return;
        }
        try {handle(action);} catch(Exception failure){error("No se pudo iniciar la red.");}
    }

    private boolean locationEnabled() {
        LocationManager location=activity.getSystemService(LocationManager.class);
        if (location==null) return false;
        if (Build.VERSION.SDK_INT>=28) return location.isLocationEnabled();
        return location.isProviderEnabled(LocationManager.GPS_PROVIDER) || location.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
    }

    void scanned(int result,Intent data) {
        JSONObject info=joinRequest;
        joinRequest=null;
        if (result!=Activity.RESULT_OK || data==null || info==null || !trusted()) return;
        try {join(info,RedLocalProtocol.parse(data.getStringExtra("qr")));}
        catch(Exception failure) {error("Escanea un código vigente de la tablet de la caja.");}
    }

    @SuppressWarnings("deprecation")
    private void join(JSONObject info,RedLocalProtocol.Invite invite) throws Exception {
        disconnect();
        String account=UUID.fromString(info.getString("cuenta")).toString();
        JSONObject body=new JSONObject().put("cuenta",account).put("codigo",invite.code())
                .put("persona",RedLocalProtocol.identifier(info.getString("persona")))
                .put("aparato",RedLocalProtocol.identifier(info.getString("aparato")))
                .put("nombre",RedLocalService.cut(info.optString("nombre","Tablet"),60));
        int generation=connectionGeneration;
        if (Build.VERSION.SDK_INT>=29) {
            WifiNetworkSpecifier target=new WifiNetworkSpecifier.Builder().setSsid(invite.ssid())
                    .setWpa2Passphrase(invite.password()).build();
            NetworkRequest request=new NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                    .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).setNetworkSpecifier(target).build();
            callback=new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network network) {worker.execute(()->register(network,invite,body,generation));}
                @Override public void onUnavailable() {activity.runOnUiThread(()->lost(generation,"Android no se conectó a la red de la caja."));}
                @Override public void onLost(Network network) {activity.runOnUiThread(()->lost(generation,"La caja cerró la red o se perdió la señal."));}
            };
            connectivity.requestNetwork(request,callback,25_000);
        } else {
            if (!locationEnabled()) {
                error("Enciende la ubicación de Android para unirte a la red.");
                activity.startActivity(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
                return;
            }
            previousNetwork=wifi.getConnectionInfo().getNetworkId();
            WifiConfiguration config=new WifiConfiguration();
            config.SSID=JSONObject.quote(invite.ssid());
            config.preSharedKey=JSONObject.quote(invite.password());
            legacyNetwork=wifi.addNetwork(config);
            if(legacyNetwork<0 || !wifi.enableNetwork(legacyNetwork,true)) {disconnect();throw new IOException();}
            int expected=legacyNetwork;
            worker.execute(()->{
                for(int tries=0;tries<20;tries++) {
                    if (wifi.getConnectionInfo().getNetworkId()==expected) {
                        for(Network network:connectivity.getAllNetworks()) {
                            NetworkCapabilities cap=connectivity.getNetworkCapabilities(network);
                            if(cap!=null && cap.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                                register(network,invite,body,generation);
                                return;
                            }
                        }
                    }
                    try{Thread.sleep(750);}catch(InterruptedException stopped){return;}
                }
                activity.runOnUiThread(()->lost(generation,"Android no se conectó a la red de la caja."));
            });
        }
    }

    private void register(Network network,RedLocalProtocol.Invite invite,JSONObject body,int generation) {
        try {
            Response joined=request(network,invite,null,"POST","/unir",body);
            if(joined.code!=200) throw new IOException();
            JSONObject response=new JSONObject(joined.body);
            String token=response.getString("token"),account=body.getString("cuenta");
            if(!token.matches("[a-f0-9]{64}")||!account.equals(response.getString("cuenta")))throw new IOException();
            activity.runOnUiThread(()->{
                if (connectionGeneration!=generation) return;
                client=new Client(network,invite,account,token);
                failedPolls=0;
                try {send(RedLocalService.data("unida").put("cuenta",account));} catch(JSONException ignored) {}
            });
        } catch(Exception rejected) {
            activity.runOnUiThread(()->lost(generation,"La caja no aceptó el código. Pide uno nuevo y verifica el negocio abierto."));
        }
    }

    private void deliver(Client active,JSONObject order) throws IOException {
        String id=RedLocalProtocol.identifier(order.optString("id"));
        if(order.toString().getBytes(StandardCharsets.UTF_8).length>RedLocalProtocol.MAX_BODY) throw new IOException();
        worker.execute(()->{
            int status=0;
            try {status=request(active.network,active.invite,active.token,"POST","/pedido",order).code;}
            catch(IOException ignored){}
            try {event(RedLocalService.data(status==200?"enviado":"fallo").put("cuenta",active.account)
                    .put("id",id).put("estado",status));}catch(JSONException ignored){}
        });
    }

    private void poll() {
        Client active=client;
        if(active==null || polling || !trusted()) return;
        int generation=connectionGeneration;
        polling=true;
        worker.execute(()->{
            try {
                Response response=request(active.network,active.invite,active.token,"GET","/estado",null);
                if(response.code!=200) throw new IOException();
                JSONObject state=new JSONObject(response.body);
                activity.runOnUiThread(()->{if(connectionGeneration==generation) failedPolls=0;});
                event(RedLocalService.data("estado").put("cuenta",active.account).put("estado",state));
            }catch(Exception failure){
                activity.runOnUiThread(()->{if(connectionGeneration==generation && ++failedPolls>=3)
                    lost(generation,"Se perdió la red de la caja.");});
            }finally{activity.runOnUiThread(()->{if(connectionGeneration==generation)polling=false;});}
        });
    }

    private static Response request(Network network,RedLocalProtocol.Invite target,String token,
                                    String method,String route,JSONObject body) throws IOException {
        try(Socket socket=network.getSocketFactory().createSocket()){
            socket.connect(new InetSocketAddress(RedLocalProtocol.localAddress(target.address()),RedLocalProtocol.PORT),2200);
            socket.setSoTimeout(2500);
            byte[] bytes=body==null?new byte[0]:body.toString().getBytes(StandardCharsets.UTF_8);
            String header=method+" "+route+" HTTP/1.1\r\nHost: "+target.address()+":"+RedLocalProtocol.PORT
                    +"\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: "+bytes.length+"\r\n"
                    +(token==null?"":"Authorization: Bearer "+token+"\r\n")+"\r\n";
            socket.getOutputStream().write(header.getBytes(StandardCharsets.US_ASCII));
            socket.getOutputStream().write(bytes);
            socket.getOutputStream().flush();
            BufferedInputStream in=new BufferedInputStream(socket.getInputStream());
            RedLocalProtocol.Headers response=RedLocalProtocol.headers(in);
            if(!response.start().matches("HTTP/1\\.1 [1-5][0-9]{2} [A-Za-z]+"))throw new IOException();
            return new Response(Integer.parseInt(response.start().substring(9,12)),
                    RedLocalProtocol.body(in,RedLocalProtocol.length(response),512_000));
        }
    }

    private void lost(int generation,String message) {
        if (generation!=connectionGeneration) return;
        leave();
        error(message);
    }

    private void leave() {
        String account=client==null?"":client.account;
        disconnect();
        try {send(RedLocalService.data("salida").put("cuenta",account));}catch(JSONException ignored){}
    }

    @SuppressWarnings("deprecation")
    private void disconnect() {
        connectionGeneration++;
        client=null;
        polling=false;
        if (callback!=null) {
            try {connectivity.unregisterNetworkCallback(callback);} catch(IllegalArgumentException ignored){}
            callback=null;
        }
        if(legacyNetwork>=0){
            wifi.removeNetwork(legacyNetwork);
            if(previousNetwork>=0)wifi.enableNetwork(previousNetwork,true);
            wifi.reconnect();
            legacyNetwork=-1;
            previousNetwork=-1;
        }
    }

    private void send(JSONObject payload) {
        if(page!=null && trusted())page.postMessage(payload.toString());
    }

    private void error(String message) {
        try {send(RedLocalService.data("error").put("mensaje",message));}catch(JSONException ignored){}
    }

    static void event(JSONObject payload) {
        RedLocalBridge bridge=current;
        if(bridge!=null)bridge.activity.runOnUiThread(()->bridge.send(payload));
    }

    static String qr(String value) throws Exception {
        var bit=new QRCodeWriter().encode(value,BarcodeFormat.QR_CODE,300,300);
        Bitmap frame=Bitmap.createBitmap(bit.getWidth(),bit.getHeight(),Bitmap.Config.ARGB_8888);
        for(int y=0;y<bit.getHeight();y++)for(int x=0;x<bit.getWidth();x++)frame.setPixel(x,y,bit.get(x,y)?0xff000000:0xffffffff);
        ByteArrayOutputStream output=new ByteArrayOutputStream();
        frame.compress(Bitmap.CompressFormat.PNG,100,output);
        frame.recycle();
        return Base64.encodeToString(output.toByteArray(),Base64.NO_WRAP);
    }

    void close() {
        if(current==this)current=null;
        disconnect();
        worker.shutdownNow();
        page=null;
    }
}
