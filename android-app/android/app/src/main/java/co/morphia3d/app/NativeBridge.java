package co.morphia3d.app;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.webkit.JavascriptInterface;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/** Funciones del celular que usa liquid.js como window.MorphiaNative. */
class NativeBridge {
    private static final String TAG = "MorPhia";
    private final MainActivity activity;
    private final View view;

    NativeBridge(MainActivity activity, View view) {
        this.activity = activity;
        this.view = view;
    }

    private static String clean(String name) {
        return name.replaceAll("[^\\p{L}\\p{N}._ -]", "_");
    }

    @JavascriptInterface
    public void haptic() {
        view.post(() -> view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP));
    }

    @JavascriptInterface
    public void openUrl(String url) {
        activity.runOnUiThread(() -> activity.openOutside(url));
    }

    /** Guarda en la carpeta Descargas del celular. */
    @JavascriptInterface
    public boolean saveFile(String name, String mime, String base64) {
        ContentResolver resolver = activity.getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.Downloads.DISPLAY_NAME, clean(name));
        v.put(MediaStore.Downloads.MIME_TYPE, mime.isEmpty() ? "application/octet-stream" : mime);
        v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/MorPhia 3D");
        v.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri uri = null;
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) return false;
            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) throw new IOException("sin salida");
                out.write(data);
            }
            v.clear();
            v.put(MediaStore.Downloads.IS_PENDING, 0);
            resolver.update(uri, v, null, null);
            return true;
        } catch (IOException | RuntimeException e) {
            Log.w(TAG, "saveFile", e);
            if (uri != null) resolver.delete(uri, null, null);
            return false;
        }
    }

    /** Abre el menú Compartir con el archivo y el mensaje. */
    @JavascriptInterface
    public boolean shareFile(String name, String mime, String base64, String text) {
        File dir = new File(activity.getCacheDir(), "shared");
        try {
            File[] old = dir.listFiles();
            if (old != null) for (File f : old) f.delete();
            if (!dir.isDirectory() && !dir.mkdirs()) return false;
            File file = new File(dir, clean(name));
            try (OutputStream out = new FileOutputStream(file)) {
                out.write(Base64.decode(base64, Base64.DEFAULT));
            }
            Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".files", file);
            Intent send = new Intent(Intent.ACTION_SEND).setType(mime)
                    .putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_TEXT, text)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(name, uri));
            activity.runOnUiThread(() -> activity.startActivity(Intent.createChooser(send, "Enviar")));
            return true;
        } catch (IOException | RuntimeException e) {
            Log.w(TAG, "shareFile", e);
            return false;
        }
    }

    /** Abre la impresión de Android con el tamaño exacto de la etiqueta. */
    @JavascriptInterface
    public void printPdf(String title, String base64, int widthMm, int heightMm) {
        byte[] pdf = Base64.decode(base64, Base64.DEFAULT);
        int w = Math.round(widthMm / 25.4f * 1000);
        int h = Math.round(heightMm / 25.4f * 1000);
        PrintAttributes attrs = new PrintAttributes.Builder()
                .setMediaSize(new PrintAttributes.MediaSize("morphia_" + widthMm + "x" + heightMm, widthMm + " x " + heightMm + " mm", w, h))
                .setResolution(new PrintAttributes.Resolution("300", "300 dpi", 300, 300))
                .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                .build();
        activity.runOnUiThread(() ->
                ((PrintManager) activity.getSystemService(Context.PRINT_SERVICE)).print(title, new PdfAdapter(title, pdf), attrs));
    }

    private static class PdfAdapter extends PrintDocumentAdapter {
        private final String title;
        private final byte[] pdf;

        PdfAdapter(String title, byte[] pdf) {
            this.title = title;
            this.pdf = pdf;
        }

        @Override
        public void onLayout(PrintAttributes old, PrintAttributes now, CancellationSignal cancel, LayoutResultCallback cb, Bundle extras) {
            cb.onLayoutFinished(new PrintDocumentInfo.Builder(title + ".pdf")
                    .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).setPageCount(1).build(), false);
        }

        @Override
        public void onWrite(PageRange[] pages, ParcelFileDescriptor dest, CancellationSignal cancel, WriteResultCallback cb) {
            try (OutputStream out = new FileOutputStream(dest.getFileDescriptor())) {
                out.write(pdf);
                cb.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES});
            } catch (IOException e) {
                cb.onWriteFailed(e.getMessage());
            }
        }
    }
}
