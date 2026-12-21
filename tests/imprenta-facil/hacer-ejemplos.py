import json, re, random, sys
random.seed(7)
d = json.load(open(sys.argv[1]))
docs = d['documentos']
out = []
def limpia(x):
    return {'coleccion': x['coleccion'], 'doc_id': x['doc_id'], 'cuerpo': x['cuerpo']}
horas = iter(['09:40','10:15','11:05','11:50','12:30','13:10','16:20','17:05','17:45','18:10','10:35','12:55','15:30','16:45','09:55','11:20','13:40','17:25'] * 20)
def fix_horas(s):
    return re.sub(r'"hora": "00:\d\d"', lambda m: '"hora": "%s"' % next(horas), s)
mover = {'01': '18', '02': '20'}
caja_movs = {}
for x in docs:
    s = json.dumps(limpia(x), ensure_ascii=False)
    if x['coleccion'] == 'caja':
        caja = x['cuerpo']['caja']
        for m in caja['movs']:
            num = m.get('folio', '')[-2:]
            dia = mover.get(num, '21')
            m['antesDeAbrir'] = False
            m['hora'] = next(horas)
            caja_movs.setdefault(dia, []).append(m)
        continue
    for num, dia in mover.items():
        if x['doc_id'].endswith('-' + num):
            s = s.replace('20261221-' + num, '202612%s-%s' % (dia, num)).replace('2026-12-21', '2026-12-' + dia)
    s = fix_horas(s).replace('"estatus": "En producción"', '"estatus": "En impresión"')
    o = json.loads(s)
    if o['coleccion'] == 'config' and o['doc_id'] == 'catalogo':
        cat = o['cuerpo']['cat']
        for i, ins in enumerate(cat.get('insumos', [])):
            base = {'ml': 900, 'g': 2500, 'm': 600, 'm2': 40, 'pza': 300}.get(ins.get('unidad'), 50)
            ins['existencia'] = round(base * random.uniform(0.4, 1.4))
            ins['minimo'] = round(base * 0.3)
        # dos que se están acabando
        for ins in cat.get('insumos', [])[:2]:
            ins['existencia'] = round(ins['minimo'] * 0.6)
        for a in cat.get('articulos', []):
            a['existencia'] = random.choice([24, 36, 48, 60, 12, 80])
            a['minimo_inv'] = 12
    if o['coleccion'] == 'cotizaciones' and o['doc_id'].endswith('-06'):
        op = o['cuerpo']['cot']['op']
        op['estatus'] = 'En impresión'
        op['historial'] = op.get('historial', []) + [{'estatus': 'En diseño', 'fecha': '2026-12-21', 'hora': '12:30'}, {'estatus': 'En impresión', 'fecha': '2026-12-21', 'hora': '16:20'}]
    out.append(o)
for dia, movs in sorted(caja_movs.items()):
    fecha = '2026-12-' + dia
    for m in movs:
        num = m.get('folio', '')[-2:]
        if num in mover:
            m['folio'] = m['folio'].replace('20261221', '202612' + mover[num])
    out.append({'coleccion': 'caja', 'doc_id': fecha, 'cuerpo': {'caja': {'fecha': fecha, 'abierta': dia == '21', 'aperturaRevision': 1 if dia == '21' else 0, 'fondo': 1000, 'hora': '09:30', 'movs': movs}}})
json.dump({'base': '2026-12-21', 'docs': out}, open(sys.argv[2], 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out), sum(len(json.dumps(x)) for x in out))

# clientes de ejemplo (sin teléfonos ni correos)
import uuid
nombres = ['Escuela Primaria Morelos','Café La Parroquia','Gimnasio Titán','Constructora Valladolid','Boda Andrea y Luis','Clínica Dental Sonríe','Equipo de fútbol Halcones','Florería Bugambilia']
fx = json.load(open(sys.argv[2]))
for i, n in enumerate(nombres):
    cid = 'demo-cli-%d' % (i + 1)
    c = {'id': cid, 'nombre': n, 'razon': '', 'rfc': '', 'regimen': '612', 'uso': 'G03', 'cp': '', 'calle': '', 'colonia': '', 'ciudad': 'Morelia', 'estado': 'Michoacán', 'tel': '', 'mail': '', 'notas': '', 'docs': [], 'creado': '2026-12-15'}
    fx['docs'].append({'coleccion': 'clientes', 'doc_id': cid, 'cuerpo': {'cliente': c, 'fecha': '2026-12-15'}})
    for x in fx['docs']:
        if x['coleccion'] == 'cotizaciones' and x['cuerpo'].get('cliente') == n:
            x['cuerpo']['cot']['clienteId'] = cid
        if x['coleccion'] == 'ventas' and x['cuerpo']['venta'].get('cliente') == n:
            x['cuerpo']['venta']['clienteId'] = cid
json.dump(fx, open(sys.argv[2], 'w'), ensure_ascii=False, separators=(',', ':'))
js = '''/* Nuvoor · Modo Demo · trabajos de ejemplo para Imprenta.
   Sólo lo usa demo.html (que sólo abre el super administrador desde el Lab). Siembra en la memoria aislada
   de la demo (prefijo nvdemo:) un taller con 8 trabajos en distintos pasos: cotizaciones, pedidos en diseño
   y producción, uno listo para entregar y dos entregados, con sus cobros, su caja y sus clientes.
   Las fechas se recorren al día de hoy. Nada sale del navegador. Generado con datos inventados. */
(function(){
'use strict';
var FX=%s;
function dia(s){var p=s.split('-');return Date.UTC(+p[0],+p[1]-1,+p[2]);}
function hoyLocal(){var d=new Date();return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate());}
function iso(ms){return new Date(ms).toISOString().slice(0,10);}
function recorre(txt,delta){
  if(!delta)return txt;
  txt=txt.replace(/\\b(20\\d\\d)-(\\d\\d)-(\\d\\d)/g,function(m){return iso(dia(m)+delta);});
  return txt.replace(/\\b(COT|OP|VTA|REQ)-(20\\d\\d)(\\d\\d)(\\d\\d)-/g,function(m,pre,a,me,di){return pre+'-'+iso(dia(a+'-'+me+'-'+di)+delta).replace(/-/g,'')+'-';});
}
function siembra(D,negocio){
  if(!D||!D.cfg())return false;
  var c=D.cfg(),cuenta=c.negocios.taller.id,delta=hoyLocal()-dia(FX.base);
  var docs=JSON.parse(recorre(JSON.stringify(FX.docs),delta));
  var nombre=negocio||c.negocios.taller.nombre;
  docs.forEach(function(x){if(x.coleccion==='config'&&x.doc_id==='parametros'&&x.cuerpo.P&&x.cuerpo.P.empresa)x.cuerpo.P.empresa.nombre=nombre;});
  var db=D.storage.get('db',{})||{},previos=(db.documentos||[]).filter(function(x){return x.cuenta_id!==cuenta;});
  var ahora=new Date().toISOString();
  db.documentos=previos.concat(docs.map(function(x,i){return {id:'demo-doc-'+(i+1),actualizado:ahora,creado:ahora,cuenta_id:cuenta,coleccion:x.coleccion,doc_id:x.doc_id,cuerpo:x.cuerpo};}));
  D.storage.set('db',db);
  c.ejemplos=true;D.guarda();
  return true;
}
window.NuvoorDemoImprenta={siembra:siembra,trabajos:8};
})();
''' % json.dumps(fx, ensure_ascii=False, separators=(',', ':'))
open(sys.argv[3], 'w').write(js)
print('js', len(js))
