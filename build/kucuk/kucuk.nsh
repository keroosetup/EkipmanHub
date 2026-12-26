!include "${PROJECT_DIR}\build\installer.nsh"
!include "${PROJECT_DIR}\build\kucuk\surum.nsh"
!include "getProcessInfo.nsh"
Var pid
!ifndef BUILD_UNINSTALLER
; Eklenti klasorleri bu dosyadan sonra tanimlandigi icin islevler customHeader icinde durur.
!macro customHeader
; Programin tarayici motoru (Electron) resmi GitHub sayfasindan iner ve SHA-256 ile denetlenir.
Function motorIndir
  IfFileExists "$PLUGINSDIR\motor.zip" var
  basla:
  DetailPrint "Program motoru indiriliyor (yaklasik 151 MB)"
  inetc::get /RESUME "İnternet bağlantısı kesildi. Bağlantını denetleyip yeniden dene." /TRANSLATE "İndiriliyor: %s" "Bağlanıyor..." "saniye" "dakika" "saat" "" "%d KB (%%%d) / %d KB, saniyede %d.%01d KB" " (kalan: %d %s%s)" "${RT_URL}" "$PLUGINSDIR\motor.inen" /END
  Pop $0
  ${if} $0 != "OK"
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "EkipmanHub'ın kalan parçaları indirilemedi ($0).$\r$\n$\r$\nİnternet bağlantını denetleyip yeniden dene." /SD IDCANCEL IDRETRY basla
    SetErrorLevel 3
    Quit
  ${endif}
  ${StdUtils.HashFile} $0 "SHA2-256" "$PLUGINSDIR\motor.inen"
  ${if} $0 != "${RT_SHA}"
    Delete "$PLUGINSDIR\motor.inen"
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "İnen dosya eksik veya bozuk. Yeniden indirilsin mi?" /SD IDCANCEL IDRETRY basla
    SetErrorLevel 4
    Quit
  ${endif}
  Rename "$PLUGINSDIR\motor.inen" "$PLUGINSDIR\motor.zip"
  var:
FunctionEnd
; $1: kaynak dosya, $2: hedefteki konum, $3: uzunluk. Hedef: $INSTDIR\EkipmanHub.exe
Function parcaYaz
  System::Alloc $3
  Pop $4
  System::Call 'kernel32::CreateFileW(w "$1", i 0x80000000, i 1, p 0, i 3, i 0, p 0) p .r5'
  System::Call 'kernel32::ReadFile(p r5, p r4, i r3, *i .r6, p 0)'
  System::Call 'kernel32::CloseHandle(p r5)'
  System::Call 'kernel32::CreateFileW(w "$INSTDIR\EkipmanHub.exe", i 0x40000000, i 0, p 0, i 3, i 0, p 0) p .r5'
  System::Call 'kernel32::SetFilePointer(p r5, i r2, p 0, i 0)'
  System::Call 'kernel32::WriteFile(p r5, p r4, i r3, *i .r6, p 0)'
  System::Call 'kernel32::CloseHandle(p r5)'
  System::Free $4
FunctionEnd
!macroend
!macro customFiles_x64
  Call motorIndir
  File "/oname=$PLUGINSDIR\7za.exe" "${PROJECT_DIR}\build\kucuk\7za.exe"
  File "/oname=$PLUGINSDIR\bas.bin" "${PROJECT_DIR}\build\kucuk\bas.bin"
  File "/oname=$PLUGINSDIR\son.bin" "${PROJECT_DIR}\build\kucuk\son.bin"
  nsExec::Exec '"$PLUGINSDIR\7za.exe" x "$PLUGINSDIR\motor.zip" "-o$INSTDIR" -y electron.exe LICENSES.chromium.html *.dll *.pak *.dat *.bin *.json -xr!locales'
  Pop $0
  nsExec::Exec '"$PLUGINSDIR\7za.exe" x "$PLUGINSDIR\motor.zip" "-o$INSTDIR" -y locales\tr.pak locales\en-US.pak'
  Pop $1
  Delete "$INSTDIR\EkipmanHub.exe"
  Rename "$INSTDIR\electron.exe" "$INSTDIR\EkipmanHub.exe"
  StrCpy $1 "$PLUGINSDIR\bas.bin"
  StrCpy $2 0
  StrCpy $3 4096
  Call parcaYaz
  StrCpy $1 "$PLUGINSDIR\son.bin"
  StrCpy $2 ${TAIL_AT}
  StrCpy $3 ${TAIL_LEN}
  Call parcaYaz
  ${StdUtils.HashFile} $0 "SHA2-256" "$INSTDIR\EkipmanHub.exe"
  ${if} $0 != "${EXE_SHA}"
    MessageBox MB_OK|MB_ICONSTOP "Kurulum tamamlanamadı. Diskte en az 1 GB boş yer olduğunu denetle, sonra kurulumu yeniden aç." /SD IDOK
    SetErrorLevel 5
    Quit
  ${endif}
  Delete "$PLUGINSDIR\motor.zip"
!macroend
!endif
; Eski surum kaldirilmadan once indirilir: internet yoksa bilgisayardaki program oldugu gibi kalir.
!macro customCheckAppRunning
  !insertmacro IS_POWERSHELL_AVAILABLE
  !insertmacro _CHECK_APP_RUNNING
  !ifndef BUILD_UNINSTALLER
    Call motorIndir
  !endif
!macroend
!macro customInstall
  ; Motorla birlikte gercek boyut (KB); Windows'un program listesinde gorunur.
  WriteRegDWORD SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" "EstimatedSize" ${FULL_KB}
!macroend
