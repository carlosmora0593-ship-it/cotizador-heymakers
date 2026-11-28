package com.heymakers.restaurant;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.wifi.WifiConfiguration;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.IOException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import java.util.UUID;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

public final class RedLocalService extends Service {
    private static final String CHANNEL = "nuvoor-red-local";
    private static final int NOTICE = 4787;
    private static final int MAX_STATE = 512_000;
    private static final int MAX_INBOX = 500;
    static volatile RedLocalService instance;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ScheduledExecutorService serverThread = Executors.newScheduledThreadPool(2);
    private final ThreadPoolExecutor connections = new ThreadPoolExecutor(4, 4, 0L, TimeUnit.MILLISECONDS,
            new ArrayBlockingQueue<>(12));
    private final Set<String> received = new HashSet<>();
    private RedLocalProtocol rules;
    private RedLocalPhones phones;
    private WifiManager.LocalOnlyHotspotReservation hotspot;
    private volatile ServerSocket server;
    private PowerManager.WakeLock wakeLock;
    private volatile boolean closed;
    private volatile boolean ready;
    private volatile String state = "{}";
    private String session, account, central, openedBy, ssid, password, address;
    private long started;

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (rules != null) return START_NOT_STICKY;
        if (intent == null || Build.VERSION.SDK_INT < 26) {stopSelf(); return START_NOT_STICKY;}
        try {
            account = UUID.fromString(intent.getStringExtra("cuenta")).toString();
            central = RedLocalProtocol.identifier(intent.getStringExtra("central"));
            openedBy = RedLocalProtocol.identifier(intent.getStringExtra("gerente"));
            session = UUID.randomUUID().toString();
            started = System.currentTimeMillis();
            rules = new RedLocalProtocol(SystemClock::elapsedRealtime);
            phones = new RedLocalPhones(this,SystemClock::elapsedRealtime,account);
            NotificationManager notifications = getSystemService(NotificationManager.class);
            notifications.createNotificationChannel(new NotificationChannel(CHANNEL, "Red del restaurante",
                    NotificationManager.IMPORTANCE_LOW));
            startForeground(NOTICE, new Notification.Builder(this, CHANNEL)
                    .setSmallIcon(android.R.drawable.stat_notify_sync).setContentTitle("Red del restaurante abierta")
                    .setContentText("Se cierra a las " + new SimpleDateFormat("HH:mm", Locale.getDefault())
                            .format(new Date(started + RedLocalProtocol.DURATION)))
                    .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class),
                            PendingIntent.FLAG_IMMUTABLE)).setOngoing(true).build());
            wakeLock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Nuvoor:RedLocal");
            wakeLock.acquire(RedLocalProtocol.DURATION);
            instance = this;
            Set<String> before = addresses();
            WifiManager wifi = getApplicationContext().getSystemService(WifiManager.class);
            wifi.startLocalOnlyHotspot(new WifiManager.LocalOnlyHotspotCallback() {
                @Override public void onStarted(WifiManager.LocalOnlyHotspotReservation reservation) {
                    if (closed) {reservation.close(); return;}
                    hotspot = reservation;
                    if (Build.VERSION.SDK_INT >= 30) {
                        ssid = reservation.getSoftApConfiguration().getSsid();
                        password = reservation.getSoftApConfiguration().getPassphrase();
                    } else {
                        WifiConfiguration config = reservation.getWifiConfiguration();
                        ssid = config.SSID;
                        password = config.preSharedKey;
                    }
                    serverThread.execute(() -> listen(before));
                }
                @Override public void onStopped() { close("automatica"); }
                @Override public void onFailed(int reason) { fail("Android no pudo abrir la red (" + reason + ")."); }
            }, main);
            main.postDelayed(() -> close("automatica"), RedLocalProtocol.DURATION);
        } catch (Exception failure) {
            fail("No se pudo abrir la red. Revisa los permisos y el Wi-Fi de la tablet.");
        }
        return START_NOT_STICKY;
    }

    private void listen(Set<String> before) {
        try {
            Inet4Address ip = null;
            for (int i = 0; i < 25 && !closed; i++) {
                Set<String> after = addresses();
                after.removeAll(before);
                if (after.size() == 1) {ip = RedLocalProtocol.localAddress(after.iterator().next()); break;}
                Thread.sleep(200);
            }
            if (closed) return;
            if (ip == null) throw new IOException("Android no identificó la interfaz de la red.");
            address = ip.getHostAddress();
            try (ServerSocket socket = new ServerSocket()) {
                socket.bind(new InetSocketAddress(ip, RedLocalProtocol.PORT), 12);
                server = socket;
                ready = true;
                newCode();
                while (rules.open() && !closed) {
                    Socket connection = socket.accept();
                    try {connections.execute(() -> handle(connection));}
                    catch (RuntimeException full) {connection.close();}
                }
            }
        } catch (Exception failure) {
            if (!closed) main.post(() -> fail("No se encontró una interfaz exclusiva para la red de la caja."));
        }
    }

    private static Set<String> addresses() throws IOException {
        Set<String> values = new HashSet<>();
        Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
        if (interfaces == null) return values;
        while (interfaces.hasMoreElements()) {
            NetworkInterface network = interfaces.nextElement();
            if (!network.isUp() || network.isLoopback()) continue;
            Enumeration<InetAddress> addresses = network.getInetAddresses();
            while (addresses.hasMoreElements()) {
                InetAddress address = addresses.nextElement();
                if (address instanceof Inet4Address && address.isSiteLocalAddress()) values.add(address.getHostAddress());
            }
        }
        return values;
    }

    String account() {return account;}

    synchronized void newCode() {
        if (!ready || closed) return;
        try {
            String code = rules.newCode();
            String text = "NUVOOR-RED:1;S:" + ssid + ";P:" + password + ";IP:" + address + ";PO:" + RedLocalProtocol.PORT + ";C:" + code;
            RedLocalProtocol.parse(text);
            RedLocalBridge.event(data("abierta").put("cuenta",account).put("codigo",code)
                    .put("qr",RedLocalBridge.qr(text)).put("vence",started+RedLocalProtocol.DURATION)
                    .put("codigoVence",Math.min(started+RedLocalProtocol.DURATION,System.currentTimeMillis()+RedLocalProtocol.CODE_DURATION))
                    .put("telefonos",phones.invite(ssid,password,address)));
        } catch (Exception invalid) {
            main.post(() -> fail("La red de esta tablet no permite generar el código."));
        }
    }

    void phoneResult(String id, JSONObject result) {phones.complete(id,result);}

    void publish(JSONObject next) {
        String incoming = next.toString();
        if (incoming.getBytes(StandardCharsets.UTF_8).length <= MAX_STATE) state = incoming;
    }

    private void handle(Socket socket) {
        try (Socket connection = socket) {
            socket.setSoTimeout(2500);
            String peer = socket.getInetAddress().getHostAddress();
            BufferedInputStream in = new BufferedInputStream(socket.getInputStream());
            RedLocalProtocol.Headers headers = RedLocalProtocol.headers(in);
            String route = headers.start();
            int size = RedLocalProtocol.length(headers);
            if (phones.handle(socket,in,headers,size,address,peer,state)) return;
            if (size > RedLocalProtocol.MAX_BODY) {reply(socket,413,"{}");return;}
            if (route.equals("POST /unir HTTP/1.1") || route.equals("POST /pedido HTTP/1.1")) {
                if (!"application/json".equals(headers.fields().get("content-type")) || size == 0) {reply(socket,415,"{}");return;}
            } else if (size != 0) {reply(socket,400,"{}");return;}
            if (route.equals("POST /unir HTTP/1.1")) {
                if (!rules.limit("join:"+peer)) {reply(socket,429,"{}");return;}
                JSONObject join = new JSONObject(RedLocalProtocol.body(in,size,RedLocalProtocol.MAX_BODY));
                if (!account.equals(join.optString("cuenta"))) {reply(socket,403,"{}");return;}
                RedLocalProtocol.Device device = new RedLocalProtocol.Device(
                        RedLocalProtocol.identifier(join.optString("aparato")), cut(join.optString("nombre","Tablet"),60),
                        RedLocalProtocol.identifier(join.optString("persona")));
                String token = rules.join(peer, device, join.optString("codigo"));
                if (token == null) {reply(socket,403,"{}");return;}
                reply(socket,200,new JSONObject().put("token",token).put("cuenta",account).toString());
                RedLocalBridge.event(data("tablets").put("cuenta",account).put("cantidad",rules.tablets().length)
                        .put("tablets",tablets()).put("pedidos",receivedCount()));
                return;
            }
            RedLocalProtocol.Device device = rules.authenticate(headers.fields().get("authorization"));
            if (device == null) {reply(socket,401,"{}");return;}
            if (!rules.limit(device.id())) {reply(socket,429,"{}");return;}
            switch (route) {
                case "GET /ping HTTP/1.1": reply(socket,200,"{}"); break;
                case "GET /estado HTTP/1.1": reply(socket,200,state); break;
                case "POST /pedido HTTP/1.1":
                    JSONObject order = new JSONObject(RedLocalProtocol.body(in,size,RedLocalProtocol.MAX_BODY));
                    if (!account.equals(order.optString("cuenta"))) {reply(socket,403,"{}");return;}
                    String id = RedLocalProtocol.identifier(order.optString("id"));
                    order.put("persona",device.person());
                    int status = persist(id,order);
                    reply(socket,status,"{}");
                    if (status == 200) RedLocalBridge.event(data("pedido").put("cuenta",account).put("pedido",order));
                    break;
                default: reply(socket,404,"{}");
            }
        } catch (Exception ignored) { /* El emisor conserva el pedido si no recibe respuesta. */ }
    }

    private synchronized int persist(String id,JSONObject order) {
        SharedPreferences inbox = inbox(this);
        String key = account+":"+id;
        String saved = inbox.getString(key,null);
        if (saved != null) return saved.equals(order.toString()) ? 200 : 409;
        if (received.contains(id)) return 200;
        if (closed || !rules.open() || inbox.getAll().size() >= MAX_INBOX) return 503;
        if (!inbox.edit().putString(key,order.toString()).commit()) return 503;
        received.add(id);
        return 200;
    }

    private synchronized int receivedCount() {return received.size();}

    static SharedPreferences inbox(Context context) {
        return context.getSharedPreferences("red_local_pedidos",Context.MODE_PRIVATE);
    }

    static SharedPreferences reports(Context context) {
        return context.getSharedPreferences("red_local_resumenes",Context.MODE_PRIVATE);
    }

    static void reply(Socket socket,int code,String body) throws IOException {
        byte[] value = body.getBytes(StandardCharsets.UTF_8);
        String headers = "HTTP/1.1 "+code+" "+(code==200?"OK":"Error")+"\r\nContent-Type: application/json\r\n"
                + "Content-Length: "+value.length+"\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n";
        socket.getOutputStream().write(headers.getBytes(StandardCharsets.US_ASCII));
        socket.getOutputStream().write(value);
        socket.getOutputStream().flush();
    }

    private JSONArray tablets() throws JSONException {
        JSONArray result = new JSONArray();
        for (RedLocalProtocol.Device device : rules.tablets()) {
            result.put(new JSONObject().put("id",device.id()).put("nombre",device.name()));
        }
        return result;
    }

    @Override public void onDestroy() {
        close("automatica");
        super.onDestroy();
    }

    private void fail(String text) {
        try {RedLocalBridge.event(data("error").put("mensaje",text));} catch (JSONException ignored) {}
        close("automatica");
    }

    synchronized void close(String by) {
        if (closed) return;
        closed = true;
        instance = null;
        try {if (server != null) server.close();} catch (IOException ignored) {}
        if (hotspot != null) hotspot.close();
        serverThread.shutdownNow();
        if (phones != null) phones.close();
        connections.shutdownNow();
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        if (ready) {
            try {
                long end = Math.max(started,Math.min(System.currentTimeMillis(),started+RedLocalProtocol.DURATION));
                JSONObject report = new JSONObject().put("id",session).put("central",central)
                        .put("inicio",iso(started)).put("fin",iso(end)).put("abiertaPor",openedBy).put("cerradaPor",by)
                        .put("tablets",tablets()).put("pedidos",receivedCount())
                        .put("codigosUsados",rules.codesUsed).put("codigosRechazados",rules.codesRejected);
                reports(this).edit().putString(account+":"+session,report.toString()).commit();
                RedLocalBridge.event(data("cerrada").put("cuenta",account).put("resumen",report));
            } catch (JSONException ignored) {}
        }
        main.removeCallbacksAndMessages(null);
        stopSelf();
    }

    static JSONObject data(String type) throws JSONException {return new JSONObject().put("tipo",type);}
    static String cut(String str,int max) {return str.substring(0,Math.min(str.length(),max));}

    private static String iso(long millis) {
        SimpleDateFormat date = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",Locale.ROOT);
        date.setTimeZone(TimeZone.getTimeZone("UTC"));
        return date.format(new Date(millis));
    }
}
