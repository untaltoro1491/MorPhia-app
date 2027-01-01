package co.morphia3d.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

import java.io.IOException;
import java.util.Collections;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends Activity {
    /** Dominio reservado por Google para contenido local: nunca sale a internet. */
    private static final String HOST = "appassets.androidplatform.net";
    private static final int ASK_CAMERA = 1;

    private WebView web;
    private PermissionRequest waitingForCamera;
    private String insetsJs = "";

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).setAppearanceLightStatusBars(false);
        getWindow().setNavigationBarContrastEnforced(false);

        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.addJavascriptInterface(new NativeBridge(this, web), "MorphiaNative");

        FrameLayout root = new FrameLayout(this);
        root.addView(web);
        setContentView(root);

        // Barras del sistema -> variables CSS; teclado -> la página se encoge.
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, in) -> {
            Insets bars = in.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            int ime = in.getInsets(WindowInsetsCompat.Type.ime()).bottom;
            v.setPadding(bars.left, 0, bars.right, ime);
            float d = getResources().getDisplayMetrics().density;
            insetsJs = String.format(Locale.US,
                    "document.documentElement.style.setProperty('--top','%.1fpx');document.documentElement.style.setProperty('--bottom','%.1fpx')",
                    bars.top / d, ime > 0 ? 0f : bars.bottom / d);
            web.evaluateJavascript(insetsJs, null);
            return WindowInsetsCompat.CONSUMED;
        });

        web.loadUrl("https://" + HOST + "/index.html");
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.morphiaBack && morphiaBack())", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        // Cierra el escáner para no dejar la cámara encendida en segundo plano.
        web.evaluateJavascript("document.getElementById('modal-scanner').classList.contains('hidden')||closeScannerModal()", null);
    }

    @Override
    protected void onDestroy() {
        ((FrameLayout) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != ASK_CAMERA || waitingForCamera == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            waitingForCamera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else {
            waitingForCamera.deny();
        }
        waitingForCamera = null;
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            boolean camera = HOST.equals(request.getOrigin().getHost());
            for (String r : request.getResources()) camera &= PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r);
            if (!camera) {
                request.deny();
            } else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            } else {
                waitingForCamera = request;
                requestPermissions(new String[]{Manifest.permission.CAMERA}, ASK_CAMERA);
            }
        }
    }

    private class Client extends WebViewClient {
        private final Map<String, String> types = Map.of(
                "html", "text/html", "js", "text/javascript", "css", "text/css", "woff2", "font/woff2");

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!HOST.equals(uri.getHost())) return null;
            String path = String.valueOf(uri.getPath());
            String type = types.get(path.substring(path.lastIndexOf('.') + 1));
            try {
                if (type != null && !path.contains("..")) {
                    return new WebResourceResponse(type, "UTF-8", getAssets().open("www" + path));
                }
            } catch (IOException ignored) {
                // No existe: responde 404 abajo.
            }
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", Collections.emptyMap(), null);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (HOST.equals(request.getUrl().getHost())) return false;
            openOutside(request.getUrl().toString());
            return true;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            view.evaluateJavascript(insetsJs, null);
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            recreate();
            return true;
        }
    }

    /** Abre WhatsApp u otra página fuera de la app. Solo enlaces web. */
    void openOutside(String url) {
        Uri uri = Uri.parse(url);
        if (!"https".equals(uri.getScheme())) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (android.content.ActivityNotFoundException ignored) {
            // No hay navegador ni WhatsApp instalados.
        }
    }
}
