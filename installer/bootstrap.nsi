Unicode true
RequestExecutionLevel user
!include 'FileFunc.nsh'
Name 'Mezo Image Converter ${VERSION}'
Caption 'Mezo Image Converter Setup'
OutFile '${OUTPUT_FILE}'
SilentInstall silent
SetCompressor /SOLID zlib
Icon '${ICON_FILE}'
VIProductVersion '${VERSION}.0'
VIAddVersionKey /LANG=1033 'ProductName' 'Mezo Image Converter'
VIAddVersionKey /LANG=1033 'FileDescription' 'Mezo Image Converter Setup'
VIAddVersionKey /LANG=1033 'LegalCopyright' 'Copyright (c) 2026 Hussein Gramon'
VIAddVersionKey /LANG=1033 'FileVersion' '${VERSION}.0'
VIAddVersionKey /LANG=1033 'ProductVersion' '${VERSION}'
Section
 InitPluginsDir
 SetOutPath '$PLUGINSDIR'
 File /oname=mezo-setup-verify.exe '${VERIFY_EXE}'
 nsExec::ExecToStack '"$PLUGINSDIR\mezo-setup-verify.exe" "$EXEDIR" "$PLUGINSDIR\mezo-setup.exe"'
 Pop $0
 Pop $1
 ${GetParameters} $2
 StrCmp $0 0 good
 StrCmp $2 '/S' nevernotify
 MessageBox MB_OK|MB_ICONSTOP 'Could not prepare Mezo Image Converter Setup.$\r$\n$\r$\n$1'
 nevernotify:
 SetErrorLevel 5
 Goto end
 good:
 StrCmp $2 '/S' silent
 ExecWait '"$PLUGINSDIR\mezo-setup.exe"' $0
 Goto cleanup
 silent:
 ExecWait '"$PLUGINSDIR\mezo-setup.exe" /S' $0
 cleanup:
 Delete '$PLUGINSDIR\mezo-setup.exe'
 SetErrorLevel $0
 end:
SectionEnd
