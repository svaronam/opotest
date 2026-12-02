package es.sergio.opotest;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;

import org.json.JSONObject;

import java.io.File;

/** Autoactualización: baja la APK de GitHub con DownloadManager y abre el instalador de Android. */
final class Updater {
    private static volatile String state = "nada", msg = "";
    private static volatile int pct = 0;
    private static volatile long current = -1;

    private Updater() { }

    static int versionCode(Context c) {
        try {
            PackageInfo p = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? (int) p.getLongVersionCode() : p.versionCode;
        } catch (Exception e) { return 0; }
    }

    static String versionName(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; }
        catch (Exception e) { return "?"; }
    }

    static String status() {
        try {
            return new JSONObject().put("state", state).put("pct", pct).put("msg", msg).toString();
        } catch (Exception e) { return "{}"; }
    }

    static String start(Activity a, String url) {
        // Android 8+: hay que permitir una vez «instalar apps desconocidas» para OpoTest
        if (!a.getPackageManager().canRequestPackageInstalls()) {
            try {
                a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + a.getPackageName())));
            } catch (Exception ignored) { }
            return "permiso";
        }
        if ("descargando".equals(state)) return "ok";
        state = "descargando"; pct = 0; msg = "";
        final DownloadManager dm = (DownloadManager) a.getSystemService(Context.DOWNLOAD_SERVICE);
        File dir = a.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        File f = new File(dir, "OpoTest-update.apk");
        if (f.exists()) f.delete();
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url))
                .setTitle("OpoTest")
                .setDescription("Descargando la versión nueva")
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                .setDestinationInExternalFilesDir(a, Environment.DIRECTORY_DOWNLOADS, "OpoTest-update.apk");
        try {
            current = dm.enqueue(r);
        } catch (Exception e) {
            state = "error"; msg = "No se pudo empezar la descarga: " + e.getMessage();
            return "ok";
        }
        final long id = current;
        new Thread(() -> watch(a, dm, id)).start();
        return "ok";
    }

    private static void watch(Activity a, DownloadManager dm, long id) {
        long t0 = System.currentTimeMillis();
        while (System.currentTimeMillis() - t0 < 15 * 60_000) {
            try { Thread.sleep(500); } catch (InterruptedException e) { return; }
            try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(id))) {
                if (c == null || !c.moveToFirst()) { state = "error"; msg = "Descarga cancelada"; return; }
                int st = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                long done = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                long total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                if (total > 0) pct = (int) (done * 100 / total);
                if (st == DownloadManager.STATUS_SUCCESSFUL) {
                    Uri apk = dm.getUriForDownloadedFile(id);
                    state = "instalando"; pct = 100;
                    a.runOnUiThread(() -> install(a, apk));
                    return;
                }
                if (st == DownloadManager.STATUS_FAILED) {
                    int why = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                    state = "error"; msg = "Falló la descarga (código " + why + "). ¿Hay internet en el móvil?";
                    return;
                }
            } catch (Exception e) {
                state = "error"; msg = e.getMessage() == null ? "Error en la descarga" : e.getMessage();
                return;
            }
        }
        state = "error"; msg = "La descarga tarda demasiado";
    }

    private static void install(Activity a, Uri apk) {
        if (apk == null) { state = "error"; msg = "No se encuentra la APK descargada"; return; }
        Intent i = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(apk, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            a.startActivity(i);
        } catch (Exception e) {
            state = "error"; msg = "No se pudo abrir el instalador: " + e.getMessage();
            return;
        }
        state = "nada";
    }
}
