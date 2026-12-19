# 0011. Quitar sola la versión antigua del ordenador de tu madre

- **Fecha:** 2026-12-19
- **Estado:** aceptada

## Contexto

- A tu madre le diste la versión antigua de la app sin instalador. Era la carpeta que hacía electron-packager (`El Taller de Aurora - Gestion-win32-x64`), copiada a mano, con un acceso directo, seguramente en el Escritorio. Guardaba los datos en una carpeta `data` al lado del `.exe`, o donde arrancara el acceso directo.
- La app nueva se instala aparte y trae sola esos datos la primera vez ([0005](0005-carpeta-de-datos.md)). Pero la antigua se queda. Si tu madre la abre por costumbre, apunta cosas que la app nueva no ve, y se le quedan los datos repartidos entre las dos.
- Borrarla a mano le cuesta: hay que saber cuál de los dos iconos es el viejo y dónde está la carpeta. Y tú no puedes acercarte a su ordenador.
- Lo que no puede pasar nunca es perder datos: ni los de la versión antigua ni los de la nueva.

## Decisión

La app nueva busca la versión antigua al abrirse y, si es seguro, la manda a la Papelera con sus accesos directos. Lo hace `electron/legacy-app.js`, que es Node puro y tiene tests.

1. **Dónde la busca:**
   - en los accesos directos del Escritorio y del menú Inicio (los de tu madre, no los de todos los usuarios), que dicen dónde está aunque sea en una carpeta rara;
   - en carpetas del Escritorio, Descargas, Documentos y la carpeta personal, hasta dos niveles por debajo.
2. **Cómo la reconoce:** una carpeta con un `.exe` y `resources/app/package.json` con `"name": "epoxy"`, el nombre del paquete de la versión antigua. La app nueva se llama `taller-aurora`, así que nunca se confunde. Además, nunca toca su propia carpeta ni la de los datos.

   Las carpetas se comparan por su ruta de verdad: con los nombres largos y sin pasar por enlaces. Windows puede dar la misma carpeta con un nombre corto de los de antes (`C:\Users\RUNNER~1`) o con el largo (`runneradmin`), y los accesos directos siempre dan el largo. Comparándolas como texto, la protección de las carpetas de la app nueva podría fallar. Lo descubrió la primera ejecución en GitHub.
3. **Solo la quita si es seguro.** Si no, la deja como está y lo apunta en el registro:
   - Sus datos ya están en la app nueva: su carpeta `data` tiene el `LEEME` que deja la app nueva al traerlos. Si no lo tiene, no se ha traído, y se deja.
   - No se ha usado después: ningún fichero de `data` es más nuevo que el `LEEME`. Si lo es, tu madre ha seguido apuntando cosas en la antigua, y se deja para que tú lo mires.
   - No está abierta.
   - La app nueva no muestra fotos de su carpeta. Son las fotos que, al traer los datos, no estaban en la carpeta de fotos, y que se guardaron con su ruta completa. Si no se pueden leer los datos de la app nueva para comprobarlo (una lista bloqueada), tampoco se quita.
4. **Antes de quitarla, copia su carpeta `data`** a `Documentos\El Taller de Aurora\datos\app-antigua\<carpeta>\`, con un `LEEME.txt` que dice de dónde venía. Si no se puede copiar, no se quita.
5. **Se lleva a la Papelera, no se borra.** Primero la carpeta; si va bien, sus accesos directos. También van a la Papelera los accesos directos rotos al `.exe` de la versión antigua. Si el que está roto es un pendrive que no está puesto, se deja.
6. **Se lo dice:** «He quitado la versión antigua de la app... Por si acaso, la he dejado en la Papelera». En Copias, el apartado «Tus datos de la versión antigua» dice dónde está la copia de sus datos.
7. **Cuándo:** 3 segundos después de abrir la ventana, cada vez que se abre. Si un día no se pudo (estaba abierta), se intenta la siguiente vez. Además, al buscar los datos que traer la primera vez, también se mira donde dicen sus accesos directos.
8. **Solo con la app instalada y sin `TALLER_DATA_DIR`**, para no tocar nada en tu ordenador al desarrollar ni en las pruebas. Las pruebas E2E usan `TALLER_VERSION_ANTIGUA_EN=<carpeta>`: busca solo ahí, y en vez de a la Papelera lo mueve a `papelera-de-prueba`, en la carpeta de datos.

## Alternativas descartadas

- **Explicarle cómo borrarla:** es lo que había (el paso 7 de la primera instalación). Depende de que sepa cuál es y de que se acuerde.
- **Borrarla del todo, sin Papelera:** no se podría deshacer. Con la Papelera y la copia en `app-antigua`, todo se recupera.
- **Dejarla y solo quitar su acceso directo:** la carpeta seguiría ahí, con un `.exe` que se puede abrir.
- **Que el instalador la busque y la quite:** NSIS no sabe si los datos ya se han traído, y lo haría antes de traerlos. Además, un fallo ahí dejaría la instalación a medias.
- **Esperar a la segunda vez que abra la app nueva:** entre medias podría abrir la antigua y apuntar algo. Como antes se comprueba que sus datos ya se trajeron, se puede quitar en la misma sesión.
- **Quitar también los iconos anclados a la barra de tareas y los del Escritorio de todos los usuarios:** el anclado se guarda en el registro, y borrar su fichero deja un icono en blanco. Los de todos los usuarios piden permiso de administrador. Si queda alguno, al pulsarlo Windows dice que ya no está y ofrece quitarlo.

## Consecuencias

- Lo normal: tu madre instala la app nueva, se traen sus datos y, unos segundos después, la antigua desaparece de su Escritorio con un aviso. No tiene que hacer nada.
- Si la antigua tenía datos que no se trajeron, o que cambió después, se queda donde está. Lo verás porque sigue teniendo su icono. Entonces hay que mirar qué datos son los buenos antes de traerlos a mano desde Copias.
- **En tu ordenador también actúa**, con la app instalada: manda a la Papelera cualquier copia empaquetada de la versión antigua (o de las de desarrollo anteriores a la Fase 4, que también se llamaban `epoxy`) que esté en esos sitios y cuyos datos ya se hayan traído. Las de `release/` y las de dentro del repositorio no las ve, porque están más hondas.
- La copia de `app-antigua` no se borra nunca. Es pequeña: unos ficheros JSON y las fotos.
- Si algo falla (una carpeta sin permisos, la Papelera llena), no se le dice nada a tu madre: se apunta en el registro y se intenta la próxima vez.
