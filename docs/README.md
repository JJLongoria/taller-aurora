# Documentación del proyecto

Aquí se guardan los planes, las decisiones y el estado del trabajo sobre «El Taller de Aurora - Gestión».

## Dónde estamos

**Fecha:** 19-12-2026
**Fase actual:** las cuatro fases del plan están terminadas. La [Fase 4](plan.md#fase-4-actualización-técnica-y-distribución) dejó:
- Angular 22 (antes 14);
- un instalador de Windows de un clic;
- actualizaciones automáticas desde GitHub, que se instalan al cerrar la app después de una copia de seguridad.

Lo siguiente es la [entrega](plan.md#entrega):
1. probar una actualización de verdad en tu ordenador;
2. darle a tu madre la versión 1.0.0 ([cómo](desarrollo.md#primera-instalación-en-el-ordenador-de-tu-madre)).

**Todavía no se entrega:** la app se le da a tu madre cuando esté pulida, en una sola versión. Lo que no puede fallar es traer los datos de la versión antigua (la carpeta `data/`). Eso lo comprueban las pruebas E2E en cada cambio, y `npm run test:paquete` con la app empaquetada.

**Tests:** `npm test` (239 unitarios), `npm run test:e2e` (27 de extremo a extremo) y `npm run test:paquete` (4 de la app empaquetada, también una actualización), todos en verde. Las capturas de la ayuda se rehacen con `npm run capturas-ayuda`. Publicar una versión: `npm run release` ([cómo](desarrollo.md#publicar-una-versión-nueva)).

## Documentos

| Documento | Para qué sirve |
|---|---|
| [plan.md](plan.md) | Hoja de ruta por fases, con el estado de cada tarea. **Empieza por aquí.** |
| [auditoria-2026-12-18.md](auditoria-2026-12-18.md) | Todos los fallos y riesgos encontrados en la revisión inicial, con su ubicación en el código. |
| [decisiones/](decisiones/) | Un fichero por cada decisión importante: qué se decidió, por qué y qué alternativas se descartaron. |
| [desarrollo.md](desarrollo.md) | Cómo preparar el entorno, comandos, tests, dónde están los datos, cómo instalar la app en el ordenador de tu madre y cómo publicar versiones nuevas. |

## Cómo mantener esta carpeta

- Al terminar una tarea, márcala en `plan.md` y actualiza «Dónde estamos».
- Cada decisión que cueste deshacer (almacenamiento, framework, formato de datos...) lleva su fichero en `decisiones/`, numerado: `0001-titulo.md`, `0002-titulo.md`...
- Las auditorías no se reescriben: si se hace otra revisión, va en un fichero nuevo con su fecha.
