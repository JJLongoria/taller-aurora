# Auditoría inicial (18-12-2026)

Revisión completa del código tal como estaba en el commit `a1e507e` («Initial Commit»).
Cada punto tiene un identificador que usa el [plan](plan.md). Las rutas y líneas se refieren a ese commit.

Gravedad: 🔴 se pierden datos o salen números incorrectos · 🟠 fallo visible o riesgo serio · 🟡 mejora

## Resumen

La app compila sin errores (también con Node 24) y la estructura general es razonable. Los problemas importantes son tres:

1. **Los datos están en riesgo.** Se guardan en una carpeta que depende de desde dónde se arranque la app, sin copias y con escrituras que pueden dejar un fichero corrupto. Si eso pasa, la app lo sobrescribe en silencio.
2. **Varios números son incorrectos.** Las compras no suman stock, los ingresos por ventas no llegan al resumen, «Guardar y crear otro» pisa el registro anterior y borrar no deshace nada.
3. **No hay tests**, y la lógica de negocio está repartida por las pantallas, lo que hace muy difícil probarla.

## D. Datos y almacenamiento

| Id | | Problema | Dónde |
|---|---|---|---|
| D1 | 🔴 | La carpeta de datos es `./data`, relativa a **desde dónde se lanza** la app. Un acceso directo, el ejecutable empaquetado o lanzarla desde otra carpeta hacen que «desaparezcan» los datos o que se creen en otro sitio. | `main.js:15` |
| D2 | 🔴 | Cada guardado sobrescribe el fichero directamente (`writeFileSync`). Un corte de luz o un cierre a mitad deja el JSON corrupto. | `main.js:129` |
| D3 | 🔴 | Si un JSON está corrupto, `JSON.parse` lanza un error que el servicio ignora (`catch` vacío). La lista queda vacía, `onLoad` no se emite (pantallas cargando para siempre) y el **siguiente guardado sobrescribe el fichero solo con lo nuevo**: se pierde todo lo anterior. | `main.js:387`, `material.service.ts:31` (igual en los 8 servicios) |
| D4 | 🔴 | Los errores al guardar se ignoran: la usuaria cree que se ha guardado y no es así. | `*.service.ts`, `save()` |
| D5 | 🔴 | No hay copias de seguridad de ningún tipo. | — |
| D6 | 🟠 | `deleteById` con un id que no existe hace `splice(-1, 1)` y **borra el último registro**. `updateById` con un id que no existe pierde el cambio sin avisar. | `material.service.ts:109` (igual en todos) |
| D7 | 🟠 | Las imágenes se guardan con ruta absoluta. Si se mueve la carpeta o se cambia de ordenador, dejan de verse. Los datos de ejemplo ya tienen rutas `D:/Workspace/...` de otro equipo. | `main.js:367` |
| D8 | 🟠 | Las pantallas de edición de materiales, productos y compras modifican directamente el objeto guardado en memoria antes de validar. Si la validación falla o se cancela, el cambio queda en memoria y se guarda con la siguiente operación. | `material-page.component.ts:204`, `product-page.component.ts:221`, `purchase-page.component.ts:242` |
| D9 | 🟡 | `data/` está en git con datos de prueba, y ejecutar la app modifica ficheros versionados. | `data/` |

## L. Lógica de negocio

