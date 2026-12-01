package com.powerguard.app;

import static org.junit.Assert.assertEquals;

import androidx.arch.core.executor.testing.InstantTaskExecutorRule;

import com.powerguard.app.data.realtime.SocketManager;
import com.powerguard.app.ui.components.LiveStatusPill;

import org.junit.Rule;
import org.junit.Test;

public class SocketManagerTest {

    @Rule
    public final InstantTaskExecutorRule instantRule = new InstantTaskExecutorRule();

    @Test
    public void defaultsToDisconnectedAndDisconnectsCleanly() {
        SocketManager manager = SocketManager.getInstance();
        manager.disconnect();
        assertEquals(LiveStatusPill.ConnectionState.DISCONNECTED, manager.getConnectionState().getValue());
    }
}
