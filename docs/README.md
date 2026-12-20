# Documentación del proyecto

Aquí se guardan los planes, las decisiones y el estado del trabajo sobre «El Taller de Aurora - Gestión».

## Dónde estamos

**Fecha:** 20-12-2026
**Fase actual:** las cuatro fases del plan están terminadas. La [Fase 4](plan.md#fase-4-actualización-técnica-y-distribución) dejó:
- Angular 22 (antes 14);
- un instalador de Windows de un clic;
- actualizaciones automáticas desde GitHub, que se instalan al cerrar la app después de una copia de seguridad.

Después se añadieron [pruebas y publicación en GitHub](plan.md#pruebas-y-publicación-en-github) ([decisión 0010](decisiones/0010-integracion-y-publicacion-continuas.md)):
- cada pull request contra `main` pasa todas las pruebas en un Windows de GitHub;
- cada cambio que llega a `main` se prueba y, si pasa, se publica solo como versión nueva.

La primera ejecución en GitHub acabó en verde y publicó la **versión 1.0.0** en GitHub Releases, que instalaste en tu ordenador. Después, [clientes con más datos](plan.md#clientes-con-más-datos) se publicó como la **1.0.1**, y la actualización le llegó sola a la 1.0.0: la actualización de verdad está probada.

[Quitar la versión antigua](plan.md#quitar-la-versión-antigua) ([decisión 0011](decisiones/0011-quitar-la-version-antigua.md)) se publicó como la **1.0.2**. Al abrirse, la app busca la versión antigua, y si sus datos ya se trajeron, la manda a la Papelera con una copia de sus datos.

**Ya se la has dado a tu madre**, pero en su ordenador (Windows 10) no se abre, y no había forma de saber por qué. No es Node.js: el instalador lleva el suyo dentro. Después la desinstaló, y al volver a instalarla el instalador se quedó parado a mitad de la barra, sin decir nada.

**En curso**, hecho y probado, falta fusionarlo:
- [La app nunca falla en silencio](plan.md#la-app-nunca-falla-en-silencio) ([decisión 0012](decisiones/0012-la-app-nunca-falla-en-silencio.md)). Lleva un registro (`registro.txt` en la carpeta de datos), la ventana se ve aunque tarde, se recupera sola si se cierra de golpe y funciona sin aceleración gráfica.
- [El instalador no se queda colgado](plan.md#el-instalador-no-se-queda-colgado) ([decisión 0013](decisiones/0013-el-instalador-no-se-queda-colgado.md)). Mira si la app está abierta sin PowerShell (un fallo conocido de electron-builder lo podía dejar esperando para siempre), dice lo que hace («Copiando la app. Puede tardar unos minutos…») y lo apunta en `instalacion.txt`.

Después, **mandarle a mano el instalador nuevo**, porque la versión que tiene no se abre y no le llegan las actualizaciones. Que reinicie antes de abrirlo. Si algo vuelve a fallar, `instalacion.txt` y `registro.txt` dirán dónde ([qué mirar](desarrollo.md#si-algo-va-mal)).

Lo que no puede fallar es traer los datos de la versión antigua (la carpeta `data/`). Eso lo comprueban las pruebas E2E y las de la app empaquetada, en cada pull request y en cada cambio en `main`. **Lo que llegue a `main` le llega a ella**, en cuanto la app le funcione.

**Tests:** `npm test` (291 unitarios), `npm run test:e2e` (32 de extremo a extremo) y `npm run test:paquete` (4 de la app empaquetada, también una actualización, y 1 que instala de verdad, solo en GitHub), todos en verde en tu ordenador; la que instala, con un instalador con otro nombre. Las capturas de la ayuda se rehacen con `npm run capturas-ayuda`. Publicar: lo hace GitHub al llegar un cambio a `main` ([cómo](desarrollo.md#publicar-una-versión-nueva)).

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
