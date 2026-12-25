export type Language='en'|'ar';
export type Theme='light'|'dark';
export type Settings={lang:Language;theme:Theme};
export type Format='jpeg'|'png'|'webp'|'avif'|'tiff';
export type Status='inspecting'|'ready'|'queued'|'working'|'done'|'failed'|'cancelled';
export type Err={error:string};
export type Operation='convert'|'compress'|'resize';
export type Resize={dimMode:'pixels'|'percent';width:number;height:number;percent:number;fit:'inside'|'contain'|'cover'|'fill';keepRatio:boolean;dpi:number};
export type Row={id:string;name:string;status:Status;error?:string;size?:number;width?:number;height?:number;format?:string;pages?:number;alpha?:boolean;thumb?:string;result?:{name:string;size:number;width:number;height:number;originalSize:number;quality:number;mode:Operation}};
export type Options={format:Format;quality:number;background:string;prefix:string;alpha:boolean;metadata:boolean;icc:boolean;firstFrame:boolean;mode?:Operation;lossless:boolean;targetKiB:number;resize:Resize};
export type Progress={total:number;done:number;failed:number;stopped:number};
export type Job={started:number;mode?:Operation;format:Format;done:number;failed:number;stopped:number;bytes:number};
export type ImportOutcome={added:number;skipped:number;invalid:number;truncated:boolean};
export interface API {
 init():Promise<{version:string;settings:Settings;formats:Format[];history:Job[];parallel:number}|Err>;
 prefs(s:Settings):Promise<{ok:true}|Err>;
 pick(kind:'files'|'folder'):Promise<ImportOutcome|Err|null>;
 drop(files:File[]):Promise<ImportOutcome|Err>;
 output():Promise<{output:string;space:number|null}|Err|null>;
 space():Promise<number|null|Err>;
 openOutput():Promise<{ok:true}|Err>;
 remove(ids:string[]):Promise<{ok:true}|Err>;
 start(o:Options,retry:boolean):Promise<Job|Err>;
 cancel():Promise<{ok:true}|Err>;
 forgetHistory():Promise<{ok:true}|Err>;
 onRows(fn:(r:Row[])=>void):()=>void;
 onProgress(fn:(p:Progress)=>void):()=>void;
}
export const displayFormat=(f:string)=>f==='jpeg'?'JPG':f==='webp'?'WebP':f.toUpperCase();
declare global{interface Window {mezo:API}}
