package com.munchkin.companion;

import android.util.Base64;
import android.view.Window;
import android.view.WindowManager;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Локальный WebSocket-сервер хоста для LAN-партий. Реализует RFC 6455 на чистой
 * Java-библиотеке: никаких дополнительных Gradle/Maven-зависимостей.
 */
@CapacitorPlugin(name = "LanServer")
public class LanServerPlugin extends Plugin {
    private static final String WEBSOCKET_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private static final int DEFAULT_PORT = 8787;
    private static final int MAX_HEADER_BYTES = 8192;
    private static final int MAX_PAYLOAD_BYTES = 8 * 1024 * 1024;
    private static final int MAX_OUTBOUND_QUEUE = 256;

    private static final int OPCODE_TEXT = 0x1;
    private static final int OPCODE_CLOSE = 0x8;
    private static final int OPCODE_PING = 0x9;
    private static final int OPCODE_PONG = 0xA;

    private static final Object INVITE_LOCK = new Object();
    private static volatile String pendingInviteUrl;
    private static volatile LanServerPlugin activeInstance;

    private final ConcurrentHashMap<String, ClientConn> clients = new ConcurrentHashMap<>();
    private final Object lifecycleLock = new Object();
    private ServerSocket serverSocket;
    private volatile Thread acceptThread;

    public LanServerPlugin() {
        activeInstance = this;
    }

    /** Вызывается из Activity на холодном старте и через onNewIntent. */
    public static void deliverInviteUrl(String url) {
        if (url == null || url.trim().isEmpty()) return;
        synchronized (INVITE_LOCK) {
            pendingInviteUrl = url;
        }
        LanServerPlugin instance = activeInstance;
        if (instance != null) {
            JSObject data = new JSObject();
            data.put("url", url);
            instance.notifyListeners("inviteUrl", data);
        }
    }

    /** Системная кнопка Back: решение принимает JavaScript-слой приложения. */
    public static void dispatchHardwareBack() {
        LanServerPlugin instance = activeInstance;
        if (instance != null) {
            instance.notifyListeners("hardwareBack", new JSObject());
        }
    }

    @PluginMethod
    public void consumePendingInviteUrl(PluginCall call) {
        String url;
        synchronized (INVITE_LOCK) {
            url = pendingInviteUrl;
            pendingInviteUrl = null;
        }
        JSObject result = new JSObject();
        result.put("url", url == null ? "" : url);
        call.resolve(result);
    }

