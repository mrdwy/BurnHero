package com.burnhero.app;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(HealthConnectPlugin.class);
        super.onCreate(savedInstanceState);
        handleShareIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareIntent(intent);
    }

    private void handleShareIntent(Intent intent) {
        boolean captured = SharedImageHolder.INSTANCE.captureIntent(this, intent);
        if (captured || SharedImageHolder.INSTANCE.hasPending()) {
            if (getBridge() != null) {
                PluginHandle handle = getBridge().getPlugin("HealthConnect");
                if (handle != null && handle.getInstance() instanceof HealthConnectPlugin) {
                    ((HealthConnectPlugin) handle.getInstance()).notifySharedImagesAvailable();
                }
            }
        }
    }
}
