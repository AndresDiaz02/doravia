// QA only: refuse outbound provider requests before opening a connection.
const http=require('node:http'),https=require('node:https');
function allowed(value){let host;if(value instanceof URL||typeof value==='string'){try{host=new URL(value).hostname;}catch{return false;}}else host=value?.hostname??value?.host??'localhost';host=String(host).replace(/^\[|\]$/g,'').split(':')[0];return ['127.0.0.1','localhost',''].includes(host)||String(value?.hostname??'')==='::1';}
const realFetch=globalThis.fetch;globalThis.fetch=(url,...args)=>{if(!allowed(typeof url==='object'&&url?.url?url.url:url))return Promise.reject(Error('QA001A_EXTERNAL_NETWORK_DISABLED'));return realFetch(url,...args);};
for(const mod of[http,https])for(const key of['request','get']){const original=mod[key];mod[key]=function(...args){if(!allowed(args[0]))throw Error('QA001A_EXTERNAL_NETWORK_DISABLED');return original.apply(this,args);};}
