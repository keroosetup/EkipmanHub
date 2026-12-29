; Yeni surum kurulurken eskisi once kaldirilir ve kaldirma "bilgisayarla birlikte ac" kaydini siler.
; Kayit kurulumdan once varsa sonra yeniden yazilir.
!ifndef BUILD_UNINSTALLER
  Var acilisKaydi
  !macro customInit
    ReadRegStr $acilisKaydi HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "EkipmanHub"
  !macroend
  !macro customInstall
    ${If} $acilisKaydi != ""
      WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "EkipmanHub" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --gizli'
    ${EndIf}
  !macroend
!endif
!macro customUnInstall
  ; Bilgisayarla birlikte acilma kaydi kaldirilinca geride kalmasin.
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Kokpit"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "EkipmanHub"
!macroend
