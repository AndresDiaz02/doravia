/** Additional in-process barrier; never a substitute for external network isolation. */
import http from'node:http';import https from'node:https';import net from'node:net';import{syncBuiltinESMExports}from'node:module';import type{Binding}from'./config.js';
let installed=false;
export function installStagingNetworkBoundary(b:Binding){if(installed)return;installed=true;
 globalThis.fetch=(async()=>{throw Error('STAGING_EXTERNAL_HTTP_FORBIDDEN');}) as typeof fetch;
 for(const m of[http,https])for(const k of['request','get']as const)(m as any)[k]=()=>{throw Error('STAGING_EXTERNAL_HTTP_FORBIDDEN');};
 const connect=net.Socket.prototype.connect;
 net.Socket.prototype.connect=function(...args:any[]){let a=args[0];if(Array.isArray(a))a=a[0];const host=typeof a==='object'?a?.host:typeof args[1]==='string'?args[1]:undefined;const port=typeof a==='object'?Number(a?.port):Number(a);if(host!==b.database.host||port!==b.database.port)throw Error('STAGING_NETWORK_DESTINATION_FORBIDDEN');return (connect as any).apply(this,args);};syncBuiltinESMExports();
}
