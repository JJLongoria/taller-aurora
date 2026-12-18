# Documentación del proyecto

Aquí se guardan los planes, las decisiones y el estado del trabajo sobre «El Taller de Aurora - Gestión».

## Dónde estamos

**Fecha:** 18-12-2026
**Fase actual:** la [Fase 3](plan.md#fase-3-experiencia-de-uso-) (experiencia de uso) está terminada: fallos que se ven, listas, formularios y fichas, inicio con primeros pasos, la ayuda entera (12 temas, con capturas hechas solas y un «¿Cómo funciona?» en cada pantalla) y lectura y accesibilidad. Lo siguiente es la [Fase 4](plan.md#fase-4-actualización-técnica-y-distribución): actualizar Angular, el instalador y las actualizaciones automáticas.

**Todavía no se entrega:** la app se le da a tu madre cuando esté pulida, en una sola versión. Lo que no puede fallar es traer los datos de la versión antigua (la carpeta `data/`): eso lo comprueban las pruebas E2E en cada cambio.

**Tests:** `npm test` (231 unitarios) y `npm run test:e2e` (26 de extremo a extremo), todos en verde. Las capturas de la ayuda se rehacen con `npm run capturas-ayuda`.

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
