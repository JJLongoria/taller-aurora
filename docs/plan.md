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

## Fase 3: experiencia de uso

Objetivo: que tu madre pueda usarla sola, sin llamarte.

- [ ] Pantalla de inicio útil: qué hacer hoy (encargos próximos y retrasados, materiales por comprar) y accesos directos a las acciones frecuentes.
- [ ] Primeros pasos guiados la primera vez que se abre la app (orden: materiales → herramientas → productos → compras, ventas y encargos).
- [ ] Ayuda contextual: un «?» junto a cada concepto difícil (escala, precio por unidad, amortización, coste estimado, PVP).
- [ ] Mensajes de validación que dicen qué falta y por qué el botón Guardar está desactivado.
- [~] Decimales con coma, importes en formato español (1.234,50 €). Hecho en el resumen de inicio y en los avisos; faltan las tablas y los formularios (por ejemplo, el precio medio de la lista de materiales sale sin redondear: `1700.0731675 €/Litro`).
- [~] Al borrar, explicar las consecuencias («este material se usa en 3 productos»). Hecho para materiales, herramientas, compras y ventas.
- [ ] Simplificar conceptos: revisar precio mínimo/máximo, modos de compra «por unidad» y nombres técnicos.
- [ ] Enlazar cada etiqueta de formulario con su campo: pulsar la etiqueta lleva al campo, y es mejor para la accesibilidad y para los tests.
- [ ] Revisión completa de la ayuda: capturas actualizadas, tema de copias de seguridad y de cómo se calcula el precio.
- [ ] El botón de cerrar (×) de los diálogos casi no se ve con el tema oscuro.
- [ ] El resto de puntos U* de la auditoría.

## Fase 4: actualización técnica y distribución

- [ ] Angular 14 → versión actual, de una versión mayor en una, con los tests E2E como red (T1).
- [ ] Instalador de Windows con `electron-builder`: acceso directo en el escritorio, icono y desinstalador (T4).
- [ ] Actualizaciones automáticas, para que no tengas que ir a su ordenador a instalar cada versión. Ya no es opcional: no puedes ir a su ordenador.
- [x] README real del proyecto (T7). Hecho en la Fase 0.

## Fuera de alcance por ahora

- Varios usuarios o sincronización entre ordenadores.
- Facturación o contabilidad oficial.
