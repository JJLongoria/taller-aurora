# 0008. Fichas, ventanas y ayuda: cómo se comporta cada pantalla

- **Fecha:** 2026-12-18
- **Estado:** aceptada

## Contexto

En la Fase 3 se rehicieron casi todas las pantallas para que tu madre pueda usar la app sola, sin llamarte. Algunas soluciones se repiten en toda la app, y si una pantalla nueva no las sigue se nota enseguida:

- Las fichas se veían como formularios apagados, el botón Guardar se desactivaba sin decir por qué y salir sin guardar perdía los cambios en silencio.
- Se abrían ventanas encima de otras (variante → producción → aviso), y con el fondo oscuro no se sabía cuál cerrar.
- La ayuda estaba a medias, con capturas de la versión «Epoxy», y cada página metía otra página dentro.

## Decisión

**Fichas** (las páginas `/<entidad>/:action/:id`):

- Extienden `DetailPage` y su ruta lleva `canDeactivate: [unsavedChangesGuard]`: si hay cambios sin guardar, se pregunta antes de salir.
- En modo consulta se leen como una ficha (clase `ficha`): sin cuadros apagados, con «—» en lo vacío y «Volver» en vez de «Cancelar».
- Guardar nunca se desactiva: `formIsReady` dice qué falta, marca los campos y lleva al primero. Las ventanas con formulario hacen lo mismo.
- Ir de una ficha a otra del mismo tipo carga la nueva (`FreshPageStrategy`).
- Ajustes sigue las mismas reglas, aunque no es una ficha: implementa `canLeave()` (`LeavablePage`) y usa el mismo guard.

**Una ventana cada vez.** Una ventana no abre otra ventana: se cierra y le dice a quien la abrió qué hacer después (por ejemplo, `VariantModalResult.next`), o lleva a otra pantalla con lo necesario en la dirección (una venta nueva con `?product=&variant=`). Solo las preguntas de confirmar pueden salir encima.

**Ayuda:**

- Los temas y su orden están en `src/app/pages/help/help-topics.ts`. Cada tema es una página `<article class="help-topic">`, sin `<app-page>` dentro.
- Cada pantalla enlaza con su tema («¿Cómo funciona?», `help` de `app-page`), y los conceptos difíciles llevan un «?» (`app-help-tip`, o `help` en los campos).
- Las capturas se hacen solas con los datos de demostración (`npm run capturas-ayuda`). Un test unitario comprueba que cada captura que usa la ayuda existe y la hace el generador, y que no quedan capturas sin usar.

## Alternativas descartadas

- **Desactivar Guardar hasta que todo esté bien:** es lo que había, y no explicaba nada.
- **Ventanas encima de ventanas con más contraste:** seguía siendo difícil saber dónde se estaba y cómo volver.
- **Capturas a mano:** se quedan viejas en cuanto cambia un texto, como pasó con las de «Epoxy».
- **Ayuda en una ventana o panel lateral, sin salir de la pantalla:** más trabajo y otra ventana más. Ir a la ayuda desde una ficha con cambios ya pregunta antes de salir.

## Consecuencias

- Una ficha o ventana nueva tiene que seguir estas reglas. La ficha nueva se apoya en `DetailPage`, y su tema de ayuda va en `help-topics.ts`, con su ruta y sus capturas en el generador.
- Al cambiar una pantalla que sale en la ayuda, hay que volver a ejecutar `npm run capturas-ayuda` y revisar el texto del tema.
