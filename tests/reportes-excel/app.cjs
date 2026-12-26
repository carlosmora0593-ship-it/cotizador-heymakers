/* Abre la Imprenta real (demo) en jsdom. No es un navegador: no pinta, sólo corre el código. */
const {JSDOM, ResourceLoader, VirtualConsole} = require('jsdom'); const fs=require('fs'), path=require('path');
const nm=p=>path.join(__dirname,'node_modules',p);
class L extends ResourceLoader{ constructor(pub){super();this.pub=pub;}
  fetch(url,o){ const u=new URL(url); let f=null;
    if(/xlsx\.full\.min\.js$/.test(u.pathname)) f=nm('xlsx/dist/xlsx.full.min.js');
    else if(/jszip\.min\.js$/.test(u.pathname)) f=nm('jszip/dist/jszip.min.js');
    else if(u.hostname==='localhost') f=path.join(this.pub,u.pathname.slice(1));
    else if(url.startsWith('data:')) return super.fetch(url,o);
    if(f&&fs.existsSync(f)){ (this.vistos=this.vistos||[]).push(u.pathname); return Promise.resolve(fs.readFileSync(f)); }
    const p=Promise.reject(Error('sin red '+url)); p.catch(()=>{}); p.abort=()=>{}; return p; } }
const espera=ms=>new Promise(r=>setTimeout(r,ms));
async function pagina(pub,pag,ls){
  let d_real; const err=[]; const vc=new VirtualConsole(); vc.on('jsdomError',e=>err.push(String(e.detail&&e.detail.stack||e.message).slice(0,300))); vc.on('warn',(...x)=>err.push('AVISO '+x.join(' ').slice(0,200))); vc.on('error',(...a)=>err.push('console.error '+a.map(x=>x&&x.stack||String(x)).join(' ').slice(0,400)));
  const loader=new L(pub);
  const dom=new JSDOM(fs.readFileSync(path.join(pub,pag),'utf8'),{url:'http://localhost/'+pag+'?demo=1&cuenta=demo-taller-0001',runScripts:'dangerously',resources:loader,pretendToBeVisual:true,virtualConsole:vc,
    beforeParse(w){ d_real=w.localStorage; w.sessionStorage.setItem('nuvoor_demo_ok',String(Date.now())); w.sessionStorage.setItem('nuvoor_demo','1');
      if(ls)for(const k in ls)w.localStorage.setItem(k,ls[k]);
      w.fetch=async u=>{ if(String(u).startsWith('blob:')||String(u).startsWith('data:')){const r=await fetch(String(u).startsWith('blob:')?String(u):u);return {ok:true,status:200,blob:async()=>new w.Blob([new w.Uint8Array(await (await r.blob()).arrayBuffer())],{type:r.headers.get('content-type')||''})};} const f=path.join(pub,new URL(u,'http://localhost/').pathname); if(new URL(u,'http://localhost/').hostname==='localhost'&&fs.existsSync(f)&&fs.statSync(f).isFile()){const b=fs.readFileSync(f);return {ok:true,status:200,text:async()=>b.toString(),json:async()=>JSON.parse(b),blob:async()=>new w.Blob([new w.Uint8Array(b)],{type:/png$/.test(f)?'image/png':''}),arrayBuffer:async()=>b.buffer};} throw new TypeError('sin red'); };
      w.matchMedia=w.matchMedia||(()=>({matches:false,addEventListener(){},removeEventListener(){},addListener(){}})); w.scrollTo=()=>{}; w.setImmediate=(f,...a)=>setImmediate(f,...a); w.clearImmediate=clearImmediate; w.Response=Response; w.Headers=Headers; w.TextEncoder=TextEncoder; w.TextDecoder=TextDecoder;
      w.IntersectionObserver=w.IntersectionObserver||class{observe(){}disconnect(){}unobserve(){}}; w.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
      w.URL.createObjectURL=b=>{const i='blob:http://localhost/'+Math.random();(w.__blobs=w.__blobs||{})[i]=b;return i;}; w.URL.revokeObjectURL=()=>{};
      if(w.Element.prototype.animate===undefined)w.Element.prototype.animate=()=>({finished:Promise.resolve(),cancel(){},addEventListener(){}});
    }});
  await new Promise(r=>{dom.window.addEventListener('load',r);setTimeout(r,20000);});
  await espera(1500);
  return {dom,w:dom.window,err,loader,real:d_real};
}
const lsDe=s=>{const o={};for(let i=0;i<s.length;i++)o[s.key(i)]=s.getItem(s.key(i));return o;};
async function abre(pub,pag='index.html'){
  const d=await pagina(pub,'demo.html'); 
  d.w.eval('NuvoorDemo.crear({giro:"taller",nombre:"Ana Martínez",negocio:"Imprenta Morelia Express"});NuvoorDemoImprenta.siembra(NuvoorDemo,"Imprenta Morelia Express")');
  const ls=lsDe(d.real);
  d.w.close();
  return pagina(pub,pag,ls);
}
const bytes=async(w,b)=>{ if(b.arrayBuffer)return Buffer.from(await b.arrayBuffer()); return new Promise((ok,no)=>{const r=new w.FileReader();r.onload=()=>ok(Buffer.from(new Uint8Array(r.result)));r.onerror=no;r.readAsArrayBuffer(b);}); };
module.exports={abre,espera,bytes};
