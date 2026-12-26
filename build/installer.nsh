!macro customUnInstall
  ; Bilgisayarla birlikte acilma kaydi kaldirilinca geride kalmasin.
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Kokpit"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "EkipmanHub"
!macroend
