package baf.officemanagement.app;

import android.Manifest;
import android.app.DownloadManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Office Management Android shell.
 *
 * The WebView cannot save blob: downloads by itself, so this activity
 * exposes a bridge, `window.OfficeMateDownloader`, to the web app:
 *
 *   saveBase64File(base64, filename, mimeType)
 *       Writes an exported file into the device's public Downloads folder
 *       through MediaStore, confirms with a toast, and posts a
 *       "Download complete" notification (tap to open the file).
 *
 *   getVersionCode()
 *       Returns the installed app's versionCode so the web app can compare
 *       it with the latest version published on the website.
 *
 *   downloadUpdate(apkUrl)
 *       Downloads the new APK with the system DownloadManager (progress
 *       shows in the notification bar) and opens the installer when the
 *       download finishes — in-app version updates.
 *
 *   setLauncherOffice(office)
 *       "155" switches the home-screen launcher name/icon to
 *       "155 UASU BAF" (activity-alias .Launcher155); anything else
 *       restores the generic "Office Management" identity.
 *
 *   getDistributionChannel()
 *       "play" for the Google Play build (Play updates the app itself,
 *       so the web app skips its own update prompt), "direct" otherwise.
 */
public class MainActivity extends BridgeActivity {

    // Set to true only for the Google Play (AAB) build. The Play build
    // also drops the REQUEST_INSTALL_PACKAGES permission from the
    // manifest — Play does not allow it for this kind of app, and Play
    // delivers updates automatically.
    private static final boolean PLAY_BUILD = false;

