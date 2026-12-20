; Lo que cambiamos del instalador de electron-builder. Lo incluye solo, por estar en build/installer.nsh.
; Decisión 0013 (docs/decisiones/0013-el-instalador-no-se-queda-colgado.md).
;
; 1. Saber si la app está abierta, y cerrarla, sin PowerShell.
;    electron-builder lo mira abriendo PowerShell tres veces y preguntando a Windows por todos los procesos
;    (Get-CimInstance Win32_Process), sin límite de tiempo. A veces esa pregunta no vuelve nunca y el instalador
;    se queda a medias sin decir nada (electron-builder #10359). Le pasó a tu madre.
;    nsProcess, un plugin que ya trae electron-builder, lee la lista de procesos directamente, sin abrir ningún
;    programa: no se puede quedar esperando.
; 2. Decir en la ventanita del instalador lo que está haciendo («Copiando la app. Puede tardar unos minutos…»).
; 3. Apuntar cada paso, con la hora, en instalacion.txt, junto a registro.txt: en Documentos\El Taller de Aurora,
;    o en TALLER_DATA_DIR (las pruebas). Si vuelve a quedarse parado, ahí se ve en qué paso.
;
; electron-builder compila con -WX (un aviso es un error): por eso cada función se define solo en la pasada
; que la usa (BUILD_UNINSTALLER es la del desinstalador).
;
; Lo prueba tests/paquete/instalador.spec.ts, que instala de verdad.

!include LogicLib.nsh
!include FileFunc.nsh
!include WinVer.nsh
!ifndef nsProcess::FindProcess
  !include nsProcess.nsh
!endif

!define TALLER_LOG_NAME "instalacion.txt"
; Pasado este tamaño, el registro del instalador empieza de cero (cada actualización apunta unas diez líneas).
!define TALLER_LOG_MAX_BYTES 262144
!define TALLER_CANNOT_CLOSE "No consigo cerrar El Taller de Aurora, y tiene que estar cerrada para seguir.$\r$\n$\r$\nSi la tienes abierta, ciérrala y pulsa «Reintentar». Si no la ves abierta, reinicia el ordenador y vuelve a abrir este programa."

; ---------------------------------------------------------------------------------------------------------------
; instalacion.txt: «2026-12-20 18:05:03  texto», en UTF-16 (lo que escribe bien NSIS; el Bloc de notas lo lee).
; Nunca hace fallar la instalación: si no puede escribir, sigue sin apuntar.

!macro TALLER_LOG_FUNCTION UN
  Function ${UN}tallerLog
    Exch $0
    Push $1
    Push $2
    Push $3
    Push $4
    Push $5
    Push $6
    Push $7
    Push $8
    Push $9

    ReadEnvStr $1 TALLER_DATA_DIR
    ${if} $1 == ""
      StrCpy $1 "$DOCUMENTS\El Taller de Aurora"
    ${endIf}
    CreateDirectory "$1"
    StrCpy $1 "$1\${TALLER_LOG_NAME}"

    ClearErrors
    FileOpen $2 "$1" a
    ${ifNot} ${Errors}
      FileSeek $2 0 END $3
      ${if} $3 > ${TALLER_LOG_MAX_BYTES}
        FileClose $2
        FileOpen $2 "$1" w
        StrCpy $3 0
      ${endIf}
      ${ifNot} ${Errors}
        ${if} $3 == 0
          FileWriteUTF16LE /BOM $2 ""
        ${endIf}
        ${GetTime} "" "L" $4 $5 $6 $7 $8 $9 $3
        FileWriteUTF16LE $2 "$6-$5-$4 $8:$9:$3  $0$\r$\n"
        FileClose $2
      ${endIf}
    ${endIf}
    ClearErrors

    Pop $9
    Pop $8
    Pop $7
    Pop $6
    Pop $5
    Pop $4
    Pop $3
    Pop $2
    Pop $1
    Pop $0
  FunctionEnd
!macroend

!ifdef BUILD_UNINSTALLER
  !insertmacro TALLER_LOG_FUNCTION "un."
!else
  !insertmacro TALLER_LOG_FUNCTION ""
!endif

!macro tallerLog TEXT
  Push `${TEXT}`
  !ifdef BUILD_UNINSTALLER
    Call un.tallerLog
  !else
    Call tallerLog
  !endif
!macroend

; El texto de la ventanita del instalador (la de electron-builder dice «Instalando, por favor espere...»).
; El desinstalador no tiene ventanita, ni el instalador cuando se actualiza sola la app (/S).
!macro tallerSay TEXT
  !ifndef BUILD_UNINSTALLER
    ${ifNot} ${Silent}
      Push $0
      FindWindow $0 "#32770" "" $hwndparent
      FindWindow $0 "#32770" "" $hwndparent $0
      GetDlgItem $0 $0 1000
      SendMessage $0 ${WM_SETTEXT} 0 "STR:${TEXT}"
      Pop $0
    ${endIf}
  !endif
!macroend

; ---------------------------------------------------------------------------------------------------------------
; La app abierta

; Espera hasta HALF_SECONDS medios segundos a que no quede ningún proceso de la app.
; Deja $R0 en 0 si sigue abierta (lo que devuelve nsProcess cuando la encuentra).
!macro tallerWaitAppGone HALF_SECONDS
  Push $R1
  StrCpy $R1 0
  ${do}
    ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $R0
    ${if} $R0 != 0
    ${orIf} $R1 >= ${HALF_SECONDS}
      ${exitDo}
    ${endIf}
    Sleep 500
    IntOp $R1 $R1 + 1
  ${loop}
  Pop $R1
!macroend

; Sustituye a la comprobación de electron-builder, en el instalador y en el desinstalador.
; Si la app está abierta la cierra sin preguntar (quien instala quiere la versión nueva; los datos se guardan
; al momento): primero como al pulsar la X, y si no responde, a la fuerza. Solo si ni así se cierra, lo dice.
!macro customCheckAppRunning
  ${WinVerGetMajor} $R0
  ${WinVerGetMinor} $R1
  ${WinVerGetBuild} $R2
  !ifdef BUILD_UNINSTALLER
    !insertmacro tallerLog "Desinstalador de El Taller de Aurora ${VERSION}, en Windows $R0.$R1.$R2: $CMDLINE"
  !else
    !insertmacro tallerLog "Instalador de El Taller de Aurora ${VERSION}, en Windows $R0.$R1.$R2: $CMDLINE"
    ReadRegStr $R0 SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
    ${if} $R0 != ""
      ReadRegStr $R1 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
      !insertmacro tallerLog "Ya estaba instalada la versión $R0 en $R1: se quita antes"
    ${endIf}
  !endif

  ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $R0
  ${if} $R0 != 0
    ; 603 es «no está abierta»; otro número, que no ha podido mirarlo (y se sigue, como electron-builder).
    !insertmacro tallerLog "La app no está abierta ($R0)"
  ${else}
    !insertmacro tallerLog "La app está abierta: la cierro"
    !insertmacro tallerSay "Cerrando El Taller de Aurora…"
    ${if} ${isUpdated}
      ; Se está cerrando sola para actualizarse (y al cerrar hace una copia de los datos): se le da tiempo.
      !insertmacro tallerWaitAppGone 20
    ${endIf}
    ${do}
      ${if} $R0 == 0
        ; Como al pulsar la X.
        ${nsProcess::CloseProcess} "${APP_EXECUTABLE_FILENAME}" $R0
        !insertmacro tallerWaitAppGone 10
      ${endIf}
      ${if} $R0 == 0
        ${nsProcess::KillProcess} "${APP_EXECUTABLE_FILENAME}" $R0
        !insertmacro tallerLog "No se cerraba: la cierro a la fuerza ($R0)"
        !insertmacro tallerWaitAppGone 10
      ${endIf}
      ${if} $R0 != 0
        !insertmacro tallerLog "App cerrada"
        ${exitDo}
      ${endIf}
      !insertmacro tallerLog "Sigue abierta: se lo digo"
      ${ifNot} ${Cmd} `MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST|MB_SETFOREGROUND "${TALLER_CANNOT_CLOSE}" /SD IDCANCEL IDRETRY`
        !insertmacro tallerLog "No se ha podido cerrar la app: se deja todo como estaba"
        SetErrorLevel 2
        Quit
      ${endIf}
    ${loop}
  ${endIf}
  ${nsProcess::Unload}
!macroend

; ---------------------------------------------------------------------------------------------------------------
; Los pasos del instalador

; Después de quitar la versión anterior (si la había) y antes de copiar la app. Hace lo mismo que
; electron-builder cuando no se define (handleUninstallResult en installUtil.nsh), y además lo apunta.
!macro customUnInstallCheck
  ${if} ${Errors}
    !insertmacro tallerLog "No se ha podido abrir el desinstalador de la versión anterior: se instala encima"
  ${elseIf} $R0 != 0
    !insertmacro tallerLog "Ha fallado el desinstalador de la versión anterior ($R0)"
    MessageBox MB_OK|MB_ICONEXCLAMATION|MB_TOPMOST "$(uninstallFailed): $R0"
    SetErrorLevel 2
    Quit
  ${endIf}
  !insertmacro tallerLog "Copiando la app en $INSTDIR"
  !insertmacro tallerSay "Copiando la app. Puede tardar unos minutos…"
!macroend

; Justo después de descomprimir y copiar la app.
!macro customFiles_x64
  !insertmacro tallerLog "App copiada"
  !insertmacro tallerSay "Creando los accesos directos…"
!macroend

; Al final, antes de abrir la app (cuándo la abre: como en installSection.nsh de electron-builder).
!macro customInstall
  !insertmacro tallerLog "Instalada la versión ${VERSION}"
  !ifdef RUN_AFTER_FINISH
    ${ifNot} ${Silent}
    ${orIf} ${isForceRun}
      !insertmacro tallerLog "Abriendo la app"
      !insertmacro tallerSay "Abriendo El Taller de Aurora…"
    ${endIf}
  !else
    ${if} ${isForceRun}
      !insertmacro tallerLog "Abriendo la app"
    ${endIf}
  !endif
!macroend

; El desinstalador, antes de borrar (después ya no hay dónde engancharse: termina él solo).
!macro customUnInstall
  ${if} ${isUpdated}
    !insertmacro tallerLog "Quitando la versión anterior de $INSTDIR para poner la nueva"
  ${else}
    !insertmacro tallerLog "Desinstalando la app de $INSTDIR (los datos no se tocan)"
  ${endIf}
!macroend
