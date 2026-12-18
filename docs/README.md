# Documentación del proyecto

Aquí se guardan los planes, las decisiones y el estado del trabajo sobre «El Taller de Aurora - Gestión».

## Dónde estamos

**Fecha:** 18-12-2026
**Fase actual:** [Fase 2](plan.md#fase-2-almacenamiento-y-proceso-principal-) terminada. Los datos están en una base de datos SQLite (`datos/taller.db`) y cada operación se guarda entera o no se guarda. Queda apuntado cada movimiento del almacén, las fotos se guardan por su nombre y la app va en Electron 45 con la ventana aislada del disco ([decisión 0007](decisiones/0007-sqlite-como-almacen-de-documentos.md)). La siguiente es la [Fase 3](plan.md#fase-3-experiencia-de-uso): experiencia de uso.

**Se puede entregar ya.** Al abrir la versión nueva, la app pasa sola a la base de datos lo que hubiera guardado con la versión anterior y guarda los ficheros antiguos en `datos/version-anterior/`. Si viene de la versión antigua, busca sus datos como antes. Ver [desarrollo.md → Empaquetar e instalar](desarrollo.md#empaquetar-e-instalar-en-el-ordenador-de-tu-madre).

**Tests:** `npm test` (196 unitarios) y `npm run test:e2e` (17 de extremo a extremo), todos en verde. El `.exe` empaquetado también se ha probado con los datos antiguos de ejemplo.

## Documentos

| Documento | Para qué sirve |
|---|---|
| [plan.md](plan.md) | Hoja de ruta por fases, con el estado de cada tarea. **Empieza por aquí.** |
| [auditoria-2026-12-18.md](auditoria-2026-12-18.md) | Todos los fallos y riesgos encontrados en la revisión inicial, con su ubicación en el código. |
| [decisiones/](decisiones/) | Un fichero por cada decisión importante: qué se decidió, por qué y qué alternativas se descartaron. |
| [desarrollo.md](desarrollo.md) | Cómo preparar el entorno, comandos, tests, dónde están los datos y cómo instalar la app en el ordenador de tu madre. |

## Cómo mantener esta carpeta

- Al terminar una tarea, márcala en `plan.md` y actualiza «Dónde estamos».
- Cada decisión que cueste deshacer (almacenamiento, framework, formato de datos...) lleva su fichero en `decisiones/`, numerado: `0001-titulo.md`, `0002-titulo.md`...
- Las auditorías no se reescriben: si se hace otra revisión, va en un fichero nuevo con su fecha.
