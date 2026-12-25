Unicode true
RequestExecutionLevel user
!include 'MUI2.nsh'
!include 'x64.nsh'
!ifndef VERSION
 !error 'VERSION is required'
!endif
!ifndef PAYLOAD
 !error 'PAYLOAD is required'
!endif
!ifndef ICON_FILE
 !error 'ICON_FILE is required'
!endif
!ifndef OUTPUT_FILE
 !error 'OUTPUT_FILE is required'
!endif
!ifndef MANIFEST
 !error 'MANIFEST is required'
!endif
Name 'Mezo Image Converter ${VERSION}'
Caption 'Mezo Image Converter Setup'
BrandingText 'Mezotek Tools'
OutFile '${OUTPUT_FILE}'
InstallDir '$LOCALAPPDATA\Programs\Mezotek\Mezo Image Converter\${VERSION}'
SetCompressor /SOLID zlib
SetDateSave on
ShowInstDetails show
ShowUninstDetails show
VIProductVersion '${VERSION}.0'
VIAddVersionKey /LANG=1033 'ProductName' 'Mezo Image Converter'
VIAddVersionKey /LANG=1033 'FileDescription' 'Mezo Image Converter Setup'
VIAddVersionKey /LANG=1033 'LegalCopyright' 'Copyright (c) 2026 Hussein Gramon'
VIAddVersionKey /LANG=1033 'FileVersion' '${VERSION}.0'
VIAddVersionKey /LANG=1033 'ProductVersion' '${VERSION}'
!define MUI_ICON '${ICON_FILE}'
!define MUI_UNICON '${ICON_FILE}'
!define MUI_WELCOMEPAGE_TITLE 'Install Mezo Image Converter'
!define MUI_WELCOMEPAGE_TEXT 'Setup installs Mezo Image Converter for your current Windows account. No administrator access or Internet connection is needed.$\r$\n$\r$\nClick Install to continue.'
!define MUI_FINISHPAGE_RUN '$INSTDIR\Mezo-Image-Converter.exe'
!define MUI_FINISHPAGE_RUN_TEXT 'Open Mezo Image Converter'
!define MUI_FINISHPAGE_RUN_NOTCHECKED
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE 'English'
!define UNKEY 'Software\Microsoft\Windows\CurrentVersion\Uninstall\MezoImageConverter-${VERSION}'
Function .onInit
 ${IfNot} ${RunningX64}
   MessageBox MB_ICONSTOP 'This version requires Windows 10 or 11, 64-bit.' /SD IDOK
   SetErrorLevel 2
   Quit
 ${EndIf}
 SetShellVarContext current
 SetRegView 64
 ; Never accept a caller-supplied install directory. Disk writes stay in this app's own versioned directory.
 StrCpy $INSTDIR '$LOCALAPPDATA\Programs\Mezotek\Mezo Image Converter\${VERSION}'
 IfFileExists '$INSTDIR\*.*' 0 done
 IfFileExists '$INSTDIR\install.mezo' done
 MessageBox MB_ICONSTOP 'Setup found an unrelated folder at its installation location. Nothing was changed.' /SD IDOK
 SetErrorLevel 3
 Quit
 done:
FunctionEnd
Section 'Application'
 SetOutPath '$INSTDIR'
 ClearErrors
 File /r '${PAYLOAD}\*.*'
 IfErrors failed
 WriteUninstaller '$INSTDIR\Uninstall.exe'
 IfErrors failed
 FileOpen $0 '$INSTDIR\install.mezo' w
 IfErrors failed
 FileWrite $0 'Mezo Image Converter ${VERSION}'
 FileClose $0
 CreateDirectory '$SMPROGRAMS\Mezotek'
 CreateShortcut '$SMPROGRAMS\Mezotek\Mezo Image Converter ${VERSION}.lnk' '$INSTDIR\Mezo-Image-Converter.exe' '' '$INSTDIR\Mezo-Image-Converter.exe' 0 SW_SHOWNORMAL
 WriteRegStr HKCU '${UNKEY}' 'DisplayName' 'Mezo Image Converter ${VERSION}'
 WriteRegStr HKCU '${UNKEY}' 'DisplayVersion' '${VERSION}'
 WriteRegStr HKCU '${UNKEY}' 'Publisher' 'Hussein Gramon'
 WriteRegStr HKCU '${UNKEY}' 'InstallLocation' '$INSTDIR'
 WriteRegStr HKCU '${UNKEY}' 'DisplayIcon' '$INSTDIR\Mezo-Image-Converter.exe'
 WriteRegStr HKCU '${UNKEY}' 'UninstallString' '"$INSTDIR\Uninstall.exe"'
 WriteRegDWORD HKCU '${UNKEY}' 'NoModify' 1
 WriteRegDWORD HKCU '${UNKEY}' 'NoRepair' 1
 Goto completed
 failed:
 MessageBox MB_ICONSTOP 'Setup could not write the program files. Check free disk space and close any running Mezo Image Converter window.' /SD IDOK
 SetErrorLevel 4
 Quit
 completed:
SectionEnd
Function un.onInit
 SetShellVarContext current
 SetRegView 64
 StrCpy $INSTDIR '$LOCALAPPDATA\Programs\Mezotek\Mezo Image Converter\${VERSION}'
 IfFileExists '$INSTDIR\install.mezo' found
 SetErrorLevel 3
 Quit
 found:
FunctionEnd
Section 'Uninstall'
 ; This manifest enumerates only bundled program files. Originals, extra files,
 ; the profile directory, and converter outputs do not belong to Setup.
 !include '${MANIFEST}'
 Delete '$INSTDIR\install.mezo'
 Delete '$INSTDIR\Uninstall.exe'
 RMDir '$INSTDIR'
 Delete '$SMPROGRAMS\Mezotek\Mezo Image Converter ${VERSION}.lnk'
 RMDir '$SMPROGRAMS\Mezotek'
 DeleteRegKey HKCU '${UNKEY}'
SectionEnd
