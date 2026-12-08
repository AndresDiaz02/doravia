import {useEffect,useId,useRef,useState} from 'react';
import {useAuth} from '../lib/auth';
import {apiFetch} from '../lib/api';
export interface RecordChoice {id:string;nombre?:string;codigo?:string;precio_venta?:unknown;precio_base?:unknown}
interface Props {id?:string;label:string;endpoint:string;value:string;onChange:(id:string,item?:RecordChoice)=>void;initialOptions?:RecordChoice[];required?:boolean;disabled?:boolean;filter?:(item:RecordChoice)=>boolean}
/** Server search, bounded pages and explicit selection. IDs are still checked by
 * business services. Typed text never silently becomes a selected record. */
export function RemoteRecordSelect({id,label,endpoint,value,onChange,initialOptions=[],required,disabled,filter}:Props){
 const {user,tenant}=useAuth();const scope=[user?.id,user?.role,tenant?.id].join(':');
 const generated=useId(),inputId=id??generated,listId=generated+'-list',input=useRef<HTMLInputElement>(null),sequence=useRef(0),[query,setQuery]=useState(''),[rows,setRows]=useState<RecordChoice[]>([]),[open,setOpen]=useState(false),[active,setActive]=useState(-1),[loading,setLoading]=useState(false),[error,setError]=useState(''),[page,setPage]=useState(1),[more,setMore]=useState(false),[selected,setSelected]=useState<RecordChoice|undefined>();
 const labelOf=(r:RecordChoice)=>[r.codigo,r.nombre].filter(Boolean).join(' — ');
 const current=selected?.id===value?selected:initialOptions.find(r=>r.id===value);
 useEffect(()=>{++sequence.current;setSelected(undefined);setRows([]);setQuery('');setPage(1);setActive(-1);setOpen(false);},[endpoint,scope]);
 useEffect(()=>{if(!open||disabled)return;let live=true;const request=++sequence.current;setLoading(true);setError('');const timer=setTimeout(()=>{const sep=endpoint.includes('?')?'&':'?';void apiFetch<RecordChoice[]|{data:RecordChoice[]}>(endpoint+sep+'limit=50&page='+page+'&q='+encodeURIComponent(query.trim())).then(result=>{if(!live||request!==sequence.current)return;const data=Array.isArray(result)?result:result.data;setMore(data.length===50);setRows(old=>page===1?data:[...old,...data.filter(r=>!old.some(o=>o.id===r.id))]);setActive(-1);}).catch(()=>{if(live&&request===sequence.current){setRows([]);setMore(false);setError('No se pudo cargar la búsqueda. Reintenta o revisa tu acceso.');}}).finally(()=>{if(live&&request===sequence.current)setLoading(false);});},250);return()=>{live=false;clearTimeout(timer);};},[query,endpoint,page,open,disabled,scope]);
 const options=filter?rows.filter(filter):rows;
 const choose=(item:RecordChoice)=>{setSelected(item);onChange(item.id,item);setQuery('');setOpen(false);setActive(-1);input.current?.focus();};
 return <div className="relative min-w-0 space-y-1" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setOpen(false);}}>
  <label htmlFor={inputId} className="block text-sm font-medium">{label}</label>
  {value&&<p className="text-xs break-words" role="status">Seleccionado: {current?labelOf(current):'registro actual'} <button type="button" disabled={disabled} onClick={()=>{onChange('');setSelected(undefined);}} aria-label={'Quitar '+label} className="underline">Quitar</button></p>}
  <input ref={input} id={inputId} role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={listId} aria-activedescendant={active>=0?listId+'-'+active:undefined} aria-required={required} autoComplete="off" disabled={disabled} maxLength={100} value={query} placeholder="Buscar por nombre o código…" className="w-full rounded border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900 dark:bg-slate-900 dark:text-slate-100"
   onFocus={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setPage(1);setRows([]);setOpen(true);setActive(-1);}} onKeyDown={e=>{
    if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false);}
    if(e.key==='ArrowDown'){e.preventDefault();setOpen(true);setActive(a=>Math.min(a+1,options.length-1));}
    if(e.key==='ArrowUp'){e.preventDefault();setActive(a=>Math.max(a-1,0));}
    if(e.key==='Enter'&&open){e.preventDefault();if(active>=0&&options[active])choose(options[active]);}
   }}/>
  {open&&<div className="relative z-10 max-h-56 overflow-auto rounded border border-slate-300 bg-white p-1 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
   {loading&&<p role="status" className="p-2 text-sm">Buscando…</p>}{error&&<p role="alert" className="p-2 text-sm text-red-600">{error}</p>}
   <ul id={listId} role="listbox" aria-label={label}>{options.map((r,i)=><li id={listId+'-'+i} key={r.id} role="option" aria-selected={i===active} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(r)} className={'cursor-pointer break-words p-2 text-sm '+(i===active?'bg-violet-100 text-violet-950':'')}>{labelOf(r)}</li>)}</ul>
   {!loading&&!error&&options.length===0&&<p className="p-2 text-sm">Sin coincidencias.</p>}{more&&!loading&&<button type="button" onClick={()=>setPage(p=>p+1)} className="p-2 underline">Ver más coincidencias</button>}
  </div>}
 </div>;
}