| Id | | Problema | Dónde |
|---|---|---|---|
| L1 | 🔴 | **Las compras nunca suman stock.** El formulario tiene la casilla «no actualizar cantidad», pero su valor no se copia nunca a `updateMaterialsQuantity`, que queda `undefined`. | `purchase-page.component.ts:241-256` |
| L2 | 🔴 | Los modos de compra «Metros/Unidad» y «Metros cuadrados/Unidad» están rotos: las constantes usan las claves `u/m` y `u/m2`, y el resto del código `m/u` y `m2/u`. No aparecen ni el campo de unidades ni la escala, y el precio por metro sale mal. | `constants.utils.ts:68,80` |
| L3 | 🔴 | Una venta nueva creada desde la pantalla Ventas **no suma unidades vendidas**: `product` y `productVariant` no se asignan nunca y `updateProduct()` sale sin hacer nada. | `sale-page.component.ts:40-41,158` |
| L4 | 🔴 | Editar una venta calcula mal las unidades vendidas y solo tiene en cuenta un producto, aunque una venta puede tener varios. | `sale-page.component.ts:168-174` |
| L5 | 🔴 | **Borrar una compra o una venta no deshace sus efectos** (stock y unidades vendidas). Al editar una compra, la cantidad antigua solo se resta si la nueva también actualiza stock, y los precios nunca se revierten. | `purchases-page`, `sales-page`, `purchase-page.component.ts:317-351` |
| L6 | 🔴 | **El resumen de inicio nunca suma los ingresos por ventas**: filtra las ventas por `paid: true`, un campo que las ventas no tienen. Ingresos y beneficio salen mal. | `summary.component.ts:78` |
| L7 | 🔴 | **«Guardar y crear otro» en Materiales y Productos pisa el registro anterior.** Se reutiliza el mismo objeto: el segundo guardado modifica el primero y lo vuelve a añadir con otro id. | `material-page.component.ts:174`, `product-page.component.ts:192` |
| L8 | 🔴 | El stock mínimo (`minThreshold`) no se guarda nunca, así que el aviso de «materiales a comprar» solo salta cuando el stock llega a 0. | `material-page.component.ts:181-216` |
| L9 | 🟠 | Precio mínimo y máximo: un material nuevo empieza con mínimo 0 y una compra nunca lo actualiza (`0 > x` siempre es falso). El máximo solo sube, y el coste usa siempre el precio más caro que se haya pagado. Puede ser intencionado (prudente), pero no se explica en ningún sitio. Los datos de ejemplo ya tienen un mínimo mayor que el máximo. | `purchase-page.component.ts:301-306` |
| L10 | 🟠 | Si se borra un material o una herramienta que usa un producto, «Añadir producción» falla (`findById` devuelve `undefined`) y el coste del producto ignora en silencio lo borrado, así que sale **más barato de lo real**. Al borrar no se avisa de que está en uso. | `add-production-modal.component.ts:80-95`, `product-variant-modal.component.ts:222` |
| L11 | 🟠 | Encargos: al marcarlo como entregado se suman unidades vendidas, pero no se descuenta material ni se registra producción. Si se marca «pagado» desde el formulario de edición, no se suma nada. | `order-delivered-modal.component.ts:89`, `order-page.component.ts:151` |
| L12 | 🟠 | En la ficha de variante, «Añadir producción» y «Añadir venta» no esperan a que se cierre el diálogo, así que los datos que se ven no se refrescan. | `product-variant-modal.component.ts:239-263` |
| L13 | 🟠 | `CoreUtils.sort` descarta el resultado de la ordenación y devuelve la lista sin ordenar. «Productos más vendidos» y «Próximos encargos» salen desordenados. | `core.utils.ts:187` |
| L14 | 🟡 | Las fechas se guardan a medianoche UTC y se comparan con la hora actual: un encargo que se entrega hoy aparece como retrasado. | `summary.component.ts:66` |
| L15 | 🟡 | Hay números de encargo duplicados en los datos (un registro antiguo sin `number`). | `data/orders.json` |
| L16 | 🟡 | `MathUtils.round(x, 0)` redondea a 2 decimales. `MathUtils.average` sobre objetos devuelve `NaN`. | `math.utils.ts:16,55` |
| L17 | 🟡 | Al cerrar una notificación se cierran todas: `remove` filtra con una función que no devuelve nada. | `notification.service.ts:127` |
| L18 | 🟠 | El indicador de carga de inicio usa `&&` en lugar de `\|\|`: el resumen se calcula antes de que estén todos los datos y puede mostrar ceros justo al arrancar. | `home-page.component.ts:85` |
| L19 | 🟡 | El PVP sugerido es coste × 1,1 × 3, con los dos números fijos en el código y repetidos en `order-page`. | `product.service.ts:155-159`, `order-page.component.ts:195` |
| L20 | 🟡 | `find()` construye una cadena y la evalúa con `eval`. Una búsqueda vacía no devuelve nada. | `*.service.ts`, `find()` |

