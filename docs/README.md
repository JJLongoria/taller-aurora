# Documentación del proyecto

Aquí se guardan los planes, las decisiones y el estado del trabajo sobre «El Taller de Aurora - Gestión».

## Dónde estamos

**Fecha:** 19-12-2026
**Fase actual:** las cuatro fases del plan están terminadas. La [Fase 4](plan.md#fase-4-actualización-técnica-y-distribución) dejó:
- Angular 22 (antes 14);
- un instalador de Windows de un clic;
- actualizaciones automáticas desde GitHub, que se instalan al cerrar la app después de una copia de seguridad.

Después se añadieron [pruebas y publicación en GitHub](plan.md#pruebas-y-publicación-en-github) ([decisión 0010](decisiones/0010-integracion-y-publicacion-continuas.md)):
- cada pull request contra `main` pasa todas las pruebas en un Windows de GitHub;
- cada cambio que llega a `main` se prueba y, si pasa, se publica solo como versión nueva.

La primera ejecución en GitHub acabó en verde y publicó la **versión 1.0.0** en GitHub Releases. Ya está instalada en tu ordenador.

**En curso:** [clientes con más datos](plan.md#clientes-con-más-datos), en la rama `improve_customers`. La ficha del cliente va por apartados y tiene datos nuevos: tienda y NIF, otro teléfono, Instagram, la dirección por partes, el cumpleaños, cómo te conoció y las medidas. Además lleva el resumen de sus encargos, y el inicio avisa de los cumpleaños. Está hecho y probado; falta fusionarlo.

Lo siguiente es la [entrega](plan.md#entrega):
1. fusionar la rama: se publicará la 1.0.1, y con ella se prueba que la actualización le llega sola a la 1.0.0 instalada;
2. darle a tu madre la app ([cómo](desarrollo.md#primera-instalación-en-el-ordenador-de-tu-madre)).

**Todavía no se entrega:** la app se le da a tu madre cuando esté pulida. Lo que no puede fallar es traer los datos de la versión antigua (la carpeta `data/`). Eso lo comprueban las pruebas E2E y las de la app empaquetada, en cada pull request y en cada cambio en `main`. **Desde que la tenga instalada, lo que llegue a `main` le llega a ella.**

**Tests:** `npm test` (265 unitarios), `npm run test:e2e` (29 de extremo a extremo) y `npm run test:paquete` (4 de la app empaquetada, también una actualización), todos en verde en tu ordenador. Las capturas de la ayuda se rehacen con `npm run capturas-ayuda`. Publicar: lo hace GitHub al llegar un cambio a `main` ([cómo](desarrollo.md#publicar-una-versión-nueva)).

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
