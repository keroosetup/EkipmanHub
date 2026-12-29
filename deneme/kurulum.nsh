!macro customUnInstall
  ; Deneme surumu kaldirilinca geride hicbir sey kalmaz. Asil uygulamanin kayitlarina dokunulmaz.
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "EkipmanHub Deneme"
    RMDir /r "$APPDATA\EkipmanHub Deneme Verisi"
  ${endIf}
!macroend
