#!/usr/bin/env python3
import hashlib
import sys
from pathlib import Path
p=Path(sys.argv[1]); parts=Path(sys.argv[2]); parts.mkdir(parents=True,exist_ok=True)
h=hashlib.sha256(); names=[]
with p.open('rb') as src:
 while data:=src.read(22*1024*1024):
  h.update(data)
  name=f'Mezo-Image-Converter-{len(names)+1:02d}.bin'
  (parts/name).write_bytes(data); names.append(name)
hash=h.hexdigest().upper()
lines=['@echo off','setlocal EnableExtensions','cd /d "%~dp0" || exit /b 1',f'set "OUT={p.name}"','if exist "%OUT%" goto exists','set "TMPFILE=%OUT%.%RANDOM%.tmp"','if exist "%TMPFILE%" goto failed']
lines.extend('if not exist "'+n+'" goto missing' for n in names)
joined='+'.join('"'+n+'"' for n in names)
lines.extend([f'copy /b {joined} "%TMPFILE%" >nul || goto bad','if not exist "%TMPFILE%" goto failed',f'for %%F in ("%TMPFILE%") do if not "%%~zF"=="{p.stat().st_size}" goto bad',f'powershell.exe -NoProfile -NonInteractive -Command "if ((Get-FileHash -ErrorAction Stop -LiteralPath $env:TMPFILE -Algorithm SHA256).Hash -ne \u0027{hash}\u0027) {{ exit 1 }}"','if errorlevel 1 goto bad','if exist "%OUT%" goto bad','ren "%TMPFILE%" "%OUT%" || goto bad','echo Ready: %OUT%','echo Extract the ZIP into a new folder. Do not run the app inside the ZIP.','pause','exit /b 0',':bad','if exist "%TMPFILE%" del /q "%TMPFILE%"','echo ZIP was not created. Check the parts and ensure PowerShell and enough disk space are available.','pause','exit /b 1',':failed','echo Could not join the parts. Check free space and folder permissions.','pause','exit /b 1',':missing','echo Download every numbered .bin file and place them beside join.bat.','pause','exit /b 1',':exists','echo The ZIP already exists. Move it out of this folder before rebuilding.','pause','exit /b 1'])
(parts/'join.bat').write_bytes(('\r\n'.join(lines)+'\r\n').encode('ascii'))
(parts/'SHA256.txt').write_text(f'{hash.lower()}  {p.name}\n')
print(len(names),p.stat().st_size,hash)
