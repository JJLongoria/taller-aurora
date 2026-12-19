# 0009. Instalador de Windows y actualizaciones automáticas desde GitHub

- **Fecha:** 2026-12-19
- **Estado:** aceptada. El punto 3 (publicar a mano) lo cambia la [0010](0010-integracion-y-publicacion-continuas.md): ahora publica GitHub Actions.

## Contexto

- Hasta ahora, `npm run package` generaba una carpeta (con `@electron/packager`) que había que comprimir, hacerle llegar y que ella descomprimiera. No tenía acceso directo, desinstalador ni icono propio.
- Tu madre vive lejos y no puedes ir a su ordenador. Cada arreglo o mejora tiene que llegarle sola, sin que tenga que hacer nada.
- No es técnica: ni instalar ni actualizar pueden pedirle decisiones.
- No hay certificado de firma de código (es de pago, cada año).
- El código está en GitHub, en un repositorio público (`JJLongoria/taller-aurora`).

## Decisión

1. **Instalador NSIS hecho con `electron-builder`** (`electron-builder.yml`):
   - De un clic y sin preguntas.
   - Por usuario: no pide permisos de administrador. Se instala en `%LOCALAPPDATA%\Programs\El Taller de Aurora`.
   - Acceso directo en el escritorio y en el menú Inicio, y la app se abre al acabar.
   - El icono es el logo del taller.
   - Desinstalador en «Aplicaciones instaladas». Desinstalar nunca toca los datos (`Documentos\El Taller de Aurora`).
   - El `appId` (`es.tallerdeaurora.gestion`) no se cambia nunca: Windows reconoce la app por él.
2. **Actualizaciones con `electron-updater` desde GitHub Releases** (`electron/updates.js`). Como el repositorio es público, la app no lleva ninguna contraseña.
   - La app mira si hay una versión nueva 10 segundos después de abrirse y, si se queda abierta, cada 4 horas.
   - Si la hay, la descarga sola y comprueba que llega entera (el `sha512` de `latest.yml`). Después avisa con un mensaje en el tono de la app: está descargada, se instala al cerrar y los datos no cambian.
   - La versión nueva se instala sola al cerrar la app. Antes se guarda una copia de seguridad `antes-de-actualizar`, y de este tipo se conservan las 10 últimas.
   - Los fallos de actualización (sin internet, GitHub caído...) no se le enseñan nunca: la app sigue igual y lo vuelve a intentar más tarde.
   - No hay botón «Actualizar ahora»: reiniciar a mitad de una ficha perdería lo que no se ha guardado.
   - En **Copias** pone qué versión tiene y si hay una nueva esperando. Así te lo puede leer por teléfono.
3. **Publicar es cosa tuya.** `npm run release` hace, por este orden:
   - pasa todas las pruebas;
   - hace el instalador;
   - lo sube a GitHub como **borrador**, con tu `GH_TOKEN`.

   La versión no le llega a nadie hasta que publicas el borrador en GitHub.

   *Cambiado en la [0010](0010-integracion-y-publicacion-continuas.md):* ya no hay `npm run release`. Cada cambio que llega a `main` se prueba en GitHub Actions y, si pasan las pruebas, se publica solo.
4. **Se prueba la app empaquetada** (`npm run test:paquete`, `tests/paquete/`):
   - qué lleva el paquete;
   - que arranca y trae los datos de la versión antigua;
   - el ciclo real de actualización contra un servidor local (`TALLER_ACTUALIZACIONES_DESDE`), que busca, descarga, comprueba y avisa. Lo único que no hace es instalar, para no tocar el ordenador donde se prueba.
5. **Sin firma de código por ahora.** Se puede añadir más adelante sin cambiar nada más.
6. `package.json`:
   - `name: taller-aurora`, `productName: El Taller de Aurora`, versión `1.0.0`;
   - Angular y todo lo de compilar pasan a `devDependencies`: en el paquete solo entra `electron-updater` con lo que necesita (Angular ya va compilado en `dist/`).

## Alternativas descartadas

- **Seguir con la carpeta comprimida:** cada versión tendría que descomprimirla y ponerla en su sitio a mano, y no hay acceso directo.
- **Instalar para todos los usuarios (`perMachine`):** Windows le pediría permiso de administrador en cada actualización.
- **Squirrel.Windows:** es el instalador antiguo de Electron, sin desinstalador normal. `electron-builder` recomienda NSIS.
- **MSIX o Microsoft Store:** exigen firmar la app y una cuenta de desarrollador.
- **Un servidor propio para las versiones:** otra cosa que mantener y pagar. GitHub Releases es gratis y ya tienes el código ahí.
- **Repositorio privado:** la app necesitaría un token de GitHub dentro, y cualquiera podría sacarlo del instalador.
- **Preguntarle antes de instalar:** es una decisión más para ella y no aporta nada. Si la versión es mala, la solución es publicar otra.

## Consecuencias

- **La primera instalación avisa.** Como el instalador no está firmado, Windows enseña «Windows protegió su PC». Hay que pulsar «Más información» → «Ejecutar de todas formas» (está en [desarrollo.md](../desarrollo.md#primera-instalación-en-el-ordenador-de-tu-madre)). Las actualizaciones las descarga la propia app, así que normalmente no vuelven a pasar por ese aviso.
- **Las versiones dependen de tu cuenta de GitHub.** Quien pudiera publicar en el repositorio podría mandarle una versión a tu madre: protege la cuenta con verificación en dos pasos. La firma de código protegería también contra eso. Para añadirla:
  - se pone el certificado en `electron-builder.yml`;
  - se pone `publisherName` en `electron-builder.yml`, y el actualizador rechazará instaladores que no estén firmados por ti.
- **No hay vuelta atrás automática:** el actualizador nunca instala una versión más antigua. Si una versión sale mal, se arregla publicando otra más nueva. Si estropeó datos, está la copia `antes-de-actualizar`, que la hizo la versión anterior antes de cerrarse.
- **Si el repositorio deja de ser público, las actualizaciones dejan de llegar.** Habría que mandarle el instalador nuevo a mano. Instalarlo encima conserva los datos.
- **El instalador ocupa unos 115 MB**, casi todo Electron. Las traducciones de Chromium se reducen al español y al inglés. Las actualizaciones se descargan solo por las diferencias (`.blockmap`) cuando se puede.
- **En desarrollo y en las pruebas no se buscan actualizaciones** (sin empaquetar, o con `TALLER_DATA_DIR`). `TALLER_SIN_ACTUALIZACIONES=1` las desactiva en la app instalada.
