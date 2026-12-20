# 0013. El instalador no se queda colgado: sin PowerShell, diciendo lo que hace y con su registro

- **Fecha:** 2026-12-20
- **Estado:** aceptada

## Contexto

- Tu madre desinstaló la app y la volvió a instalar. El instalador se quedó parado **a mitad de la barra**, sin decir nada.
- El instalador lo genera electron-builder (26.18), con sus plantillas NSIS ([decisión 0009](0009-instalador-y-actualizaciones.md)). Mirándolas, hay dos sitios donde puede pasar eso:
  1. **Al mirar si la app está abierta**, antes de copiar nada. Abre PowerShell tres veces y pregunta a Windows por todos los procesos (`Get-CimInstance Win32_Process`), sin límite de tiempo y sin decir nada en pantalla. A veces esa pregunta no vuelve nunca, y el instalador espera para siempre: es un fallo conocido y sin arreglar ([electron-builder #10359](https://github.com/electron-userland/electron-builder/issues/10359), de octubre de 2026). Durante una actualización, además, puede dejar la app desinstalada.
  2. **Al copiar la app** (unos 300 MB). Primero escribe el paquete comprimido, y la barra avanza hasta la mitad. Después lo descomprime y lo copia a su sitio, y la barra **se queda quieta justo en la mitad** hasta que acaba. En tu ordenador son segundo y medio (se comprobó con capturas de la ventana). En un ordenador más antiguo, con el antivirus revisando cada fichero, pueden ser minutos. Y la ventana solo dice «Instalando, por favor espere...».
- No se sabe cuál de los dos le pasó: el instalador no apunta nada en ningún sitio.

## Decisión

Un fichero `build/installer.nsh`, que electron-builder incluye solo, cambia tres cosas del instalador y del desinstalador. No se toca ninguna plantilla de electron-builder: solo se usan los puntos de enganche que ofrece (`customCheckAppRunning`, `customUnInstallCheck`, `customFiles_x64`, `customInstall` y `customUnInstall`).

1. **Mirar si la app está abierta sin PowerShell.** Lo hace `nsProcess`, un plugin que ya trae electron-builder: lee la lista de procesos de Windows directamente, sin abrir ningún programa, así que no se puede quedar esperando.
   - Si está abierta, la cierra sin preguntar: primero como al pulsar la X y, si a los 5 segundos sigue, a la fuerza. Quien instala quiere la versión nueva, y los datos se guardan al momento.
   - Al actualizarse sola, antes le da 10 segundos para que se cierre ella (al cerrarse hace una copia de los datos).
   - Solo si ni así se cierra, lo dice en español, encima de todo: que la cierre y pulse «Reintentar», o que reinicie el ordenador.
2. **Decir lo que está haciendo** en la ventana del instalador: «Cerrando El Taller de Aurora…», «Copiando la app. Puede tardar unos minutos…», «Creando los accesos directos…» y «Abriendo El Taller de Aurora…». Así, si la barra se para en la mitad, sabe que tiene que esperar.
3. **Apuntar cada paso, con la hora,** en `instalacion.txt`, junto a `registro.txt` ([decisión 0012](0012-la-app-nunca-falla-en-silencio.md)): en `Documentos\El Taller de Aurora`, o en `TALLER_DATA_DIR` en las pruebas.
   - Se apuntan la versión, la de Windows, con qué opciones se abrió, si ya había una versión instalada, si la app estaba abierta, cuándo empieza a copiar y cuándo acaba, y cuándo termina. Del desinstalador, lo mismo.
   - Está en UTF-16, que es lo que NSIS escribe bien con tildes. El Bloc de notas lo abre sin problema.
   - Pasados 256 KB empieza de cero.
   - Si no puede escribirlo, la instalación sigue igual.
4. **Una prueba que instala de verdad** (`tests/paquete/instalador.spec.ts`):
   - instala sin ventana;
   - abre la app instalada y vuelve a instalar encima, y comprueba que la cierra sola por las buenas;
   - desinstala;
   - comprueba los accesos directos, el registro de Windows, que los datos no se tocan y lo que queda apuntado.

   Como escribe en el registro de Windows y en el Escritorio, solo se ejecuta en GitHub Actions o con `TALLER_PROBAR_INSTALADOR=1`. Y se niega si la app ya está instalada en ese ordenador, porque el instalador la quitaría. En tu ordenador se prueba con un instalador hecho con otro nombre ([cómo](../desarrollo.md#probar-el-instalador)).

## Alternativas descartadas

- **Esperar a que lo arregle electron-builder:** el fallo lleva dos meses abierto, y su arreglo seguramente sería ponerle un límite de tiempo a PowerShell. Seguiría abriendo PowerShell, que además es justo lo que vigilan algunos antivirus en un instalador sin firmar.
- **Usar `tasklist` en vez de PowerShell**, que es lo que hace electron-builder cuando no hay PowerShell: también abre otro programa y espera a que acabe.
- **Mostrar el avance real de la copia (un porcentaje):** habría que reescribir la plantilla de electron-builder que descomprime, que no tiene punto de enganche. El texto «Puede tardar unos minutos» basta para que espere.
- **Un instalador sin comprimir**, que copia más rápido: pesaría unos 300 MB en vez de 115, y se lo tienes que mandar a mano.
- **Firmar el instalador:** haría que Windows y los antivirus desconfíen menos de él, y se copiaría más deprisa. Pero cuesta dinero cada año y hay que acreditar quién eres. Queda como opción si los antivirus siguen dando guerra.

## Consecuencias

- El instalador ya no abre PowerShell en ningún momento. El desinstalador tampoco, desde esta versión. El de las versiones ya instaladas sí, porque se lleva dentro: al actualizar desde la 1.0.2 o anteriores, el instalador nuevo sigue usando el desinstalador viejo, una vez.
- Si la app está abierta al instalar, se cierra sin preguntar. Lo que estuviera escribiendo en una ficha sin guardar se pierde.
- `instalacion.txt` es un fichero más en la carpeta de datos, como `registro.txt`. Lleva rutas de carpetas del ordenador, pero ningún dato del taller.
- Si el instalador se vuelve a quedar parado, `instalacion.txt` dice en qué paso y desde qué hora. Y si no existe, es que no llegó ni a empezar: lo paró Windows o un antivirus.
- Si electron-builder cambia los nombres de sus puntos de enganche, la prueba que instala de verdad falla en GitHub, porque no encuentra lo apuntado.
