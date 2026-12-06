"""Build auditable tables and standalone SVG figures from measured JSON; no extrapolation."""
import json,pathlib,csv,statistics,html
p=pathlib.Path('/workspace/scale-002-evidence');rows=[]
for r in json.loads((p/'capacity-matrix-raw.json').read_text()):
 d=json.loads((p/r['summary_file']).read_text());o=d['observations'];rows.append({**r,'rps':d['throughput_rps'],'p50_ms':d['latency']['p50_ms'],'p95_ms':d['latency']['p95_ms'],'p99_ms':d['latency']['p99_ms'],'unexpected_errors':d['unexpected_errors'],'requests':d['requests'],'active_companies':d['active_companies'],'unique_users':d['unique_session_users'],'max_API_RSS_MiB':max((x.get('api')or{}).get('rss_bytes',0) for x in o)/1048576,'max_connections':max(x['database']['connections'] for x in o),'tenant_field_violations':d['tenant_field_violations']})
(p/'capacity.csv').write_text('');
with (p/'capacity.csv').open('w')as f:w=csv.DictWriter(f,fieldnames=rows[0].keys());w.writeheader();w.writerows(rows)
(p/'capacity.json').write_text(json.dumps(rows,indent=2))
comparison={}
for name,prefix in [('before','baseline-v2'),('after','optimized')]:
 ds=[json.loads((p/f'{prefix}-50-r{i}-summary.json').read_text()) for i in (1,2,3)];comparison[name]={'p95_ms':[d['latency']['p95_ms'] for d in ds],'rps':[d['throughput_rps'] for d in ds]};comparison[name]['median_p95_ms']=statistics.median(comparison[name]['p95_ms']);comparison[name]['median_rps']=statistics.median(comparison[name]['rps'])
comparison['scope']='Matched 50 stored companies, 25 users, comparison-v1 cohort, 12 seconds, seeds 42/43/44. Three short repetitions; overlapping ranges, no production extrapolation.'
(p/'comparison.json').write_text(json.dumps(comparison,indent=2))
# SVG is standalone, all values derived from saved measurements.
def chart(name,title,series,unit):
 colors=['#2563eb','#0f766e','#dc2626'];values=[v for _,vs in series for v in vs];mx=max(values)*1.12 or 1;W,H=760,350;left,top,base=65,45,290;xs=[left+i*125 for i in range(6)];s=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img" aria-label="{html.escape(title)}"><rect width="100%" height="100%" fill="white"/><g font-family="sans-serif" font-size="12"><text x="20" y="22" font-size="16">{html.escape(title)}</text>']
 for j in range(5):y=base-j*(base-top)/4;s.append(f'<path d="M{left} {y}H735" stroke="#ddd"/><text x="2" y="{y}">{mx*j/4:.0f}</text>')
 for n,x in zip([50,100,500,1000,5000,10000],xs):s.append(f'<text x="{x-12}" y="315">{n}</text>')
 for k,(label,vs)in enumerate(series):
  points=' '.join(f'{x},{base-v/mx*(base-top)}'for x,v in zip(xs,vs));s.append(f'<polyline points="{points}" fill="none" stroke="{colors[k]}" stroke-width="2"/><text x="{70+k*210}" y="340" fill="{colors[k]}">{label} ({unit})</text>')
 s.append('</g></svg>');(p/(name+'.svg')).write_text(''.join(s))