    private static final String CHANNEL_ID = "office_management_downloads";
    private static final String PREFS = "office_management_updater";
    private static final String KEY_UPDATE_DL_ID = "update_download_id";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new DownloaderBridge(), "OfficeMateDownloader");
            // No visible side scrollbar (CSS alone cannot hide the
            // Android WebView overlay scrollbar).
            getBridge().getWebView().setVerticalScrollBarEnabled(false);
            getBridge().getWebView().setHorizontalScrollBarEnabled(false);
            getBridge().getWebView().setScrollbarFadingEnabled(true);
        }
        requestStartupPermissions();
    }

    /**
     * Ask for the permissions the app needs right when it opens, so the
     * user can allow them once: "Install unknown apps" (needed for in-app
     * version updates) and notifications (needed to show downloads in the
     * notification bar). Once granted, nothing is asked again. The install
     * permission is a settings screen rather than a dialog, so it goes
     * first and alone; the notification dialog is asked on a later launch
     * or at the first download.
     */
    private void requestStartupPermissions() {
        if (
            !PLAY_BUILD &&
            Build.VERSION.SDK_INT >= 26 &&
            !getPackageManager().canRequestPackageInstalls()
        ) {
            showToast("Allow 'Install unknown apps' so Office Management can install its updates");
            try {
                Intent settings = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName())
                );
                settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(settings);
            } catch (Exception ignored) {
            }
            return;
        }
        if (
            Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) !=
                PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 7001);
        }
    }

    private void notifyDownloaded(String filename, Uri uri, String mimeType) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm == null) {
                return;
            }
            if (Build.VERSION.SDK_INT >= 26) {
                nm.createNotificationChannel(
                    new NotificationChannel(CHANNEL_ID, "Downloads", NotificationManager.IMPORTANCE_DEFAULT)
                );
            }
            if (
                Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) !=
                    PackageManager.PERMISSION_GRANTED
            ) {
                // Ask once; the toast still confirms this download, and
                // notifications appear from the next download onward.
                requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 7001);
                return;
            }
            Intent view = new Intent(Intent.ACTION_VIEW);
            view.setDataAndType(uri, mimeType);
            view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            PendingIntent pi = PendingIntent.getActivity(
                this,
                filename.hashCode(),
                view,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_download_done)
                .setContentTitle("Download complete")
                .setContentText(filename)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build();
            nm.notify(filename.hashCode(), notification);
        } catch (Exception ignored) {
        }
    }

    public class DownloaderBridge {

        @JavascriptInterface
        public void saveBase64File(String base64, String filename, String mimeType) {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                String mime =
                    mimeType != null && !mimeType.isEmpty()
                        ? mimeType
                        : "application/octet-stream";
                ContentResolver resolver = getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                values.put(MediaStore.Downloads.MIME_TYPE, mime);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    throw new IllegalStateException("Could not create the file");
                }
                OutputStream out = resolver.openOutputStream(uri);
                if (out == null) {
                    throw new IllegalStateException("Could not open the file");
                }
                out.write(bytes);
                out.close();
                showToast("Saved to Downloads: " + filename);
                notifyDownloaded(filename, uri, mime);
            } catch (Exception e) {
                showToast("Download failed: " + e.getMessage());
            }
        }

        /**
         * Share an exported file through the Android share sheet: decode
         * to cacheDir/shared/<filename>, hand out a FileProvider URI and
         * fire ACTION_SEND with a chooser. The WebView itself cannot
         * share files (navigator.share is unsupported there).
         */
        @JavascriptInterface
        public void shareFile(String base64, String filename, String mimeType) {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                String mime =
                    mimeType != null && !mimeType.isEmpty()
                        ? mimeType
                        : "application/octet-stream";
                String safeName =
                    filename == null || filename.trim().isEmpty()
                        ? "shared-file"
                        : filename.replaceAll("[\\\\/:*?\"<>|]", "_");
                File dir = new File(getCacheDir(), "shared");
                if (!dir.exists()) {
                    dir.mkdirs();
                }
                File file = new File(dir, safeName);
                FileOutputStream out = new FileOutputStream(file);
                out.write(bytes);
                out.close();
                Uri uri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    file
                );
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType(mime);
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.putExtra(Intent.EXTRA_SUBJECT, safeName);
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                Intent chooser = Intent.createChooser(send, "Share file");
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(chooser));
            } catch (Exception e) {
                showToast("Share failed: " + e.getMessage());
            }
        }

        @JavascriptInterface
        public int getVersionCode() {
            try {
                if (Build.VERSION.SDK_INT >= 28) {
                    return (int) getPackageManager()
                        .getPackageInfo(getPackageName(), 0)
                        .getLongVersionCode();
                }
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
            } catch (Exception e) {
                return 0;
            }
        }

        @JavascriptInterface
        public String getVersionName() {
            try {
                String name = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
                return name != null ? name : "";
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void setLauncherOffice(String office) {
            try {
                boolean is155 = office != null && office.trim().equals("155");
                PackageManager pm = getPackageManager();
                pm.setComponentEnabledSetting(
                    new ComponentName(getPackageName(), getPackageName() + ".Launcher155"),
                    is155
                        ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                        : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                    PackageManager.DONT_KILL_APP);
                pm.setComponentEnabledSetting(
                    new ComponentName(getPackageName(), getPackageName() + ".LauncherGeneric"),
                    is155
                        ? PackageManager.COMPONENT_ENABLED_STATE_DISABLED
                        : PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                    PackageManager.DONT_KILL_APP);
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public String getDistributionChannel() {
            return PLAY_BUILD ? "play" : "direct";
        }

        @JavascriptInterface
        public void downloadUpdate(String apkUrl) {
            if (PLAY_BUILD) {
                // Play Store build: updates arrive through Google Play.
                showToast("Updates are delivered by Google Play");
                return;
            }
            try {
                DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                if (dm == null) {
                    showToast("Download manager unavailable");
                    return;
                }
                DownloadManager.Request request = new DownloadManager.Request(Uri.parse(apkUrl));
                request.setTitle("Office Management update");
                request.setDescription("Downloading the new Office Management version");
                request.setMimeType("application/vnd.android.package-archive");
                request.setNotificationVisibility(
                    DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED
                );
                request.setDestinationInExternalPublicDir(
                    Environment.DIRECTORY_DOWNLOADS,
                    "OfficeManagement.apk"
                );
                long id = dm.enqueue(request);
                getSharedPreferences(PREFS, MODE_PRIVATE)
                    .edit()
                    .putLong(KEY_UPDATE_DL_ID, id)
                    .apply();
                showToast("Update downloading — see the notification bar");
            } catch (Exception e) {
                showToast("Update failed: " + e.getMessage());
            }
        }
    }

    private void showToast(final String message) {
        runOnUiThread(() -> Toast.makeText(MainActivity.this, message, Toast.LENGTH_LONG).show());
    }
}
