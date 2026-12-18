# 0005. Carpeta de datos fija y copias de seguridad automáticas

- **Fecha:** 2026-12-18
- **Estado:** aceptada. Desde la Fase 2 los datos están en `datos\taller.db` y las copias son de ese fichero ([0007](0007-sqlite-como-almacen-de-documentos.md)).

## Contexto

Los datos se guardaban en `./data`, relativa a la carpeta **desde la que se lanzaba** la app. Según cómo se abriera (acceso directo, doble clic en el `.exe`, terminal), los datos podían acabar en sitios distintos o «desaparecer». No había copias de seguridad, y no se sabe con certeza si la usuaria llegó a guardar datos reales con la versión anterior.

## Decisión

- Con la app instalada, los datos van en **`Documentos\El Taller de Aurora\`**:
  - `datos\`: ficheros de datos (y en el futuro `taller.db`).
  - `datos\imagenes\`: fotos de materiales, herramientas y productos.
  - `copias\`: copias de seguridad.
- En desarrollo (`npm run electron` desde el repositorio) se usa `.dev-data/` en la raíz del repositorio, ignorada por git.
- La variable de entorno `TALLER_DATA_DIR` sustituye la carpeta en ambos casos. La usan los tests.
- **Migración automática:** si la carpeta nueva está vacía, se buscan datos antiguos en `data\` junto al ejecutable y en la carpeta de trabajo, y se copia la más reciente. **La carpeta antigua no se borra**: se deja dentro un `LEEME` que indica dónde están ahora los datos.
- **Copias automáticas:** una cada vez que se abre la app. Se conservan las 30 más recientes. Las copias manuales y las de «antes de restaurar» no se borran nunca solas.
- Desde la app se puede hacer una copia, restaurar una, abrir la carpeta de datos y copiar todo a un pendrive.

## Alternativas descartadas

- **`AppData\Roaming` (`app.getPath('userData')`)**: es la ubicación estándar, pero está oculta. La usuaria (o su hijo por teléfono) debe poder encontrar y copiar sus datos sin saber de carpetas ocultas.

## Consecuencias

- Las copias incluyen solo los datos, no las imágenes, para que ocupen poco. Las imágenes nunca se borran al restaurar. La copia a un pendrive sí incluye las imágenes.
- Si OneDrive sincroniza «Documentos», los datos quedan además en la nube sin hacer nada.
