#!/usr/bin/env python3
"""Build the offline, per-user Windows setup with a local NSIS compiler."""
import argparse
import os
import re
import subprocess
from pathlib import Path

arg=argparse.ArgumentParser()
arg.add_argument('--app-dir', required=True, type=Path)
arg.add_argument('--output', required=True, type=Path)
arg.add_argument('--makensis', default='makensis')
arg.add_argument('--version', required=True)
o=arg.parse_args()
assert re.fullmatch(r'\d+\.\d+\.\d+',o.version)
root=Path(__file__).resolve().parents[1]
app_path=o.app_dir.resolve(); output=o.output.resolve();output.parent.mkdir(parents=True,exist_ok=True)
assert (app_path/'Mezo-Image-Converter.exe').is_file()
manifest=output.parent/'remove-files.nsh'
def own(p):
    p=p.relative_to(app_path).as_posix().replace('/','\\');assert not any(c in p for c in '\n\r"$');return p
files=sorted(p for p in app_path.rglob('*') if p.is_file());dirs=sorted((p for p in app_path.rglob('*') if p.is_dir()),key=lambda p:len(p.parts),reverse=True)
manifest.write_text(''.join('Delete "$INSTDIR\\'+own(p)+'"\n' for p in files)+''.join('RMDir "$INSTDIR\\'+own(p)+'"\n' for p in dirs),encoding='utf-8')
env=dict(os.environ);exe=Path(o.makensis)
if exe.is_absolute() and exe.parent.name in ('linux','mac'):env.setdefault('NSISDIR',str(exe.parent.parent))
subprocess.run([o.makensis,'-V2',f'-DVERSION={o.version}',f'-DPAYLOAD={app_path}',f'-DICON_FILE={root/"build/icon.ico"}',f'-DOUTPUT_FILE={output}',f'-DMANIFEST={manifest}',str(root/'installer/wizard.nsi')],env=env,check=True)
print(output,output.stat().st_size)
