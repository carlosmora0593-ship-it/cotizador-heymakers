// Aviso de Privacidad Integral y Carta de Responsabilidad de Sellos Digitales (CSD).
// Texto revisado por el abogado de Nuvoor (dic 2026). Ya no es borrador.
// Al cambiar una sola letra, sube AVISO_VERSION: la base guarda la versión y la huella SHA-256 de
// este texto exacto, y el navegador lo imprime tal cual en el PDF de aceptación. Quien aceptó una
// versión anterior la vuelve a aceptar la próxima vez que cargue sellos.
export const AVISO_VERSION='AVISO-CSD-2026-12-V1';
export const AVISO_BORRADOR=false;

// Datos del responsable. El domicilio está pendiente: mientras AVISO_DOMICILIO esté vacío, la frase
// «con domicilio en …» no aparece. Al ponerlo, sube AVISO_VERSION (por ejemplo a AVISO-CSD-2026-12-V2).
export const AVISO_RESPONSABLE='Nuvoor';
export const AVISO_CORREO='info@nuvoor.mx';
export const AVISO_DOMICILIO='';
const conDomicilio=AVISO_DOMICILIO.trim()?', con domicilio en '+AVISO_DOMICILIO.trim():'';
export const AVISO_TITULO='Aviso de Privacidad Integral y Carta de Responsabilidad de Sellos Digitales (CSD)';

// Cada sección: título y párrafos. Sólo caracteres que caben en la fuente Helvetica del PDF.
export const AVISO_SECCIONES:{titulo:string;parrafos:string[]}[]=[
 {titulo:'Parte A. Aviso de Privacidad Integral',parrafos:[
  '1. Quién es responsable. '+AVISO_RESPONSABLE+', que opera la plataforma Nuvoor (app.nuvoor.mx)'+conDomicilio+', es responsable del tratamiento de los datos personales que se describen aquí. Para cualquier tema de privacidad puedes escribir a '+AVISO_CORREO+'.',
  '2. Qué datos tratamos. Nombre o razón social, RFC, régimen fiscal, código postal fiscal, correo de tu cuenta de Nuvoor, serie y folio de tus facturas, número y vigencia de tu certificado de sello digital, y la fecha, hora, dirección IP y navegador desde los que aceptas este aviso. No pedimos datos personales sensibles.',
  '3. Para qué los usamos. Para configurar tu facturación electrónica con el proveedor de certificación, emitir los comprobantes (CFDI) que tú solicites, avisarte cuando tus sellos estén por vencer, conservar constancia de esta aceptación y atender aclaraciones. No usamos estos datos para publicidad.',
  '4. Con quién los compartimos. Con Facturapi, proveedor autorizado de certificación (PAC), para crear tu emisor y timbrar tus comprobantes; con el Servicio de Administración Tributaria (SAT) a través del PAC, como lo exige la ley; y con autoridades cuando una ley o una orden lo requiera. Estas transferencias son necesarias para darte el servicio que pides.',
  '5. Tus derechos. Puedes pedir acceso, rectificación, cancelación u oposición (derechos ARCO), revocar tu consentimiento o limitar el uso de tus datos escribiendo a '+AVISO_CORREO+'. Incluye tu nombre, el negocio, un documento que acredite tu identidad o representación, y qué solicitas. Te responderemos en los plazos que marca la ley.',
  '6. Conservación. Guardamos esta constancia y los datos de tu emisor mientras tu cuenta esté activa y después el tiempo que exijan las obligaciones legales y fiscales.',
  '7. Cambios. Si este aviso cambia, lo verás en Nuvoor y te pediremos aceptarlo de nuevo antes de volver a cargar sellos.'
 ]},
 {titulo:'Parte B. Carta de Responsabilidad de Sellos Digitales (CSD)',parrafos:[
  '1. Titularidad. Declaro que soy titular de los Certificados de Sello Digital (archivos .cer y .key) que cargo, o que tengo autorización del titular para usarlos, y que la contraseña de la llave privada la conozco y la resguardo yo.',
  '2. Cómo viajan los sellos. Nuvoor recibe el .cer, el .key y la contraseña sólo en memoria, durante la carga, y los envía por conexión cifrada (HTTPS) directo a Facturapi, proveedor autorizado de certificación. Nuvoor no guarda estos archivos ni la contraseña en su base de datos, en su almacenamiento ni en sus registros, y no retiene llaves privadas.',
  '3. Responsabilidad fiscal. Soy el único responsable de la veracidad, exactitud y legalidad de la información de los comprobantes que emita con mis sellos, de su cancelación y del cumplimiento de mis obligaciones fiscales. Nuvoor no da asesoría fiscal ni contable.',
  '4. Cuidado de los sellos. Me comprometo a renovar mis sellos antes de que venzan, a revocarlos ante el SAT si sospecho mal uso y a actualizarlos en Nuvoor. Avisaré a Nuvoor si alguien no autorizado pudo usarlos.',
  '5. Modo pruebas. Mientras mi cuenta esté en Modo Pruebas, los comprobantes que emita no tienen validez fiscal.',
  '6. Constancia. Al aceptar, Nuvoor genera un PDF con los datos de mi negocio, mi RFC, la fecha y hora del servidor, mi correo, la versión de este texto y un sello de auditoría (huella SHA-256), y lo guarda en el expediente de mi negocio.'
 ]}
];

export const AVISO_CASILLA='He leído y acepto el Aviso de Privacidad y los términos de uso de Sellos Digitales';

// Texto canónico: es exactamente lo que se firma con la huella.
export function avisoTexto():string{
 return [AVISO_TITULO,'Versión '+AVISO_VERSION,...AVISO_SECCIONES.flatMap(s=>[s.titulo,...s.parrafos]),AVISO_CASILLA].join('\n');
}
export async function sha256Hex(texto:string|Uint8Array):Promise<string>{
 const datos=typeof texto==='string'?new TextEncoder().encode(texto):texto;
 const h=new Uint8Array(await crypto.subtle.digest('SHA-256',datos));
 return [...h].map(b=>b.toString(16).padStart(2,'0')).join('');
}
export async function avisoParaPantalla(){
 const texto=avisoTexto();
 return {version:AVISO_VERSION,borrador:AVISO_BORRADOR,titulo:AVISO_TITULO,secciones:AVISO_SECCIONES,casilla:AVISO_CASILLA,hash:await sha256Hex(texto)};
}
// Cómo guarda pdf-lib los metadatos de texto: UTF-16BE en hexadecimal. Sirve para comprobar
// que el PDF que llega trae el sello y el id de esta aceptación.
export function hexUtf16(s:string):string{
 let h='';for(const ch of s){const c=ch.charCodeAt(0);h+=c.toString(16).toUpperCase().padStart(4,'0');}return h;
}
