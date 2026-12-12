package com.utpartsmobile.rps27;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.MediaStore;
import androidx.core.content.FileProvider;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.File;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private boolean pendingCameraCapture = false;
    private Uri pendingCameraUri;
    private File pendingCameraPhotoFile;
    private static final int FILE_CHOOSER_REQUEST = 1001;
    private static final String LIVE_URL = "https://hendri241083-prog.github.io/RPS27/";
    private static final String VERSION_URL = LIVE_URL + "version.json";
    private static final String PREFS = "ut_parts_mobile";
    private static final String PREF_WEB_VERSION = "web_version";
    private boolean usingLocalFallback = false;
    private boolean versionCheckStarted = false;
    private final ExecutorService versionExecutor = Executors.newSingleThreadExecutor();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setSupportMultipleWindows(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (!usingLocalFallback && !versionCheckStarted
                        && url != null && url.startsWith(LIVE_URL)) {
                    versionCheckStarted = true;
                    checkWebVersion();
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request,
                    WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request.isForMainFrame() && !usingLocalFallback) {
                    usingLocalFallback = true;
                    view.loadUrl("file:///android_asset/index.html");
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    if (params.isCaptureEnabled()) {
                        Intent cameraIntent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        if (cameraIntent.resolveActivity(getPackageManager()) != null) {
                            pendingCameraPhotoFile = new File(getCacheDir(),
                                    "bast_camera_" + System.currentTimeMillis() + ".jpg");
                            pendingCameraUri = FileProvider.getUriForFile(MainActivity.this,
                                    getPackageName() + ".fileprovider", pendingCameraPhotoFile);
                            pendingCameraCapture = true;
                            cameraIntent.putExtra(MediaStore.EXTRA_OUTPUT, pendingCameraUri);
                            cameraIntent.setClipData(ClipData.newUri(
                                    getContentResolver(), "BAST Camera", pendingCameraUri));
                            cameraIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                                    | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                            cameraIntent.putExtra("android.intent.extras.CAMERA_FACING", 0);
                            cameraIntent.putExtra("android.intent.extras.LENS_FACING_BACK", 1);
                            cameraIntent.putExtra("android.intent.extra.USE_FRONT_CAMERA", false);
                            startActivityForResult(cameraIntent, FILE_CHOOSER_REQUEST);
                            return true;
                        }
                    }
                    pendingCameraCapture = false;
                    Intent intent = params.createIntent();
                    startActivityForResult(intent, FILE_CHOOSER_REQUEST);
                    return true;
                } catch (ActivityNotFoundException ex) {
                    pendingCameraCapture = false;
                    fileCallback = null;
                    return false;
                }
            }
        });

        if (savedInstanceState == null) {
            webView.loadUrl(LIVE_URL + "?v=" + System.currentTimeMillis());
        } else {
            webView.restoreState(savedInstanceState);
        }
    }

    private void checkWebVersion() {
        versionExecutor.execute(() -> {
            HttpURLConnection connection = null;
            try {
                URL url = new URL(VERSION_URL + "?t=" + System.currentTimeMillis());
                connection = (HttpURLConnection) url.openConnection();
                connection.setRequestMethod("GET");
                connection.setConnectTimeout(7000);
                connection.setReadTimeout(7000);
                connection.setUseCaches(false);

                if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) return;

                StringBuilder response = new StringBuilder();
                try (InputStream input = connection.getInputStream();
                     BufferedReader reader = new BufferedReader(new InputStreamReader(input))) {
                    String line;
                    while ((line = reader.readLine()) != null) response.append(line);
                }

                String latestVersion = new JSONObject(response.toString()).optString("version", "");
                if (latestVersion.trim().isEmpty()) return;

                SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
                String previousVersion = prefs.getString(PREF_WEB_VERSION, "");

                if (previousVersion.isEmpty()) {
                    prefs.edit().putString(PREF_WEB_VERSION, latestVersion).apply();
                    return;
                }

                if (!previousVersion.equals(latestVersion)) {
                    prefs.edit().putString(PREF_WEB_VERSION, latestVersion).apply();
                    runOnUiThread(() -> {
                        if (isFinishing() || isDestroyed()) return;
                        new AlertDialog.Builder(MainActivity.this)
                                .setTitle("UT PARTS MOBILE diperbarui")
                                .setMessage("Versi terbaru aplikasi sudah dimuat.\n\nVersi: " + latestVersion)
                                .setPositiveButton("Muat ulang", (dialog, which) -> {
                                    if (webView != null) {
                                        webView.loadUrl(LIVE_URL + "?v=" + System.currentTimeMillis());
                                    }
                                })
                                .setNegativeButton("Tutup", null)
                                .show();
                    });
                }
            } catch (Exception ignored) {
                // Version check is optional; the app remains usable if the service is unavailable.
            } finally {
                if (connection != null) connection.disconnect();
            }
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQUEST && fileCallback != null) {
            if (pendingCameraCapture) {
                pendingCameraCapture = false;
                Uri[] results = null;
                if (resultCode == RESULT_OK && pendingCameraUri != null
                        && pendingCameraPhotoFile != null && pendingCameraPhotoFile.exists()
                        && pendingCameraPhotoFile.length() > 0) {
                    results = new Uri[]{pendingCameraUri};
                } else if (pendingCameraPhotoFile != null) {
                    pendingCameraPhotoFile.delete();
                }
                fileCallback.onReceiveValue(results);
                pendingCameraUri = null;
                pendingCameraPhotoFile = null;
            } else {
                Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
                fileCallback.onReceiveValue(results);
            }
            fileCallback = null;
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    private boolean backHandling = false;

    @Override
    public void onBackPressed() {
        if (webView == null || backHandling) return;

        backHandling = true;
        // Biarkan aplikasi web menangani panel, popup, dan navigasi internal terlebih dahulu.
        webView.evaluateJavascript(
                "(function() {" +
                "  var imageModal = document.getElementById('imagePreviewModal');" +
                "  if (imageModal && imageModal.classList.contains('active')) {" +
                "    if (typeof closeImagePreview === 'function') closeImagePreview();" +
                "    return 'handled';" +
                "  }" +
                "  var confirmModal = document.getElementById('appConfirm');" +
                "  if (confirmModal && confirmModal.classList.contains('show')) {" +
                "    if (typeof closeAppConfirm === 'function') closeAppConfirm();" +
                "    return 'handled';" +
                "  }" +
                "  var notificationPanel = document.getElementById('rpsNotificationPanel');" +
                "  if (notificationPanel && !notificationPanel.classList.contains('hidden')) {" +
                "    if (typeof closeRpsNotifications === 'function') closeRpsNotifications();" +
                "    return 'handled';" +
                "  }" +
                "  var dashboard = document.getElementById('dashboardPage');" +
                "  if (dashboard && !dashboard.classList.contains('hidden')) {" +
                "    if (dashboard.classList.contains('dashboard-subpage')) {" +
                "      if (typeof backToDashboard === 'function') backToDashboard();" +
                "      return 'handled';" +
                "    }" +
                "    return 'exit';" +
                "  }" +
                "  var register = document.getElementById('registerPage');" +
                "  var waiting = document.getElementById('waitingPage');" +
                "  if ((register && !register.classList.contains('hidden')) ||" +
                "      (waiting && !waiting.classList.contains('hidden'))) {" +
                "    if (typeof showPage === 'function') showPage('loginPage');" +
                "    return 'handled';" +
                "  }" +
                "  return 'exit';" +
                "})()",
                value -> {
                    backHandling = false;
                    if (isFinishing() || isDestroyed()) return;

                    if (value != null && value.contains("handled")) return;

                    if (webView != null && webView.canGoBack()) {
                        webView.goBack();
                    } else {
                        showExitConfirmation();
                    }
                }
        );
    }

    private void showExitConfirmation() {
        new AlertDialog.Builder(this)
                .setTitle("Keluar dari RPS27?")
                .setMessage("Apakah Anda yakin ingin keluar dari aplikasi?")
                .setNegativeButton("BATAL", (dialog, which) -> dialog.dismiss())
                .setPositiveButton("KELUAR", (dialog, which) -> finish())
                .show();
    }

    @Override
    protected void onDestroy() {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        versionExecutor.shutdownNow();
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
