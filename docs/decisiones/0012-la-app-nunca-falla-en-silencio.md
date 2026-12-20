# 0012. La app nunca falla en silencio: registro, ventana que siempre se ve y sin aceleración gráfica

- **Fecha:** 2026-12-20
- **Estado:** aceptada

## Contexto

- Tu madre instaló la app en su ordenador, con Windows 10. Al hacer doble clic en el icono, no pasaba nada.
- No había forma de saber por qué:
  - La app no apuntaba nada en ningún sitio. Los mensajes del proceso principal solo salían por la consola, y solo en desarrollo.
  - La ventana se crea oculta y se muestra cuando está pintada (`ready-to-show`). Si eso no llega, la app queda abierta pero no se ve.
  - Si vuelve a hacer doble clic, la segunda copia se cierra sola (solo puede haber una abierta) y la primera solo intenta ponerse delante. Si su ventana estaba oculta, sigue oculta.
  - Antes de abrir la ventana, la primera vez, busca los datos de la versión antigua por el disco. En un ordenador lento con muchas carpetas podía tardar, y mientras tanto no se ve nada.
- No es por Node.js: el instalador lleva el suyo dentro de Electron. Se comprobó abriendo la app empaquetada sin Node.js en el `PATH`.
- Cada intento cuesta: tu madre vive lejos, y si la app no se abre, la actualización automática no le llega. Hay que mandarle el instalador a mano.

## Decisión

1. **Un registro** (`electron/app-log.js`, con tests): `registro.txt` en la carpeta de datos (`Documentos\El Taller de Aurora\`). Es la que se abre con «Abrir la carpeta» en Copias, y es fácil de encontrar.
   - Si ahí no se puede escribir, va a la carpeta interna de la app (`%APPDATA%\El Taller de Aurora\registro.txt`).
   - Se apunta desde la primera línea de `main.js`: versión de la app, de Electron y de Windows; carpeta de datos; cuánto tarda cada paso; cuándo se muestra la ventana; los errores de la ventana (`console.error`); los procesos que se cierran de golpe; la versión antigua; las actualizaciones; y cuándo se cierra.
   - Se escribe al momento, para que no se pierda nada si la app se cierra de golpe. Cuando pasa de 1 MB, se guarda como `registro-anterior.txt` y se empieza otro.
   - Si el fichero no existe, la app ni siquiera llegó a arrancar: la paró Windows o un antivirus.
2. **La ventana siempre se ve** (`electron/window.js`, con tests):
   - Si a los 10 segundos no está pintada, se muestra igual, y queda apuntado.
   - Si se vuelve a abrir la app estando ya abierta, la ventana se pone delante y se muestra aunque estuviera oculta. La segunda copia apunta que ya había una.
3. **Si la ventana se cierra de golpe** (se queda en blanco), se vuelve a cargar sola. Si vuelve a pasar en menos de un minuto, le dice qué ha pasado y cierra la app.
4. **Un fallo inesperado del proceso principal** se apunta y se le dice en español, con dónde está el registro, una sola vez. Antes salía el aviso de Electron, en inglés.
   - Las promesas rechazadas que nadie recoge solo se apuntan: suelen ser cosas de fondo, como mirar si hay versión nueva, y no hace falta asustarla.
   - Una carga de pantalla interrumpida (`loadApp`) ya no cuenta como fallo.
5. **La búsqueda de los datos antiguos tiene un límite de 5 segundos** (`findDataFolders`, `maxMs`). Antes de esto solo tenía un límite de carpetas.
6. **Sin aceleración gráfica** (`app.disableHardwareAcceleration()`). La app son listas y formularios, y no la necesita. Con tarjetas gráficas o drivers antiguos, la aceleración es lo que más a menudo deja una ventana de Electron en negro o sin aparecer.

## Alternativas descartadas

- **Mandar los fallos a un servicio de internet** (Sentry o similar): habría que enviar fuera datos del ordenador de tu madre y depender de otro servicio. Un fichero de texto basta: te lo puede mandar, o lo miras tú con Asistencia rápida.
- **Abrir la ventana antes de preparar los datos, con un «Abriendo...»:** todas las llamadas de la ventana tendrían que esperar a los datos, y el disco se sigue leyendo en el proceso que pinta la ventana. Es mucho cambio. Con el límite de 5 segundos de la búsqueda y la ventana que se muestra a los 10, basta.
- **Quitar la aceleración gráfica solo si falla:** habría que detectar el fallo, apuntarlo y volver a arrancar la app. Es más complicado, y la app no gana nada con ella.
- **Volver a instalar Node.js o meterlo en el paquete:** no hace falta; la app ya lo lleva dentro.

## Consecuencias

- Si la app no arranca en el ordenador de tu madre, el registro dice hasta dónde llegó. Y si no hay registro, ni siquiera llegó a arrancar.
- `registro.txt` es un fichero más en la carpeta de datos. No va en las copias de seguridad ni al copiar a un pendrive. Lleva rutas de carpetas del ordenador, pero ningún dato del taller.
- Sin aceleración gráfica, la ventana se pinta con el procesador. En esta app no se nota.
- Para que le llegue esta versión hay que mandarle el instalador a mano, porque la que tiene no se abre.