## T. Técnico

| Id | | Problema |
|---|---|---|
| T1 | 🟠 | Angular 14 (sin soporte desde noviembre de 2023) y Electron 20 (sin soporte desde 2023, con un Chromium antiguo). La ventana tiene `nodeIntegration: true` y `contextIsolation: false`. |
| T2 | 🟠 | No hay tests reales: hay 80 `*.spec.ts` generados y vacíos, y faltan `karma.conf.js` y `src/test.ts`, así que `ng test` ni arranca. |
| T3 | 🟠 | La lógica de negocio (stock, precios) está repartida por componentes y modales, sin poder probarse por separado. Los 8 servicios son copias casi idénticas. |
| T4 | 🟡 | El empaquetado usa `electron-packager` 13 (de 2019): no hay instalador, acceso directo ni icono `.ico`. |
| T5 | 🟡 | `main.js` expone `readFile`, `writeFile` y `watchFile` sobre **cualquier** ruta del disco y tiene código muerto que ni funcionaría (`FileChecker` no existe). |
| T6 | 🟠 | La ventana tiene un mínimo de 1200×900, así que no cabe en un portátil de 1366×768 ni en una pantalla Full HD con escalado al 150 % (1280×720 útiles). |
| T7 | 🟡 | El README es la plantilla de Angular CLI («SpocTravel»). |
| T8 | 🟡 | El CSS del spinner supera el límite de tamaño (aviso en cada compilación). |

## U. Experiencia de uso

Rutas relativas a `src/app/`.

### Fallos visibles

| Id | | Problema | Dónde |
|---|---|---|---|
| U1 | 🔴 | **Al borrar no hay botón «Cancelar».** Todos los borrados usan `alert()`, que oculta Cancelar. Como Esc y el clic fuera están desactivados, la única salida es una X pequeña. Es muy fácil borrar sin querer. | `notification-modal.component.html:8`, `*-page.component.ts`, `deleteX()` |
| U2 | 🔴 | **No se puede entrar en la Ayuda**: el enlace del menú está comentado, aunque la propia ayuda dice que «siempre» está disponible. | `header.component.html:88-94` |
| U3 | 🟠 | La ayuda de Productos, Clientes y Encargos muestra «...works!» y la de Ventas está vacía. La ayuda que existe describe un campo «Id» que ya no está y usa capturas con el nombre antiguo «Epoxy». | `pages/help/pages/*` |
| U4 | 🟠 | El precio medio se calcula sin paréntesis (`bajo + alto / 2`). | `material-page.component.ts:192`, `purchase-material-selector.component.html:37` |
| U5 | 🟠 | Textos equivocados: al borrar una venta dice «herramienta»; en compras y encargos muestra el id interno en lugar del nombre; aparece «Producto eliminada». | `sales-page.component.ts:152-160`, `purchases-page.component.ts:158`, `orders-page.component.ts:194`, `products-page.component.ts:173` |
| U6 | 🟠 | Números con formato inglés y decimales sin sentido: «3.00» unidades, euros sin formato en el resumen y 3 decimales en encargos. | `datatable.component.ts:259`, `summary.component.html`, `order-page.component.ts:196` |
| U7 | 🟡 | La ayuda del campo «Fecha de venta» es la del precio; en Producción la ayuda solo repite la etiqueta. | `add-sales-modal.component.html:22`, `add-production-modal.component.html:8` |
| U8 | 🟡 | Erratas: «Entrga», «Agostarse», «kW/h», «eliminar los duplicados», y más de 15 en las páginas de ayuda. | varios |
| U9 | 🟡 | Restos de desarrollo: campo «Id» visible en Categoría, pie de página vacío, textos en inglés («Mimimize», «Close»), `console.log`, `lang="en"`. | `category-modal`, `footer`, `title-bar`, `summary`, `index.html` |
| U10 | 🟡 | El mensaje «No hay productos vendidos» del resumen no sale nunca, porque cuenta también los productos con 0 ventas. | `summary.component.ts:92-99` |

