package com.powerguard.app.data.realtime;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MutableLiveData;

import com.google.gson.Gson;
import com.powerguard.app.BuildConfig;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.UserRole;
import com.powerguard.app.ui.components.LiveStatusPill;

import org.json.JSONObject;

import java.net.URISyntaxException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import io.socket.client.IO;
import io.socket.client.Socket;

/**
 * Manages authenticated Socket.IO namespace connections (/consumer, /readings, /alerts,
 * /utility, /admin, /dashboard), automatic reconnection, and real-time event LiveData.
 */
public class SocketManager {

    private static volatile SocketManager instance;

    private final Gson gson = new Gson();
    private final List<Socket> activeSockets = new ArrayList<>();
    @Nullable
    private Socket readingsSocket;

    private final MutableLiveData<LiveStatusPill.ConnectionState> connectionState =
            new MutableLiveData<>(LiveStatusPill.ConnectionState.DISCONNECTED);
    private final MutableLiveData<ConsumerModels.MeterReading> liveReading = new MutableLiveData<>();
    private final MutableLiveData<ConsumerModels.AlertItem> liveAlert = new MutableLiveData<>();

    private SocketManager() {}

    public static SocketManager getInstance() {
        if (instance == null) {
            synchronized (SocketManager.class) {
                if (instance == null) {
                    instance = new SocketManager();
                }
            }
        }
        return instance;
    }

    public LiveData<LiveStatusPill.ConnectionState> getConnectionState() {
        return connectionState;
    }

    public LiveData<ConsumerModels.MeterReading> getLiveReading() {
        return liveReading;
    }

    public LiveData<ConsumerModels.AlertItem> getLiveAlert() {
        return liveAlert;
    }

    public synchronized void connect(@NonNull String accessToken, @NonNull UserRole role) {
        disconnect();
        connectionState.postValue(LiveStatusPill.ConnectionState.RECONNECTING);

        IO.Options options = buildOptions(accessToken);
        List<String> namespaces = new ArrayList<>();
        namespaces.add("/readings");
        namespaces.add("/alerts");
        namespaces.add("/dashboard");
        if (role == UserRole.CONSUMER) {
            namespaces.add("/consumer");
        } else if (role == UserRole.UTILITY_OFFICER) {
            namespaces.add("/utility");
        } else if (role == UserRole.ADMIN) {
            namespaces.add("/admin");
            namespaces.add("/utility");
        }

        for (String ns : namespaces) {
            try {
                Socket socket = IO.socket(BuildConfig.WS_URL + ns, options);
                attachListeners(ns, socket);
                socket.connect();
                activeSockets.add(socket);
                if ("/readings".equals(ns)) {
                    readingsSocket = socket;
                }
            } catch (URISyntaxException ignored) {
                // Invalid WS_URL configured
            }
        }
    }

    public void subscribeMeter(@NonNull String meterId) {
        if (readingsSocket != null && readingsSocket.connected()) {
            readingsSocket.emit("subscribe:meter", meterId);
        }
    }

    public void unsubscribeMeter(@NonNull String meterId) {
        if (readingsSocket != null && readingsSocket.connected()) {
            readingsSocket.emit("unsubscribe:meter", meterId);
        }
    }

    public synchronized void disconnect() {
        for (Socket s : activeSockets) {
            s.off();
            s.disconnect();
        }
        activeSockets.clear();
        readingsSocket = null;
        connectionState.postValue(LiveStatusPill.ConnectionState.DISCONNECTED);
    }

    private IO.Options buildOptions(@NonNull String accessToken) {
        IO.Options options = new IO.Options();
        options.auth = Collections.singletonMap("token", accessToken);
        options.transports = new String[]{"websocket", "polling"};
        options.reconnection = true;
        options.reconnectionAttempts = Integer.MAX_VALUE;
        options.reconnectionDelay = 1500;
        options.reconnectionDelayMax = 15000;
        options.timeout = 10000;
        return options;
    }

    private void attachListeners(@NonNull String ns, @NonNull Socket socket) {
        socket.on(Socket.EVENT_CONNECT, args ->
                connectionState.postValue(LiveStatusPill.ConnectionState.CONNECTED));

        socket.on(Socket.EVENT_DISCONNECT, args ->
                connectionState.postValue(LiveStatusPill.ConnectionState.DISCONNECTED));

        socket.on("reconnect_attempt", args ->
                connectionState.postValue(LiveStatusPill.ConnectionState.RECONNECTING));

        socket.on(Socket.EVENT_CONNECT_ERROR, args ->
                connectionState.postValue(LiveStatusPill.ConnectionState.RECONNECTING));

        if ("/readings".equals(ns) || "/consumer".equals(ns)) {
            socket.on("meter:new-reading", args -> {
                if (args != null && args.length > 0 && args[0] != null) {
                    try {
                        ConsumerModels.MeterReading reading = gson.fromJson(
                                args[0] instanceof JSONObject ? args[0].toString() : String.valueOf(args[0]),
                                ConsumerModels.MeterReading.class
                        );
                        if (reading != null) {
                            liveReading.postValue(reading);
                        }
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        if ("/alerts".equals(ns) || "/consumer".equals(ns)) {
            socket.on("alert:new", args -> {
                if (args != null && args.length > 0 && args[0] != null) {
                    try {
                        ConsumerModels.AlertItem alert = gson.fromJson(
                                args[0] instanceof JSONObject ? args[0].toString() : String.valueOf(args[0]),
                                ConsumerModels.AlertItem.class
                        );
                        if (alert != null) {
                            liveAlert.postValue(alert);
                        }
                    } catch (Exception ignored) {
                    }
                }
            });
        }
    }
}
