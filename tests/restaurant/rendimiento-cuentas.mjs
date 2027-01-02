/* Las cuentas de Rendimiento contra un mundo inventado: se decide primero cuánto se encoge la carne y cuánto lleva de verdad cada platillo,
   de ahí salen los pesos que marcaría la báscula, y la cuenta tiene que regresar a lo que se decidió. No usa ninguna fórmula de la app.
   node tests/restaurant/rendimiento-cuentas.mjs [negocios] */
import fs from 'fs';import assert from 'assert/strict';import vm from 'vm';
globalThis.window=globalThis;for(const f of ['compras-datos','inventario-datos','rendimiento-datos'])vm.runInThisContext(fs.readFileSync(`public/restaurante/${f}.js`,'utf8'));
const R=globalThis.NuvoorRendimientoDatos,N=+process.argv[2]||4000;let s=20270101;const az=()=>(s=(s*1103515245+12345)%2147483648)/2147483648,en=(a,b)=>a+az()*(b-a),ent=(a,b)=>Math.floor(en(a,b+1)),cerca=(a,b,t,m=1e-3)=>{k++;if(!(Math.abs(a-b)<=m*Math.max(1,Math.abs(b))))throw Error(`${t}: ${a} y debía ser ${b} (negocio ${w})`);};
let k=0,w=0;const H=3600e3,T0=Date.UTC(2027,0,4,11);
for(w=0;w<N;w++){
  const hueso=az()<.5,cuece=az()<.8,c=cuece?en(.2,.6):0,des=hueso?'hueso':'',P={},V={},np=ent(1,4),base=en(.03,.3);
  for(let i=0;i<np;i++){const fijo=i>0&&az()<.35;P['p'+i]={v:i?(fijo?en(.25,1):base*en(.4,1.6)):base,fijo};}
  if(az()<.3)P.p0.ops={g:base*1.8,c:base*.6};
  const ren={id:'r',plats:P,base:P.p0.ops?'p0|g':'p0',des,cuece,cruda:false,u:'kg',pruebas:cuece?[{a:10,b:10*(1-c)}]:[]},b0=P.p0.ops?base*1.8:base;
  /* de verdad cada quien sirve con la mano pesada o ligera: todos los de al tanteo se mueven igual */
  const dias=ent(1,6),L=[],T=[],ver=[];let sob=0,Ks=0,fin=null;
  for(let d=0;d<dias;d++){
    const ts=T0+d*24*H,mano=en(.8,1.35),E=en(15,60),pr=en(60,200),h=hueso?E*en(.04,.12):0,A=sob,listo=(E-h-(cuece?E*c:0))+A;
    /* se vende hasta donde alcance */
    let usado=0;const q={};const J=[];Object.entries(P).forEach(([id,x])=>{if(x.ops)Object.entries(x.ops).forEach(([o,v])=>J.push([id,o,v,x.fijo]));else J.push([id,'',x.v,x.fijo]);});
    for(let v=0;v<ent(5,60);v++){const [id,o,g,fijo]=v===0?[...J.find(z=>!z[3])]:J[ent(0,J.length-1)],n=fijo?ent(1,2):ent(1,6),pesa=n*g*(fijo?1:mano);if(usado+pesa>listo*.97)break;usado+=pesa;const key=id+(o?'|'+o:'');q[key]=(q[key]||0)+n;L.push({id:'l'+d+'_'+v,platId:id,cant:n,enviada:'1',enviadaTs:ts+H+v*60000,mods:o?[{opcionId:o}]:[]});}
    /* ruido que no debe contar: otro platillo y uno cancelado */
    L.push({id:'x'+d,platId:'otro',cant:9,enviada:'1',enviadaTs:ts+2*H},{id:'y'+d,platId:'p0',cant:9,enviada:'1',cancelada:true,enviadaTs:ts+2*H});
    const nc=az()<.4?ent(1,4):0,pnc=nc*b0*mano;const ncOk=usado+pnc<listo*.99?nc:0;usado+=ncOk*b0*mano;
    const queda=listo-usado,tira=az()<.3;const cer={ts:ts+10*H,sobra:queda,uso:tira?'tira':'guarda',nocob:ncOk,...(hueso?{des:h}:{})};
    T.push({id:'t'+String(d).padStart(2,'0'),ren:'r',ts,precio:pr,entra:az()<.5?[{id:'a',n:E}]:[{id:'a',n:E*.4},{id:'b',n:E*.6}],cierra:cer});
    /* lo que costó: lo de hoy más lo que se guardó ayer, repartido entre lo que quedó listo */
    const dinero=E*pr+A*Ks,K=dinero/listo;const serv=dinero-(tira?0:queda*K);
    ver.push({mano,E,h,A,queda,usado,tira,K:serv/usado,q});sob=tira?0:queda;Ks=K;
  }
  const C=R.cadena(ren,T.sort(()=>az()-.5),{precio:t=>t.precio,lineas:R.lineasDe(ren,{lineas:L.sort(()=>az()-.5),cancela:[]}),ahora:T0+99*24*H});assert.equal(C.length,dias);
  C.forEach((x,i)=>{const v=ver[i],r=x.r;assert.equal(r.mal,null);cerca(r.E,v.E,'entró');cerca(r.A,v.A,'de ayer',2e-3);cerca(r.D,v.usado,'servido',2e-3);cerca(r.g,b0*v.mano,'gramos de cada uno',4e-3);cerca(r.K,v.K,'costo del kilo',4e-3);cerca(r.E+r.A,r.H+r.C+r.S+r.X+r.D,'todo suma lo que entró');
    Object.entries(v.q).forEach(([id,n])=>{assert.equal(x.ven[id],n);k++;const [p,o]=id.split('|'),z=P[p],g=o?z.ops[o]:z.v;cerca(R.lleva(ren,id,r),g*(z.fijo?1:v.mano),'lo que llevó '+id,4e-3);});
    if(hueso)cerca(x.pct,v.h/v.E*100,'hueso de cada 100');});
}
/* sin ventas guardadas en este aparato vale lo que se anotó al cerrar, y sin ninguna no inventa un costo */
{const ren={id:'r',plats:{p0:{v:.05}},base:'p0',des:'',cuece:true,pruebas:[{a:2,b:1}]},t={id:'t',ts:T0,precio:100,entra:[{n:20}],ven:{p0:180},cierra:{ts:T0+9*H,sobra:1}},de=(t,l)=>R.cadena(ren,[t],{precio:()=>100,lineas:l,ahora:T0+20*H})[0];
  cerca(de(t,[]).r.g,.05,'con lo anotado');const v=de({...t,ven:{}},[]);assert.equal(v.vacia,true);assert.equal(R.sirve(v),false);assert.equal(R.promedio([v]),null);assert.ok(R.Kv(v.r)<1000);k+=4;}
console.log(`${N} negocios, ${k.toLocaleString('es-MX')} cuentas, todas iguales`);
