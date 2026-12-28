import crypto from 'node:crypto';const SECRET='secreto-de-prueba-de-treinta-y-dos-letras!!';
const b=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
export const jwt=(sub,role='authenticated',email='')=>{const p=b({alg:'HS256',typ:'JWT'})+'.'+b({sub,role,email,aud:'authenticated',exp:Math.floor(Date.now()/1000)+86400});return p+'.'+crypto.createHmac('sha256',SECRET).update(p).digest('base64url');};
export const ses=x=>({access_token:jwt(x.id,'authenticated',x.email),token_type:'bearer',expires_in:86400,expires_at:Math.floor(Date.now()/1000)+86400,refresh_token:x.id,user:{id:x.id,aud:'authenticated',role:'authenticated',email:x.email,app_metadata:{},user_metadata:{nombre:x.nombre},created_at:'2026-11-01T00:00:00Z'}});