main=[r for r in rows if r['activity']==.1];chart('latency','Lecturas locales: objetivo 10%; máximo 100 VU',[(k,[r[k]for r in main])for k in ['p50_ms','p95_ms','p99_ms']],'ms');chart('throughput','Lecturas exitosas locales: concurrencia variable y limitada',[('throughput',[r['rps']for r in main])],'req/s');chart('resources','RSS API observado; no incluye memoria PostgreSQL',[('RSS API',[r['max_API_RSS_MiB']for r in main])],'MiB')
headers=['Empresas','VU objetivo','VU medidos','Empresas activas','p95 ms','p99 ms','req/s','Errores','Alcance'];table=''.join('<tr>'+''.join(f'<td>{html.escape(str(v))}</td>'for v in [r['companies'],r['target_VUs'],r['executed_VUs'],r['active_companies'],round(r['p95_ms'],2),round(r['p99_ms'],2),round(r['rps'],2),r['unexpected_errors'],'LIMITADO'if r['target_capped']else'hipótesis ejecutada'])+'</tr>'for r in rows)
(p/'SCALE-002-matriz.html').write_text('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SCALE-002</title><style>body{font:16px system-ui;max-width:1000px;margin:auto;padding:16px;color:#17233c}table{border-collapse:collapse;min-width:740px}td,th{padding:8px;border-bottom:1px solid #bbb;text-align:left}.scroll{overflow:auto}img{width:100%;height:auto}aside{background:#fff3cd;padding:12px}</style><h1>Doravia — SCALE-002</h1><aside>Datos sintéticos locales. Cardinalidad almacenada no equivale a concurrencia ejecutada. Sin proveedores, TLS o disco durable. Sin autorización productiva.</aside><h2>Matriz de lecturas</h2><div class="scroll"><table><thead><tr>'+''.join('<th>'+h+'</th>'for h in headers)+'</tr></thead><tbody>'+table+'</tbody></table></div>'+''.join(f'<img src="{f}.svg" alt="{f}">'for f in ['latency','throughput','resources','cpu','storage'])+'<h2>Saturación y límites</h2><p>250 VU sin pausa provocaron HTTP503; throughput de rechazos no es capacidad útil. Recuperación posterior medida. Nómina, IA, fiscal y POS no tienen capacidad de carga certificada por esta matriz. Consultar informe Markdown y JSON originales para alcances y errores.</p></html>')
print('capacity, comparison, SVG and mobile HTML generated')
resources=[]
for r in rows:
 d=json.loads((p/r['summary_file']).read_text());o=d['observations'];first,last=o[0],o[-1];seconds=(last['t_ms']-first['t_ms'])/1000;cpu_api=((last.get('api')or{}).get('ticks',0)-(first.get('api')or{}).get('ticks',0))/100
 resources.append({'companies':r['companies'],'activity':r['activity'],'API_CPU_percent_of_2_core_quota':cpu_api/seconds/2*100 if seconds else None,'cgroup_CPU_percent_of_2_core_quota':(last['cgroup_cpu_usage_usec']-first['cgroup_cpu_usage_usec'])/1e6/seconds/2*100 if seconds else None,'API_RSS_peak_MiB':r['max_API_RSS_MiB'],'connections_peak':r['max_connections'],'lock_waiters_peak':max(x['database']['waiting_locks']for x in o),'idle_transactions_peak':max(x['database']['idle_transactions']for x in o),'deadlocks_delta':int(last['deadlocks'])-int(first['deadlocks']),'temp_bytes_delta':int(last['temp_bytes'])-int(first['temp_bytes']),'scope':'one-second samples; CPU window excludes unsampled boundaries; cgroup includes generator/PG/other local work'})
(p/'resources.json').write_text(json.dumps(resources,indent=2));mainres=[r for r in resources if r['activity']==.1];chart('cpu','CPU medio en ventana muestreada; cuota total 2 núcleos',[('API %',[r['API_CPU_percent_of_2_core_quota']for r in mainres]),('cgroup %',[r['cgroup_CPU_percent_of_2_core_quota']for r in mainres])],'% cuota')
growth=[]
for n in[50,100,500,1000,5000,10000]:
 f=p/f'dataset-{n}.json'
 if f.exists():growth.append(json.loads(f.read_text()))
(p/'storage-growth.json').write_text(json.dumps(growth,indent=2))

chart('storage','Tamaño de base durante cardinalidad; sin kardex adicional',[('DB',[int(r['counts']['db_bytes'])/1048576 for r in growth])],'MiB')
