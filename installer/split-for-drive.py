#!/usr/bin/env python3
"""Build a tiny named Setup loader and 24 MiB adjacent payload parts for Drive."""
import argparse
import hashlib
import os
import re
import subprocess
import tempfile
from pathlib import Path

arg=argparse.ArgumentParser()
arg.add_argument('--setup',required=True,type=Path)
arg.add_argument('--output-dir',required=True,type=Path)
arg.add_argument('--version',required=True)
arg.add_argument('--makensis',default='makensis')
a=arg.parse_args()
assert re.fullmatch(r'\d+\.\d+\.\d+',a.version)
base=Path(__file__).resolve().parents[1];out=a.output_dir.resolve();out.mkdir(parents=True,exist_ok=True)
assert not list(out.glob('Setup-data-*.bin')), 'Use a fresh output directory'
sum=hashlib.sha256();count=0;total=0
with a.setup.open('rb') as f:
    while b:=f.read(24*1024*1024):
        count+=1;sum.update(b);total+=len(b);(out/f'Setup-data-{count:02d}.bin').write_bytes(b)
with tempfile.TemporaryDirectory(prefix='mezobootstrap-') as local:
    helper=Path(local)/'verify.exe'
    env=dict(os.environ,GOOS='windows',GOARCH='amd64',CGO_ENABLED='0',GOTOOLCHAIN='local')
    subprocess.run(['go','build','-trimpath','-buildvcs=false','-ldflags',f'-s -w -X main.expectedHash={sum.hexdigest()} -X main.totalBytes={total} -X main.volumeCount={count}','-o',str(helper),str(base/'installer/join.go')],env=env,check=True)
    tool=Path(a.makensis); nsisenv=os.environ.copy()
    if tool.is_absolute() and tool.parent.name in ('linux','mac'):nsisenv.setdefault('NSISDIR',str(tool.parent.parent))
    subprocess.run([a.makensis,'-V2',f'-DVERSION={a.version}',f'-DICON_FILE={base/"build/icon.ico"}',f'-DVERIFY_EXE={helper}',f'-DOUTPUT_FILE={out/"Mezo-Image-Converter-Setup.exe"}',str(base/'installer/bootstrap.nsi')],env=nsisenv,check=True)
(out/'SETUP-SHA256.txt').write_text(f'{sum.hexdigest()}  original-offline-setup.exe\n')
print(f'{count} sidecars, {total} payload bytes, SHA-256 {sum.hexdigest()}')
