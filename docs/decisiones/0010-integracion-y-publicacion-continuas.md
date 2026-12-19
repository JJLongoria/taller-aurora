# 0010. Pruebas en cada pull request y publicación automática al cambiar main

- **Fecha:** 2026-12-19
- **Estado:** aceptada (cambia el punto 3 de la [0009](0009-instalador-y-actualizaciones.md): publicar ya no es a mano)

## Contexto

- Con la [0009](0009-instalador-y-actualizaciones.md), publicar una versión era a mano:
  1. subir el número en `package.json`;
  2. tener un token de GitHub en tu ordenador;
  3. ejecutar `npm run release`;
  4. publicar el borrador en GitHub.

  Son muchos pasos, y es fácil saltarse uno.
- Quieres que cada pull request contra `main` se pruebe entera, también la app empaquetada. Y que cada cambio que llegue a `main`, por una pull request o subido directamente, se publique solo.
- Las pruebas E2E y las de la app empaquetada necesitan Windows, porque el instalador y la app empaquetada son de Windows.
- El repositorio es público: GitHub Actions es gratis, también en Windows.

## Decisión

1. **Un workflow de GitHub Actions** (`.github/workflows/ci.yml`) en `windows-latest`, con la hora de España. Las pruebas son `npm test`, `npm run test:e2e` y `npm run test:paquete`.
   - **En cada pull request contra `main`:** todas las pruebas. No publica nada.
   - **En cada cambio en `main`:** las mismas pruebas, ya con el número de la versión nueva. Si pasan, publica en GitHub Releases el instalador que acaba de probar, con su `.blockmap` y `latest.yml`. Crea la etiqueta `v<versión>` en ese commit.
   - Las publicaciones van de una en una.
2. **El número de versión lo pone el workflow** (`.github/scripts/next-version.js`, con tests):
   - Sube el último número de la última versión publicada: 1.0.4 → 1.0.5.
   - Para un salto mayor, se pone a mano en `package.json` (1.1.0, 2.0.0) y se usa si es mayor que la última publicada.
   - `package.json` no se cambia en el repositorio: la versión de verdad está en las etiquetas, en GitHub Releases y en Copias.
3. **No todo lo que llega a `main` se publica:**
   - Un cambio que, desde la última versión, solo toca `docs/`, `tests/`, `.github/`, los `.md` de la raíz o la configuración de las pruebas se prueba, pero no se publica. La app sería la misma, y a tu madre le saldría el aviso de versión nueva para nada.
   - Un commit que ya tiene versión no se publica otra vez.
   - Un commit más antiguo que la última versión publicada no se publica.
   - Con `[skip ci]` en el mensaje del commit, ni se prueba ni se publica.
4. **Se publica con el token del propio workflow** (`GITHUB_TOKEN`), con permiso de escritura solo en el paso que publica. Ya no hace falta un token personal.
   - Las pruebas, que instalan y ejecutan las dependencias de npm, solo pueden leer el repositorio.
   - `gh release create` sube los ficheros a un borrador y lo publica al final, así que la app nunca ve una versión a medias.
5. En GitHub, una prueba E2E que falla se repite una vez. Si pasa a la segunda, Playwright la marca como «flaky», así que se ve.

## Alternativas descartadas

- **Que electron-builder publique en el workflow** (`--publish always`): habría que hacer el instalador otra vez después de las pruebas, o publicarlo antes de probarlo. Con `gh`, se publica exactamente el instalador probado.
- **Que el workflow suba el número en `package.json` con un commit propio:** tu `main` local se quedaría atrás después de cada publicación, y tendrías que hacer `pull` antes de cada commit. Además chocaría con las reglas de protección de la rama.
- **Herramientas de versiones como semantic-release o release-please:** piden escribir los commits con un formato fijo, o fusionar una pull request de versión. Es demasiado para un proyecto de una persona.
- **Seguir con borradores que publicas tú:** es lo que había. Pediste que se publique solo.
- **Probar en Linux:** es más rápido, pero el instalador y la app empaquetada son de Windows, y es donde los usa tu madre.

## Consecuencias

- **Desde que tu madre tenga la app instalada, lo que llegue a `main` le llega a ella**, la próxima vez que abra la app con internet. Trabaja en una rama y fusiona cuando esté listo. Para subir algo a `main` sin publicar, usa `[skip ci]`.
- **Si falla una prueba, no se publica nada.** GitHub te avisa por correo, y en la ejecución quedan las trazas de Playwright (`pruebas-fallidas`).
- **Quien pueda subir a `main` puede mandarle una versión a tu madre.** Antes hacía falta poder publicar en Releases; ahora basta con subir a `main`. Protege la cuenta de GitHub con verificación en dos pasos.
- **Cada ejecución tarda unos minutos**, más que en tu ordenador: el runner de Windows es más lento y hace el instalador. Las cachés de npm, Electron y electron-builder lo acortan a partir de la segunda vez.
- **El workflow no se puede probar en tu ordenador.** Su lógica sí está probada: el número de versión y cuándo se publica, con tests unitarios y un repositorio git de verdad. El resto se comprueba en su primera ejecución en GitHub.
- **Si se reescribe la historia de `main`** (un `push --force`), la última versión publicada puede dejar de ser anterior al commit nuevo, y el workflow no publica: lo dice en el resumen de la ejecución. Habría que publicar esa versión a mano.
- Si algún día el repositorio pasa a privado, los minutos de Windows cuentan el doble. Además, las actualizaciones dejarían de llegar (ver la [0009](0009-instalador-y-actualizaciones.md)).