### Usabilidad

**Navegación e inicio**
- U11. El menú no marca en qué sección se está.
- U12. Con los datos vacíos, la portada solo enseña ceros. No hay «primeros pasos» que indiquen por dónde empezar.
- U13. El resumen identifica los encargos por «E-00000001» en lugar de mostrar el cliente y la descripción.

**Listas**
- U14. Ninguna lista tiene buscador, aunque las columnas para ello ya están reservadas.
- U15. Ver, Editar y Eliminar están escondidos tras una flecha de 24 px.
- U16. La paginación se muestra aunque haya una sola página. Cuando no hay resultados, no sale ningún mensaje ni un botón para crear el primero.
- U17. En Productos, «Precio mínimo/máximo/medio» son en realidad **costes**.

**Formularios**
- U18. **El botón Guardar se desactiva sin decir por qué**, y los errores solo aparecen después de tocar cada campo.
- U19. La URL del vendedor es obligatoria, aunque en una tienda física no existe.
- U20. **No se pueden escribir decimales con coma**: los campos son `type="number"`.
- U21. **El PVP sugerido no aparece en ninguna pantalla de producto.** En la variante, «Precio (€)» es en realidad el coste.
- U22. En los encargos, el precio de venta se calcula solo y no se puede cambiar por el precio acordado con la clienta.
- U23. Un material nuevo no admite precio inicial: los campos de precio son de solo lectura.
- U24. Jerga: «Precio relativo», «Escala» con decagramos y hectogramos, «Gramos/Unidad», y casillas en negativo («No actualizar...»).
- U25. La ficha de cliente solo tiene Nombre y Alias: faltan teléfono, email, dirección y notas.
- U26. No sale ningún mensaje tras guardar, «Cancelar» no avisa si hay cambios sin guardar y en modo consulta debería decir «Volver».
- U27. Terminología inconsistente: «Pedido» frente a «Encargo» y «Variación» frente a «Variante».
- U28. Hay botones que son solo un icono, sin texto ni tooltip, y pulsar el texto de una casilla no la marca.
- U29. Se abren ventanas encima de otras ventanas (variante → producción, venta o imagen).

**Ayuda**
- U30. Temas que faltan:
  - orden de los primeros pasos;
  - **cómo se calcula el precio**;
  - qué descuenta la producción;
  - qué pasa al borrar;
  - **copias de seguridad**.
- U31. Cada página de ayuda mete un `<app-page>` dentro de otro, así que el título y los márgenes salen duplicados.

**Accesibilidad**
- U32. Todo el texto está forzado a 14 px y algunas etiquetas a 10 px. Conviene subir a 16 px.
- U33. El menú es gris sobre fondo #222, con un contraste de unos 3,5:1, por debajo del mínimo recomendado (4,5:1).
- U34. La ventana mínima no cabe en pantallas habituales (ver T6): quedan cortados los botones de guardar.

### Tono de los mensajes

Algunos errores se dirigen a ella como «Mami, ... 😋» (`purchase-page.component.ts:161,179,186`, `product-variant-modal.component.ts:114`). Es algo intencionado y cercano, pero esos mensajes no dicen **qué** material es el que falla. Hay que decidir si se mantiene el tono (ver decisiones).
