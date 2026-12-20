# Plan de mejora

Hoja de ruta para dejar la app fiable, probada y fácil de usar. Cada fase se puede entregar por separado y deja la app funcionando.
El detalle de cada fallo está en [auditoria-2026-12-18.md](auditoria-2026-12-18.md). Los identificadores (D1, L3, U5...) remiten a ese documento.

Estado: `[ ]` pendiente · `[~]` en curso · `[x]` hecho

## Principios

1. **Primero no perder datos.** Antes de cualquier mejora, los datos de tu madre tienen que estar en un sitio fijo, guardarse sin riesgo de corromperse y tener copias automáticas.
2. **Cada fallo se arregla con un test que lo reproduce.** Primero el test falla, luego se corrige y el test pasa.
3. **La lógica de negocio sale de las pantallas.** Precios, stock, compras, producción y ventas pasan a un núcleo sin Angular que se puede probar solo. Las pantallas solo muestran y piden datos.
4. **Pensado para quien no es informática.** Menos conceptos, palabras del taller (no de programador), ayuda junto a cada campo y mensajes que dicen qué hacer.

## Fase 0: red de seguridad para los datos ✅

Objetivo: que nada de lo que venga después pueda costar datos. **Terminada el 18-12-2026.**

- [x] Sacar `data/` de git. Los datos de prueba pasan a `tests/fixtures/legacy-data/` (D9).
- [x] Carpeta de datos fija: `Documentos\El Taller de Aurora\`. Al arrancar, si hay datos antiguos junto al `.exe` o en la carpeta de trabajo, se copian solos y la carpeta antigua se conserva con un `LEEME` (D1).
- [x] Escritura atómica: se escribe en un temporal y se renombra (D2).
- [x] Si un fichero no se puede leer, la app avisa y **no** lo sobrescribe: ni el renderer ni el proceso principal permiten guardarlo (D3, D4).
- [x] Copia automática al arrancar (se guardan las 30 últimas) y pantalla «Copias» para hacer una copia, restaurar, abrir la carpeta y copiar todo a un pendrive (D5).
- [x] Borrar o actualizar un id que no existe ya no toca otro registro (D6).
- [x] Ventana mínima de 1024×640, que arranca maximizada (T6, U34).
- [x] Botón «Cancelar» en todas las confirmaciones de borrado, con textos corregidos (U1, U5).
- [x] Enlace a la Ayuda recuperado, y ayuda básica de Productos, Clientes, Encargos y Ventas (U2, parte de U3).

Hecho además por el camino:

- [x] Los 8 servicios copiados pasan a una clase base común (`BaseDataService`), sin `eval` (T3 parcial, L20).
- [x] Al cerrar un aviso ya no se cierran todos. Los errores graves se quedan en pantalla hasta cerrarlos y los avisos ya no se apilan uno encima de otro (L17).
- [x] La numeración (C-, E-, V-) no repite números con registros antiguos sin `number` (L15).
- [x] **Fallo nuevo encontrado y corregido:** recargar la ventana (Ctrl+R) la dejaba en blanco. Ahora las rutas usan `#` y el proceso principal recupera la app si una recarga falla.
- [x] `main.js` ya no deja leer ni escribir cualquier fichero del disco; `deleteFile` solo borra fotos de la carpeta de imágenes (T5 parcial).
- [x] Infraestructura de tests: Vitest (45 tests) y Playwright con Electron (6 pruebas). Se han quitado los 80 `*.spec.ts` vacíos y Karma (T2).
- [x] Empaquetado con `@electron/packager` (el antiguo `electron-packager` 13 fallaba en silencio con Node 24). Se ha probado que el `.exe` empaquetado migra los datos que hay junto a él.
- [x] README del proyecto y [guía de desarrollo](desarrollo.md) (T7).
- [x] Como no se puede revisar el ordenador de tu madre antes de instalar: la app empaquetada busca sola la carpeta `data` antigua en Escritorio, Descargas, Documentos y la carpeta personal, y en «Copias» hay un botón «Traer los datos de la versión antigua...» que hace antes una copia de seguridad. Ver [desarrollo.md](desarrollo.md#empaquetar-e-instalar-en-el-ordenador-de-tu-madre).

## Fase 1: tests y núcleo de negocio ✅

Objetivo: que los números (stock, costes, PVP, beneficios) sean correctos y estén probados. **Terminada el 18-12-2026.**

- [x] Infraestructura de tests (hecha en la Fase 0).
- [x] Núcleo de dominio en `src/libs/domain/` (funciones puras, sin Angular), probado en `tests/unit/domain/`:
  - `units.ts`: unidades y escalas (g, kg, ml, l, m, m², «por unidad»).
  - `purchases.ts`: precio por unidad de una compra, lo que suma al stock y la diferencia al editarla o borrarla; precio mínimo y máximo de cada material; comprobaciones antes de guardar.
  - `pricing.ts`: coste, coste con imprevistos y PVP sugerido de una variante y de un encargo.
  - `production.ts` y `stock.ts`: producción (el stock nunca queda en negativo, avisos de falta de material) y materiales que hay que comprar.
  - `sales.ts`: unidades vendidas, recalculadas desde las ventas y los encargos pagados.
  - `summary.ts` y `dates.ts`: resumen de inicio y fechas comparadas como días de calendario.
- [x] Un único servicio, `OperationsService`, aplica las operaciones que tocan varias listas (compras, producción, ventas y encargos). Las pantallas ya no cambian stock ni unidades por su cuenta. Las reglas están en la [decisión 0006](decisiones/0006-reglas-de-stock-precios-y-ventas.md).
- [x] Corregidos con test los fallos L1 a L14, L16 y L18 (L15, L17 y L20 se hicieron en la Fase 0). Ver la tabla de abajo.
- [x] Pruebas de extremo a extremo de los recorridos principales, en `tests/e2e/recorridos.spec.ts`: crear materiales, compra → stock y precio → borrar la compra; producto → coste y PVP → producción → stock; venta → resumen → borrar la venta; entregar un encargo; cambiar los ajustes.
- [x] Margen y porcentaje de imprevistos configurables en la pantalla nueva **Ajustes**, guardados en `settings.json` (L19).
- [x] Servicios: una sola clase base genérica en lugar de 8 copias, y sin `eval` (L20, T3). Hecho en la Fase 0.

| Fallo | Qué se hizo | Dónde está el test |
|---|---|---|
| L1 | La casilla «no actualizar la cantidad» ya se guarda y las compras suman stock. | `purchases.test.ts`, `operations.service.test.ts`, E2E de compra |
| L2 | Claves de «Metros/Unidad» corregidas; las compras guardadas con las antiguas se leen bien. | `units.test.ts`, `purchases.test.ts` |
| L3, L4 | Las unidades vendidas se recalculan con todas las líneas de todas las ventas. | `sales-and-summary.test.ts`, `operations.service.test.ts`, E2E de venta |
| L5 | Editar o borrar compras y ventas deshace lo anterior. | `purchases.test.ts`, `operations.service.test.ts`, E2E de compra y de venta |
| L6 | El resumen suma todas las ventas. | `sales-and-summary.test.ts`, E2E de venta |
| L7 | «Guardar y nuevo» empieza con un registro nuevo (materiales y productos). | E2E de materiales |
| L8 | El stock mínimo se guarda y el resumen avisa al llegar a él. | `stock-and-production.test.ts`, E2E de materiales |
| L9 | Precio mínimo y máximo salen de las compras y se recalculan al borrar. | `purchases.test.ts`, `operations.service.test.ts` |
| L10 | Producción y coste no fallan con materiales o herramientas borrados y avisan. Al borrar uno que se usa, se dice dónde. | `stock-and-production.test.ts`, `pricing.test.ts`, E2E de variante |
| L11 | Un encargo pagado cuenta como vendido; al entregarlo se pueden descontar sus materiales. | `operations.service.test.ts`, E2E de encargo |
| L12 | La ficha de la variante espera a que se cierren «Añadir producción» y «Registrar ventas» y se refresca. | E2E de producción |
| L13 | `CoreUtils.sort` devuelve la lista ordenada. | `utils.test.ts`, `sales-and-summary.test.ts` |
| L14 | Un encargo para hoy ya no sale como retrasado. | `units.test.ts`, `sales-and-summary.test.ts` |
| L16 | `MathUtils.round(x, 0)` redondea a enteros; `average` funciona con objetos. | `utils.test.ts` |
| L18 | El resumen espera a que estén cargadas todas las listas. | (revisión de código; el E2E de venta abre el resumen) |
| L19 | % de imprevistos y multiplicador en «Ajustes». | `pricing.test.ts`, `operations.service.test.ts`, E2E de ajustes |

Hecho además por el camino:

- [x] **Fallo nuevo:** los desplegables devuelven texto, pero el código leía su primera letra. «Gramos/Unidad» se leía «g» (nunca aparecía el campo de unidades) y «kg» se leía «k», así que el precio relativo de una compra en kilos salía 1000 veces más caro. Ahora el núcleo calcula el precio con la escala correcta.
- [x] **Fallo nuevo:** el selector de material de una variante fallaba con los materiales que se cuentan por unidades (no tenían escalas) y con los materiales borrados.
- [x] **Fallo nuevo:** el PVP sugerido no se enseñaba en ningún sitio. Ahora sale en la ficha de la variante (coste, con imprevistos y PVP sugerido) y en la tabla de variantes.
- [x] Se quita el diálogo de compra rápida de la ficha de material, una segunda forma de registrar compras que no funcionaba. «Registrar una compra de este material» abre la pantalla de compra con el material ya elegido.
- [x] Las pantallas de compra, material, venta y encargo editan una copia: si no se guarda, la lista no cambia.
- [x] Resumen de inicio con importes en euros con formato español y plazos como «hoy», «mañana» o «hace 3 días».
- [x] Ayuda de productos, compras y encargos actualizada con lo nuevo.

## Fase 2: almacenamiento y proceso principal ✅

Objetivo: que cada operación se guarde entera o no se guarde, y que la app sea segura. **Terminada el 18-12-2026.** Los detalles y el porqué están en la [decisión 0007](decisiones/0007-sqlite-como-almacen-de-documentos.md).

- [x] Decisión: SQLite embebido ([0001](decisiones/0001-sqlite.md)), concretada en la [0007](decisiones/0007-sqlite-como-almacen-de-documentos.md): `node:sqlite` (sin módulo nativo) y una tabla por lista con los registros en JSON, así que pantallas y núcleo no cambian.
- [x] Todos los datos en un único fichero, `datos/taller.db`. Al arrancar, los JSON de la versión anterior pasan solos a la base de datos y se guardan en `datos/version-anterior/`. Si no hay, se traen los de la versión antigua (`data/`), como antes.
- [x] **Cada operación de negocio («registrar compra», «registrar producción», «borrar venta»...) es una sola transacción**: o se guarda entera o no se guarda. Si falla, la app vuelve a cargar lo que hay guardado y avisa.
  - Se hace de otra forma de la prevista: las reglas de la [0006](decisiones/0006-reglas-de-stock-precios-y-ventas.md) siguen en el núcleo probado del renderer, que manda al proceso principal todos los cambios de la operación de una vez. Moverlas no aportaba nada y había que reescribirlas sin tipos.
- [x] **Movimientos del almacén**: cada cambio en la cantidad de un material queda apuntado (compra, compra borrada, producción, encargo, cambio a mano...) con lo que quedó. La ficha del material enseña los últimos.
- [x] Las listas que no se pudieron leer siguen protegidas: se guarda su contenido original y no se dejan guardar hasta restaurar una copia (D3, D4).
- [x] Copias de seguridad de la base de datos (`VACUUM INTO`), comprobadas antes de restaurar. Las copias antiguas en JSON se siguen pudiendo restaurar.
- [x] Fotos guardadas por su nombre, no por su ruta, y servidas desde la carpeta de imágenes (D7).
- [x] Electron 20 → 45, con `contextIsolation`, `sandbox`, `preload` y una API mínima (`window.taller`) en lugar de acceso total al disco (T1, T5). Con eso:
  - desaparece el problema de descompresión de Electron con Node 22+;
  - Playwright ya no está fijado en 1.63.
- [x] `main.js` reescrito sin código muerto: sin canales por lista, sin `electron-reload` y sin `@types/electron` (T5).

Hecho además por el camino:

- [x] Política de seguridad de contenido (CSP) estricta. Se quitan Font Awesome y Google Fonts de internet (no se usaban o tenían alternativa del sistema), así que la app no pide nada fuera.
- [x] **Fallo nuevo encontrado y corregido:** con la CSP, la optimización `inlineCritical` de Angular dejaba la app sin estilos. Se desactiva, y una prueba E2E recorre todas las pantallas comprobando estilos y errores.
- [x] Solo se puede abrir una copia de la app a la vez, para que dos ventanas no escriban en la misma base de datos.
- [x] No se abren ventanas nuevas y los enlaces externos se abren en el navegador.
- [x] El paquete ya no incluye `node_modules`: `app.asar` pasa de 99 MB a 2,6 MB. Se ha probado que el `.exe` empaquetado trae los datos antiguos, enseña las fotos y guarda en `taller.db`.
- [x] Tests: 196 unitarios (base de datos, almacén, servicios con transacciones y fallos) y 17 de extremo a extremo (migración desde JSON, fotos por nombre, movimientos del almacén, ventana aislada).

Queda para más adelante:

- Tablas relacionadas e informes (ventas por mes, beneficio por producto): se puede migrar el esquema con `user_version` cuando hagan falta.
- Recalcular el stock desde los movimientos (hoy sigue siendo por incrementos, con los movimientos como rastro).

## Fase 3: experiencia de uso ✅

Objetivo: que tu madre pueda usarla sola, sin llamarte. Se hace por paquetes, de más a menos impacto. Para revisar las pantallas con datos creíbles hay unos datos de demostración de un taller de resina (`tests/fixtures/demo-data.ts`).

### 3.1 Fallos que se ven

- [x] **Regresión de la Fase 2:** la CSP bloqueaba un `eval` del buscador, y las fichas de encargos y ventas salían sin cliente ni piezas. Ahora todas las pruebas E2E fallan si queda cualquier error en la consola, y una prueba abre todas las fichas.
- [x] Las fechas guardadas no se ven en los formularios (compras, encargos, ventas), ni siquiera la de hoy en una compra nueva. El campo de fecha ahora convierte él mismo entre el día que se ve y el que se guarda (`toDateInputValue` / `fromDateInputValue`).
- [x] El precio medio del selector de materiales de las compras se calcula mal (resto de U4). Ahora enseña lo que tienes y lo que te ha costado («26,60 – 29,90 €/kg»), sin precio medio.
- [x] Números en formato español en tablas y fichas: «1.640 g», «29,90 €/kg», sin «.00» (U6). Las tablas formatean también los valores calculados; los campos numéricos ya salen con coma.
- [x] Erratas, restos de desarrollo y textos equivocados que queden (U7, U8, U9, U10): ayudas de la venta y la producción, «kWh», tildes, plurales, «Id» de categoría, pie vacío (quitado), paginador viejo (quitado) y `console.log`. Las ventanas de consulta ya no dejan un error en la consola al cerrarlas. Las erratas de la ayuda se arreglan al reescribirla (3.5).
- [x] El botón de cerrar (×) de los diálogos casi no se ve con el tema oscuro.
- [x] En «Copias», no hablar de «la versión antigua» cuando los datos venían de la versión con ficheros (mismo sitio).

### 3.2 Listas

- [x] Buscador en cada lista (U14): sin distinguir tildes ni mayúsculas, y con «Borrar la búsqueda» si no sale nada.
- [x] Ver, Editar y Eliminar a la vista, con texto o con tooltip (U15).
- [x] Sin paginación si hay una sola página, y un mensaje con un botón para crear el primero cuando la lista está vacía (U16). Todas las listas usan el mismo componente, `app-list`.
- [x] Menos columnas y más claras en cada lista: cantidad con su unidad y aviso si falta, precio como rango, costes que se llaman costes (U17). Filtros sencillos («Los que hay que comprar», «Pendientes»...) y encargos con su estado («Retrasado», «Para hoy»).
- [x] El menú marca en qué sección se está (U11), también dentro de las fichas.

### 3.3 Formularios

Fallo encontrado de paso: los desplegables marcaban siempre la primera opción si el valor no venía como lista (una compra en kilos se veía en gramos, aunque se guardaba bien). Ya no.

- [x] Decimales con coma en todos los campos numéricos (U20). La app arranca en español (`lang es-ES`), así que «12,5» vale en cualquier campo.
- [x] Al pulsar Guardar con algo mal, decir qué falta y llevar a ese campo, en lugar de desactivar el botón sin explicar nada (U18). También en las ventanas (variante, piezas hechas, entrega).
- [x] Las fichas en modo consulta se leen como una ficha (no como un formulario apagado), con «Volver» en lugar de «Cancelar»; aviso tras guardar y al salir con cambios sin guardar (U26). Los campos vacíos enseñan «—». Ir de una ficha a otra del mismo tipo ya carga la nueva (antes se quedaba la anterior).
- [x] Compras: el formulario sigue el orden natural (qué, cuánto, cuánto costó, dónde y cuándo), con «te sale a 29,90 €/kg», casillas en positivo y la URL de la tienda opcional (U19, U24).
- [x] Un material nuevo admite precio inicial (U23).
- [x] Encargos: precio acordado editable, con el PVP sugerido como ayuda (U22).
- [x] Clientes: teléfono, email, dirección y notas, sus encargos en su ficha y «Nuevo encargo» desde ella (U25). La lista enseña el teléfono y busca también por teléfono y email.
- [x] Mismos nombres en toda la app: «Encargo», «Variante», «Apuntar piezas hechas» (antes «Producción») y «lo que tienes» (antes «almacén») (U27).
- [x] Botones de solo icono con texto o tooltip; pulsar la etiqueta lleva a su campo o marca su casilla (U28).
- [x] Simplificar conceptos: precio mínimo/máximo, modos de compra «por unidad», escalas raras (decagramos, hectogramos...) (U24). Las compras y las variantes solo ofrecen las escalas de siempre y eligen una sola.

### 3.4 Inicio y primeros pasos

- [x] Pantalla de inicio útil: qué hacer hoy (encargos para hoy, retrasados y próximos, con cliente y descripción; materiales por comprar) y accesos directos a lo más frecuente (U13). El dinero se ve de este mes y en total.
- [x] Primeros pasos guiados cuando la app está vacía: materiales → herramientas → productos → compras, ventas y encargos (U12). Cada paso se marca solo; se dejan de enseñar cuando hay materiales y productos.

### 3.5 Ayuda

Fallo encontrado de paso: con datos de la versión antigua, una herramienta que no tenía guardada la casilla «rota» no salía al elegir las herramientas de una variante. Ya sale. Además, los materiales en desuso ya no salen al elegir los de una variante, igual que las herramientas.

- [x] Revisar toda la ayuda: textos, temas que faltan (primeros pasos, cómo se calcula el precio, qué descuenta la producción, qué pasa al borrar, copias de seguridad) y la página dentro de otra página (U3, U30, U31). Son 12 temas en orden de lectura, agrupados («Para empezar», «Lo que usas», «Lo que haces», «Lo que vendes», «Tus datos»), con «Siguiente» al final de cada uno. El ejemplo de «Cómo se calcula el precio» lo comprueba un test con el cálculo de verdad.
- [x] Capturas de la ayuda hechas solas con los datos de demostración, para que no se queden viejas: `npm run capturas-ayuda`. Un test comprueba que cada captura que usa la ayuda existe y la hace el generador.
- [x] Ayuda contextual: «¿Cómo funciona?» en cada pantalla lleva a su tema, y un «?» junto a cada concepto difícil (escala, amortización, coste, coste con imprevistos, PVP, ganancia). Los «?» de precio dicen los números de los ajustes. Se llega a ellos también con el tabulador.
- [x] Ajustes avisa como las fichas: Guardar dice qué falta y salir con cambios sin guardar pregunta antes. Los títulos de los filtros de las listas («Mostrar») ya están a la altura de «Buscar», y los enlaces se leen mejor sobre el fondo oscuro.

### 3.6 Lectura y accesibilidad

- [x] Letra de 16 px y etiquetas legibles (U32). Los estilos de la app se cargan después de los de Bootstrap (antes Bootstrap pisaba algunos, como el color del texto de ejemplo), y los desplegables tienen la flecha clara.
- [x] Contraste suficiente en el menú (U33), y también en los textos de ejemplo de los campos y en las líneas secundarias de las listas.
- [x] No abrir ventanas encima de otras ventanas (U29). La variante se cierra antes de apuntar piezas hechas; la venta se apunta en «Ventas» con la variante ya elegida; las fotos se ven en grande dentro de la misma ventana. Solo quedan encima las preguntas de confirmar.

## Fase 4: actualización técnica y distribución

- [x] Angular 14 → 22, de una versión mayor en una, con los tests E2E como red (T1). Compila con esbuild, las plantillas usan `@if`/`@for`, y sobran jQuery y el JavaScript de Bootstrap. Detalles en la [decisión 0002](decisiones/0002-actualizar-angular-electron.md#resultado-fase-4-2026-12-19).
  - Fallo encontrado por los E2E: el buscador podía lanzar una búsqueda con la ventana ya cerrada (error NG0911) o borrar lo elegido con una búsqueda tardía. Corregido.
- [x] Instalador de Windows con `electron-builder` (T4), de un clic y sin permisos de administrador. Pone un acceso directo en el escritorio y en el menú Inicio, lleva el logo del taller y se desinstala desde «Aplicaciones instaladas» sin tocar los datos. [Decisión 0009](decisiones/0009-instalador-y-actualizaciones.md).
- [x] Actualizaciones automáticas desde GitHub Releases. La app busca, descarga, avisa e instala al cerrarse, después de una copia `antes-de-actualizar`. En Copias pone la versión. Publicar era `npm run release`; ahora lo hace GitHub Actions (abajo).
- [x] Prueba de la app empaquetada (`npm run test:paquete`). Comprueba qué lleva el paquete, que trae los datos antiguos y el ciclo real de una actualización contra un servidor local, sin instalarla.
- [x] README real del proyecto (T7). Hecho en la Fase 0.

## Pruebas y publicación en GitHub

[Decisión 0010](decisiones/0010-integracion-y-publicacion-continuas.md). Cómo se usa, en [desarrollo.md](desarrollo.md#publicar-una-versión-nueva).

- [x] Cada pull request contra `main` pasa todas las pruebas en un Windows de GitHub, con la hora de España: unitarias, E2E y de la app empaquetada (`.github/workflows/ci.yml`).
- [x] Cada cambio que llega a `main` pasa las mismas pruebas con el número de la versión nueva y, si pasan, se publica solo en GitHub Releases. Se publica el mismo instalador que se ha probado.
  - El número lo pone `.github/scripts/next-version.js`: un número más que la última versión publicada, o el de `package.json` si es mayor.
  - No se publica si solo cambian documentos o pruebas, ni un commit ya publicado o más antiguo que el último publicado.
  - El script tiene tests, también con un repositorio git de verdad.
- [x] Ya no hacen falta `npm run release` ni un token de GitHub: publica el propio workflow.
- [x] Primera ejecución en GitHub (19-12-2026): todo en verde a la primera, sin reintentos, en unos 4 minutos y medio. Publicó la 1.0.0 con sus tres ficheros (instalador, `.blockmap` y `latest.yml`).

## Clientes con más datos

Fusionada en `main` y publicada como la 1.0.1. Con ella se probó la actualización de verdad: le llegó sola a la 1.0.0 instalada en tu ordenador.

- [x] Datos nuevos en la ficha del cliente, todos opcionales:
  - particular o tienda, y NIF o CIF;
  - otro teléfono e Instagram;
  - la dirección por partes: calle, código postal, población y provincia;
  - cumpleaños (día y mes), cómo te conoció y medidas (talla de anillo, muñeca y largo de collar).

  Los clientes de antes no cambian: su dirección de una línea se queda en «Calle, número y piso».
- [x] La ficha va por apartados: Contacto, Dirección para envíos, Para recordar, Medidas y Sus encargos.
  - Al mirarla, solo salen los apartados con algo apuntado. Si solo se sabe el nombre, lo dice y explica que con «Editar» se añade lo demás.
  - Al editarla salen todos.
- [x] Ayudas al rellenar la ficha:
  - La provincia se pone sola con el código postal.
  - De Instagram vale el usuario con o sin @, o el enlace a su perfil. Se guarda solo el usuario, y en la ficha «Ver su Instagram» lo abre en el navegador.
  - El NIF se guarda en mayúsculas y sin espacios ni guiones.
  - El cumpleaños pide el día y el mes, y cada mes ofrece solo sus días.
- [x] Resumen de sus encargos en la ficha: cuántos tiene, cuántos sin entregar, cuánto te ha pagado y cuál fue el último.
- [x] En el inicio, los cumpleaños de los clientes de los próximos 7 días. Solo sale si hay alguno.
- [x] En la lista: la etiqueta «Tienda», la población, y búsqueda también por el otro teléfono, Instagram, población, provincia, código postal y NIF.
- [x] Las reglas (cumpleaños, provincia, Instagram, NIF, resumen y búsqueda) están en `src/libs/domain/clients.ts`, con tests. También hay E2E nuevos de la ficha, del resumen y del inicio. La ayuda de Clientes y sus capturas están al día.
- Fallo encontrado de paso: en los desplegables, la opción vacía (`firstValueLabel`) no funcionaba. El campo saltaba a la primera opción y, sin valor, salía en blanco. No la usaba nadie todavía; ahora sí, y funciona.

## Quitar la versión antigua

En la rama `delete_old_app` ([decisión 0011](decisiones/0011-quitar-la-version-antigua.md)). A tu madre le diste la versión antigua copiando la carpeta, con un acceso directo. Al instalar la nueva tendría las dos, y podría seguir abriendo la vieja por costumbre.

- [x] La app nueva busca la versión antigua (`electron/legacy-app.js`):
  - por los accesos directos del Escritorio y del menú Inicio;
  - y en carpetas del Escritorio, Descargas, Documentos y la carpeta personal.

  La reconoce por su `package.json` («epoxy») y nunca toca su propia carpeta ni la de los datos.
- [x] Solo la quita si es seguro:
  - sus datos ya se trajeron (tienen el `LEEME`) y no han cambiado después;
  - no está abierta;
  - la app nueva no muestra fotos de su carpeta.

  Si no, la deja y lo intenta la próxima vez.
- [x] Antes copia su carpeta `data` a `datos\app-antigua`. Después manda a la Papelera la carpeta, sus accesos directos y los accesos directos rotos a ella.
- [x] Avisa a tu madre con un mensaje. En Copias se dice dónde está la copia de sus datos, y ya no dice «Esa carpeta no se ha borrado» cuando sí se ha quitado.
- [x] Al traer los datos la primera vez, también se mira dónde arrancaba la versión antigua según sus accesos directos. Así se encuentran aunque estuviera en una carpeta rara.
- [x] Tests unitarios (`tests/unit/electron/legacy-app.test.ts`) y una prueba E2E con un acceso directo de verdad, que comprueba todo junto: encuentra la versión antigua, trae sus datos, la quita y avisa.

## La app nunca falla en silencio

En el ordenador de tu madre (Windows 10), la app se instaló pero no se abría, y no había forma de saber por qué ([decisión 0012](decisiones/0012-la-app-nunca-falla-en-silencio.md)). No era Node.js: el instalador lleva el suyo dentro, y se comprobó abriendo la app empaquetada sin Node.js.

- [x] `registro.txt` en la carpeta de datos, desde la primera línea: versiones, carpeta de datos, cuánto tarda cada paso, cuándo se ve la ventana, errores de la ventana y del proceso principal, procesos que se cierran de golpe y cuándo se cierra. Si ahí no se puede, en `%APPDATA%\El Taller de Aurora`. Pasado 1 MB se guarda como `registro-anterior.txt` (`electron/app-log.js`).
- [x] La ventana se muestra aunque no esté pintada a los 10 segundos. Volver a abrir la app pone delante la ventana, aunque estuviera oculta (`electron/window.js`).
- [x] Si la ventana se cierra de golpe, se vuelve a cargar sola. Si pasa dos veces seguidas, avisa y se cierra.
- [x] Un fallo inesperado del proceso principal se le dice en español, con dónde está el registro.
- [x] La búsqueda de datos antiguos, que se hace antes de abrir la ventana, se para a los 5 segundos.
- [x] Sin aceleración gráfica: la app no la necesita, y con tarjetas gráficas antiguas es lo que más a menudo deja la ventana sin aparecer.
- [x] Tests unitarios del registro y de la ventana, y E2E del registro, de los errores de la ventana y de la ventana que se recupera. La prueba de la app empaquetada comprueba que lleva el registro.
- [ ] Mandarle a mano el instalador nuevo, porque la que tiene no se abre y no le llegan las actualizaciones. Si sigue sin abrirse, mirar con ella `registro.txt` ([desarrollo.md](desarrollo.md#si-algo-va-mal)).

## El instalador no se queda colgado

Tu madre desinstaló la app y, al volver a instalarla, el instalador se quedó parado a mitad de la barra sin decir nada ([decisión 0013](decisiones/0013-el-instalador-no-se-queda-colgado.md)). El de electron-builder tiene dos sitios donde puede pasar eso:
- mira si la app está abierta con PowerShell, y esa pregunta a veces no vuelve nunca (fallo conocido de electron-builder, #10359);
- al copiar la app, la barra se queda quieta en la mitad, sin decir nada, hasta que acaba.

- [x] Mirar si la app está abierta sin PowerShell (`nsProcess`, que lee la lista de procesos sin abrir ningún programa) y cerrarla sola: por las buenas, y si no, a la fuerza. Solo si ni así se cierra, se lo dice en español (`build/installer.nsh`).
- [x] La ventana del instalador dice lo que hace: «Cerrando…», «Copiando la app. Puede tardar unos minutos…», «Creando los accesos directos…», «Abriendo…».
- [x] `instalacion.txt` en la carpeta de datos, junto a `registro.txt`: cada paso del instalador y del desinstalador, con su hora.
- [x] Prueba que instala de verdad, vuelve a instalar con la app abierta y desinstala (`tests/paquete/instalador.spec.ts`), en GitHub Actions. En tu ordenador se probó con un instalador con otro nombre, también con la carpeta temporal en nombre corto, como en GitHub.
- [ ] Al mandarle el instalador nuevo: que reinicie antes (si el instalador viejo sigue colgado, el nuevo solo lo pone delante), y que espere si pone «Copiando la app». Si se vuelve a parar, mirar con ella `instalacion.txt` ([desarrollo.md](desarrollo.md#si-algo-va-mal)).

## Entrega

- [x] Probar una actualización de verdad en tu ordenador: con la 1.0.0 instalada, fusionar «Clientes con más datos» para que se publique la 1.0.1, y comprobar que llega sola ([desarrollo.md](desarrollo.md#antes-de-dársela-prueba-una-actualización-de-verdad)).
- [ ] Dársela a tu madre ([desarrollo.md](desarrollo.md#primera-instalación-en-el-ordenador-de-tu-madre)) y comprobar con ella, en Copias, que ve sus datos y su versión.

## Fuera de alcance por ahora

- Varios usuarios o sincronización entre ordenadores.
- Facturación o contabilidad oficial.
