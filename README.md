# Hogar Mora Ospina

Espacio familiar para organizar hábitos, planes diarios, proyectos y notas.

## Publicación

El flujo de GitHub Actions publica la app en GitHub Pages cada vez que se actualiza la rama `main`. Solo incluye los archivos necesarios para mostrar la web. Los archivos locales de configuración de Firebase y sus reglas no se suben.

Después de crear el repositorio, activa **Settings → Pages → Build and deployment → GitHub Actions**. La dirección de la página aparecerá allí cuando termine la primera publicación.

## Sincronización familiar con Firebase

La app usa Firebase Authentication y Cloud Firestore. Para que Google sign-in funcione en GitHub Pages, agrega el dominio `USUARIO.github.io` a **Firebase Console → Authentication → Settings → Authorized domains**. Sustituye `USUARIO` por el nombre de la cuenta de GitHub que publique el sitio.

Publica en Firestore las reglas de acceso que autorizan únicamente las dos cuentas Google de la familia antes de usar la sincronización compartida. El archivo local con esas reglas se mantiene fuera del repositorio público.
