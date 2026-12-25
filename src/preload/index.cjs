'use strict';
const {contextBridge, ipcRenderer,webUtils}=require('electron');
const call=(ch)=>(...args)=>ipcRenderer.invoke(ch,...args);
function on(ch,fn){const listener=(_e,v)=>fn(v);ipcRenderer.on(ch,listener);return()=>ipcRenderer.removeListener(ch,listener);}
contextBridge.exposeInMainWorld('mezo',{
 init:call('init'),prefs:call('prefs'),pick:call('pick'),output:call('output'),space:call('space'),openOutput:call('open-output'),
 drop:files=>ipcRenderer.invoke('drop',files.map(file=>webUtils.getPathForFile(file)).filter(Boolean)),
 remove:call('remove'),start:call('start'),cancel:call('cancel'),forgetHistory:call('forget-history'),
 onRows:fn=>on('rows',fn),onProgress:fn=>on('progress',fn)
});
