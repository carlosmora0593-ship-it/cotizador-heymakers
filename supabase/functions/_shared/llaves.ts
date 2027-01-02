// Llaves de Supabase para las funciones del servidor.
//
// Supabase está cambiando sus llaves: las de siempre (anon y service_role) se retiran y llegan
// sb_publishable_… y sb_secret_…, que se pueden cambiar una por una sin sacar a nadie.
// Las nuevas no son un token de sesión: van sólo en «apikey», nunca en «Authorization».
//
// Interruptor: secreto NUVOOR_LLAVES_NUEVAS=activada (Supabase → Edge Functions → Secrets).
// Apagado, todo sigue con las llaves de siempre. Si se enciende y todavía no existe la llave nueva,
// también sigue con la de siempre, para no dejar a nadie sin servicio.
//
// Cómo se usa: import {llaveServidor,fetch} from '../_shared/llaves.ts';
type Lee=(nombre:string)=>string|undefined;
const deDeno:Lee=n=>(globalThis as any).Deno?.env.get(n);
const limpio=(v:unknown)=>String(v??'').trim();

export const llavesNuevas=(lee:Lee=deDeno)=>limpio(lee('NUVOOR_LLAVES_NUEVAS')).toLowerCase()==='activada';

// Supabase las entrega juntas, como {"default":"sb_secret_…"}.
function nueva(lee:Lee,variable:string,prefijo:string){
 if(!llavesNuevas(lee))return '';
 try{const k=limpio(JSON.parse(lee(variable)||'{}')?.default);if(k.startsWith(prefijo))return k;}catch(_){/* sigue con la de siempre */}
 console.error('NUVOOR_LLAVES_NUEVAS está activada pero falta la llave default en '+variable+'. Se usa la de siempre.');
 return '';
}
export const llaveServidor=(lee:Lee=deDeno):string=>
 nueva(lee,'SUPABASE_SECRET_KEYS','sb_secret_')||lee('SUPABASE_SERVICE_ROLE_KEY')||lee('SUPABASE_SERVICE_KEY')||'';
export const llavePublica=(lee:Lee=deDeno):string=>
 nueva(lee,'SUPABASE_PUBLISHABLE_KEYS','sb_publishable_')||lee('SUPABASE_ANON_KEY')||'';

// El mismo fetch de siempre, pero si en «Authorization» venía una llave nueva la quita: ahí Supabase la rechaza.
// La sesión de una persona, Stripe, Meta y Facturapi pasan sin cambios.
export const fetch=(u:any,o?:any):Promise<Response>=>{
 const h=o?.headers;
 if(h&&typeof h==='object'&&typeof h.entries!=='function'){
  const k=Object.keys(h).find(x=>x.toLowerCase()==='authorization');
  if(k&&/^Bearer sb_(secret|publishable)_/.test(String(h[k]))){const {[k]:_,...resto}=h;o={...o,headers:resto};}
 }
 return globalThis.fetch(u,o);
};
