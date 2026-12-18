# Documentación del proyecto

Aquí se guardan los planes, las decisiones y el estado del trabajo sobre «El Taller de Aurora - Gestión».

## Dónde estamos

**Fecha:** 18-12-2026
**Fase actual:** [Fase 1](plan.md#fase-1-tests-y-núcleo-de-negocio-) terminada: la lógica de stock, costes, PVP y ventas está en un núcleo probado (`src/libs/domain/`) y se han corregido los fallos de números de la auditoría. La siguiente es la [Fase 2](plan.md#fase-2-almacenamiento-y-proceso-principal): SQLite y actualizar Electron.

**Se puede entregar ya.** Las fases 0 y 1 dejan la app mucho más segura y con los números bien. Como no puedes revisar el ordenador de tu madre, la app busca sola sus datos antiguos y, si no los encuentra, tiene un botón para traerlos (ver [desarrollo.md → Empaquetar e instalar](desarrollo.md#empaquetar-e-instalar-en-el-ordenador-de-tu-madre)).

**Tests:** `npm test` (152 unitarios) y `npm run test:e2e` (14 de extremo a extremo), todos en verde.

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
