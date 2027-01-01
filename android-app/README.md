# MorPhia 3D para Android

La lógica del negocio sigue en `../index.html`. Aquí están solo el diseño y el contenedor Android.

- `web/liquid.css`, `web/liquid.js`: diseño tipo gota y puente con el celular.
- `web/sync.js`: sincronización con Firestore que también funciona sin conexión.
- `web/labels.mjs`: textos que se simplifican respecto a `index.html`.
- `build-web.mjs`: une todo en `android/app/src/main/assets/www` (carpeta generada, no editar).
- `android/`: proyecto Android (Android 10 o superior).

## Compilar

Requiere Node, JDK 17+ y el SDK de Android 35 (`android/local.properties` con `sdk.dir=...`).

    npm install && npm run web
    cd android && gradle assembleRelease

Para actualizar una app ya instalada: copia en `android/` los archivos `morphia-firma.jks` y
`keystore.properties` (no están en git) y sube `versionCode` en `app/build.gradle`.