    @PluginMethod
    public void setKeepScreenOn(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            if (window == null) return;
            if (enabled) {
                window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void minimizeApp(PluginCall call) {
        getActivity().runOnUiThread(() -> getActivity().moveTaskToBack(true));
        call.resolve();
    }

    @PluginMethod
    public void start(PluginCall call) {
        Integer requestedPort = call.getInt("port", DEFAULT_PORT);
        if (requestedPort == null || requestedPort < 1 || requestedPort > 65535) {
            call.reject("Некорректный порт LAN-сервера");
            return;
        }

        stopServer();
        try {
            ServerSocket socket = new ServerSocket();
            socket.setReuseAddress(true);
            socket.bind(new InetSocketAddress(requestedPort));

            synchronized (lifecycleLock) {
                serverSocket = socket;
            }

            Thread thread = new Thread(() -> acceptLoop(socket), "lan-server-accept");
            thread.setDaemon(true);
            synchronized (lifecycleLock) {
                acceptThread = thread;
            }
            thread.start();

            List<String> ips = collectLocalIPv4();
            String primaryIp = ips.isEmpty() ? "127.0.0.1" : ips.get(0);
            int actualPort = socket.getLocalPort();

            JSObject result = new JSObject();
            result.put("port", actualPort);
            result.put("ips", new JSArray(ips));
            result.put("endpoint", "ws://" + primaryIp + ":" + actualPort);
            call.resolve(result);
        } catch (IOException error) {
            emitError("Не удалось запустить LAN-сервер: " + error.getMessage());
            call.reject("Не удалось запустить LAN-сервер", error);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        stopServer();
        call.resolve();
    }

    @PluginMethod
    public void sendTo(PluginCall call) {
        String peerId = call.getString("peerId");
        String payload = call.getString("payload");
        if (peerId == null || payload == null) {
            call.reject("Для sendTo нужны peerId и payload");
            return;
        }
        ClientConn conn = clients.get(peerId);
        if (conn == null || conn.closed.get()) {
            call.reject("Пир не найден", "PEER_NOT_FOUND");
            return;
        }
        if (!enqueueFrame(conn, OPCODE_TEXT, payload.getBytes(StandardCharsets.UTF_8))) {
            emitError("Ошибка отправки пиру: соединение переполнено или закрыто");
            conn.close();
            call.reject("Ошибка отправки пиру", "PEER_NOT_FOUND");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void broadcast(PluginCall call) {
        String payload = call.getString("payload");
        if (payload == null) {
            call.reject("Для broadcast нужен payload");
            return;
        }
        byte[] data = payload.getBytes(StandardCharsets.UTF_8);
        for (ClientConn conn : new ArrayList<>(clients.values())) {
            if (conn.closed.get()) continue;
            try {
                if (!enqueueFrame(conn, OPCODE_TEXT, data)) {
                    emitError("Ошибка рассылки пиру: соединение переполнено или закрыто");
                    conn.close();
                }
            } catch (RuntimeException error) {
                emitError("Ошибка рассылки пиру: " + error.getMessage());
                conn.close();
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        String peerId = call.getString("peerId");
        if (peerId == null) {
            call.reject("Для disconnect нужен peerId");
            return;
        }
        ClientConn conn = clients.get(peerId);
        if (conn != null) {
            // Сначала отдаём уже поставленные в очередь кадры (например, error),
            // затем закрываем соединение после кадра CLOSE.
            if (!enqueueFrame(conn, OPCODE_CLOSE, new byte[0], true)) conn.close();
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) activeInstance = null;
        stopServer();
        super.handleOnDestroy();
    }

    private void stopServer() {
        ServerSocket socket;
        Thread thread;
        synchronized (lifecycleLock) {
            socket = serverSocket;
            thread = acceptThread;
            serverSocket = null;
            acceptThread = null;
        }
        if (socket != null) {
            try {
                socket.close();
            } catch (IOException ignored) {
                // Socket уже закрыт.
            }
        }
        if (thread != null) thread.interrupt();
        List<ClientConn> remaining = new ArrayList<>(clients.values());
        // Даём writer-потокам реально записать и сбросить в сокеты уже
        // поставленные кадры (например, roomClosed), прежде чем закрывать
        // соединения. Ограничено коротким таймаутом, чтобы не зависнуть.
        long deadline = System.currentTimeMillis() + 500L;
        while (System.currentTimeMillis() < deadline) {
            boolean drained = true;
            for (ClientConn conn : remaining) {
                if (!conn.closed.get() && conn.pending.get() > 0) {
                    drained = false;
                    break;
                }
            }
            if (drained) break;
            try {
                Thread.sleep(10L);
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        for (ClientConn conn : remaining) conn.close();
        clients.clear();
    }

    private void acceptLoop(ServerSocket socket) {
        while (!socket.isClosed() && !Thread.currentThread().isInterrupted()) {
            try {
                Socket client = socket.accept();
                client.setTcpNoDelay(true);
                try {
                    if (!handshake(client)) {
                        client.close();
                        continue;
                    }
                    ClientConn conn = new ClientConn(client);
                    clients.put(conn.peerId, conn);
                    conn.startWriter();
                    JSObject data = new JSObject();
                    data.put("peerId", conn.peerId);
                    notifyListeners("peerConnect", data);

                    Thread reader = new Thread(() -> readLoop(conn), "lan-client-" + conn.peerId);
                    reader.setDaemon(true);
                    conn.reader = reader;
                    reader.start();
                } catch (IOException error) {
                    try {
                        client.close();
                    } catch (IOException ignored) {
                        // Клиент уже недоступен.
                    }
                    emitError("Ошибка WebSocket handshake: " + error.getMessage());
                }
            } catch (SocketException error) {
                if (!socket.isClosed()) emitError("Ошибка accept: " + error.getMessage());
                break;
            } catch (IOException error) {
                if (!socket.isClosed()) emitError("Ошибка accept: " + error.getMessage());
            }
        }
    }

    private boolean handshake(Socket socket) throws IOException {
        socket.setSoTimeout(5000);
        ByteArrayOutputStream headers = new ByteArrayOutputStream();
        byte[] one = new byte[1];
        while (headers.size() < MAX_HEADER_BYTES) {
            if (socket.getInputStream().read(one) == -1) return false;
            headers.write(one[0]);
            if (endsWithAscii(headers.toByteArray(), "\r\n\r\n")) break;
        }
        if (headers.size() >= MAX_HEADER_BYTES || !endsWithAscii(headers.toByteArray(), "\r\n\r\n")) {
            return false;
        }

        String text = new String(headers.toByteArray(), StandardCharsets.ISO_8859_1);
        String key = null;
        for (String line : text.split("\r\n")) {
            int colon = line.indexOf(':');
            if (colon > 0 && line.substring(0, colon).trim().equalsIgnoreCase("Sec-WebSocket-Key")) {
                key = line.substring(colon + 1).trim();
            }
        }
        if (key == null || key.isEmpty()) return false;

        String accept;
        try {
            MessageDigest sha1 = MessageDigest.getInstance("SHA-1");
            byte[] digest = sha1.digest((key + WEBSOCKET_GUID).getBytes(StandardCharsets.US_ASCII));
            accept = Base64.encodeToString(digest, Base64.NO_WRAP);
        } catch (NoSuchAlgorithmException error) {
            throw new IOException("SHA-1 недоступен на устройстве", error);
        }

        String response = "HTTP/1.1 101 Switching Protocols\r\n"
            + "Upgrade: websocket\r\n"
            + "Connection: Upgrade\r\n"
            + "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
        OutputStream out = socket.getOutputStream();
        out.write(response.getBytes(StandardCharsets.US_ASCII));
        out.flush();
        socket.setSoTimeout(0);
        return true;
    }

    private void readLoop(ClientConn conn) {
        try {
            while (!conn.closed.get()) {
                Frame frame = readFrame(conn.in);
                if (frame == null) break;

                if (frame.opcode == OPCODE_CLOSE) {
                    enqueueFrame(conn, OPCODE_CLOSE, new byte[0], true);
                    break;
                }
                if (frame.opcode == OPCODE_PING) {
                    if (!enqueueFrame(conn, OPCODE_PONG, frame.payload)) break;
                    continue;
                }
                if (frame.opcode == OPCODE_PONG || frame.opcode != OPCODE_TEXT) continue;

                JSObject data = new JSObject();
                data.put("peerId", conn.peerId);
                data.put("payload", new String(frame.payload, StandardCharsets.UTF_8));
                notifyListeners("peerMessage", data);
            }
        } catch (IOException error) {
            if (!conn.closed.get()) emitError("Ошибка чтения клиента: " + error.getMessage());
        } finally {
            conn.close();
        }
    }

    private Frame readFrame(InputStream in) throws IOException {
        int first = in.read();
        if (first == -1) return null;
        int second = in.read();
        if (second == -1) return null;

        int opcode = first & 0x0F;
        boolean masked = (second & 0x80) != 0;
        long length = second & 0x7F;
        if (length == 126) {
            byte[] bytes = readFully(in, 2);
            length = ((bytes[0] & 0xFF) << 8) | (bytes[1] & 0xFF);
        } else if (length == 127) {
            byte[] bytes = readFully(in, 8);
            length = 0;
            for (byte value : bytes) length = (length << 8) | (value & 0xFF);
        }
        if (length > MAX_PAYLOAD_BYTES) throw new IOException("Слишком большой WebSocket-фрейм");

        byte[] mask = masked ? readFully(in, 4) : null;
        byte[] payload = readFully(in, (int) length);
        if (masked) {
            for (int i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
        }
        return new Frame(opcode, payload);
    }

    private byte[] readFully(InputStream in, int size) throws IOException {
        byte[] buffer = new byte[size];
        int offset = 0;
        while (offset < size) {
            int read = in.read(buffer, offset, size - offset);
            if (read == -1) throw new EOFException();
            offset += read;
        }
        return buffer;
    }

    private boolean enqueueFrame(ClientConn conn, int opcode, byte[] payload) {
        return enqueueFrame(conn, opcode, payload, false);
    }

    /**
     * Кадры пишутся в отдельном потоке на каждого клиента. Медленный или мёртвый
     * сокет не блокирует вызывающий поток и не задерживает рассылку остальным.
     */
    private boolean enqueueFrame(ClientConn conn, int opcode, byte[] payload, boolean closeAfter) {
        if (conn.closed.get()) return false;
        conn.pending.incrementAndGet();
        if (!conn.outgoing.offer(new OutboundFrame(opcode, payload, closeAfter))) {
            conn.pending.decrementAndGet();
            return false;
        }
        return true;
    }

    private void writerLoop(ClientConn conn) {
        try {
            while (!conn.closed.get()) {
                OutboundFrame frame = conn.outgoing.take();
                try {
                    writeFrame(conn, frame.opcode, frame.payload);
                } finally {
                    conn.pending.decrementAndGet();
                }
                if (frame.closeAfter) break;
            }
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
        } catch (IOException error) {
            if (!conn.closed.get()) emitError("Ошибка отправки пиру: " + error.getMessage());
        } catch (RuntimeException error) {
            if (!conn.closed.get()) emitError("Ошибка отправки пиру: " + error.getMessage());
        } finally {
            conn.close();
        }
    }

    private void writeFrame(ClientConn conn, int opcode, byte[] payload) throws IOException {
        ByteArrayOutputStream frame = new ByteArrayOutputStream();
        frame.write(0x80 | opcode);
        int length = payload.length;
        if (length < 126) {
            frame.write(length);
        } else if (length <= 0xFFFF) {
            frame.write(126);
            frame.write((length >>> 8) & 0xFF);
            frame.write(length & 0xFF);
        } else {
            frame.write(127);
            for (int i = 7; i >= 0; i--) frame.write((int) ((length >>> (8 * i)) & 0xFF));
        }
        frame.write(payload, 0, payload.length);
        synchronized (conn.out) {
            conn.out.write(frame.toByteArray());
            conn.out.flush();
        }
    }

    private boolean endsWithAscii(byte[] bytes, String marker) {
        byte[] suffix = marker.getBytes(StandardCharsets.US_ASCII);
        if (bytes.length < suffix.length) return false;
        int offset = bytes.length - suffix.length;
        for (int i = 0; i < suffix.length; i++) {
            if (bytes[offset + i] != suffix[i]) return false;
        }
        return true;
    }

    /** Приоритет: Wi-Fi / hotspot и приватные сети, затем остальные интерфейсы. */
    private List<String> collectLocalIPv4() {
        Set<String> preferred = new LinkedHashSet<>();
        Set<String> other = new LinkedHashSet<>();
        try {
            Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            if (interfaces != null) {
                while (interfaces.hasMoreElements()) {
                    NetworkInterface networkInterface = interfaces.nextElement();
                    if (networkInterface == null || !networkInterface.isUp()) continue;
                    String name = networkInterface.getName() == null
                        ? ""
                        : networkInterface.getName().toLowerCase(Locale.US);
                    boolean lanInterface = name.startsWith("wlan")
                        || name.startsWith("ap")
                        || name.startsWith("swlan");

                    Enumeration<InetAddress> addresses = networkInterface.getInetAddresses();
                    while (addresses.hasMoreElements()) {
                        InetAddress address = addresses.nextElement();
                        if (!(address instanceof Inet4Address) || address.isLoopbackAddress()) continue;
                        String ip = address.getHostAddress();
                        if (lanInterface || isPrivateIPv4(ip)) preferred.add(ip);
                        else other.add(ip);
                    }
                }
            }
        } catch (SocketException error) {
            emitError("Не удалось определить локальный IPv4: " + error.getMessage());
        }

        List<String> result = new ArrayList<>(preferred);
        for (String ip : other) {
            if (!result.contains(ip)) result.add(ip);
        }
        return result;
    }

    private boolean isPrivateIPv4(String ip) {
        if (ip.startsWith("10.") || ip.startsWith("192.168.")) return true;
        if (!ip.startsWith("172.")) return false;
        int secondDot = ip.indexOf('.', 4);
        if (secondDot < 0) return false;
        try {
            int second = Integer.parseInt(ip.substring(4, secondDot));
            return second >= 16 && second <= 31;
        } catch (NumberFormatException ignored) {
            return false;
        }
    }

    private void emitError(String message) {
        JSObject data = new JSObject();
        data.put("message", message);
        notifyListeners("serverError", data, true);
    }

    private static final class Frame {
        final int opcode;
        final byte[] payload;

        Frame(int opcode, byte[] payload) {
            this.opcode = opcode;
            this.payload = payload;
        }
    }

    private static final class OutboundFrame {
        final int opcode;
        final byte[] payload;
        final boolean closeAfter;

        OutboundFrame(int opcode, byte[] payload, boolean closeAfter) {
            this.opcode = opcode;
            this.payload = payload;
            this.closeAfter = closeAfter;
        }
    }

    private final class ClientConn {
        final String peerId;
        final Socket socket;
        final InputStream in;
        final OutputStream out;
        final LinkedBlockingQueue<OutboundFrame> outgoing =
            new LinkedBlockingQueue<>(MAX_OUTBOUND_QUEUE);
        final AtomicInteger pending = new AtomicInteger(0);
        final AtomicBoolean closed = new AtomicBoolean(false);
        volatile Thread reader;
        volatile Thread writer;

        ClientConn(Socket socket) throws IOException {
            this.peerId = UUID.randomUUID().toString();
            this.socket = socket;
            this.in = socket.getInputStream();
            this.out = socket.getOutputStream();
        }

        void startWriter() {
            Thread thread = new Thread(() -> LanServerPlugin.this.writerLoop(this), "lan-writer-" + peerId);
            thread.setDaemon(true);
            writer = thread;
            thread.start();
        }

        void close() {
            if (!closed.compareAndSet(false, true)) return;
            clients.remove(peerId);
            while (outgoing.poll() != null) {
                pending.decrementAndGet();
            }
            Thread writerThread = writer;
            if (writerThread != null && writerThread != Thread.currentThread()) {
                writerThread.interrupt();
            }
            try {
                socket.close();
            } catch (IOException ignored) {
                // Сокет уже закрыт.
            }
            JSObject data = new JSObject();
            data.put("peerId", peerId);
            notifyListeners("peerDisconnect", data);
        }
    }
}
