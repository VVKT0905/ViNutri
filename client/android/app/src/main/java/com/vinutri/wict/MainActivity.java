package com.vinutri.wict;

import android.content.res.Configuration;
import android.os.Bundle;
import android.view.Window;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        applySystemBarColors();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        // Capacitor (SystemBars) đặt lại nền/kiểu thanh hệ thống khi đổi cấu hình -> áp lại màu thương hiệu.
        applySystemBarColors();
    }

    /**
     * Từ Android 15/16 (targetSdk >= 35) app luôn vẽ tràn viền và statusBarColor không còn tác dụng.
     * Capacitor đệm vùng thanh hệ thống bằng nền của decor view, nên ta đặt nền đó là dải navy #233F8C
     * ở trên (thanh trạng thái, icon trắng) + porcelain #F1F4F0 ở dưới (thanh điều hướng, icon tối).
     */
    private void applySystemBarColors() {
        Window window = getWindow();
        window.getDecorView().setBackgroundResource(R.drawable.window_background);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        controller.setAppearanceLightStatusBars(false);
        controller.setAppearanceLightNavigationBars(true);
    }
}
