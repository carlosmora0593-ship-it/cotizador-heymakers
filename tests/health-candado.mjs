// Pone el PIN en la pantalla de bloqueo compartida (public/personal/pin-unico.js) en la demo de Health.
// Escribe los números y, si sale, deja «para después» ofrecer este aparato como checador y entra a Nuvoor.
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
export const candadoVisible = (p) => p.evaluate(() => { const o = document.querySelector(".npk"); return !!o && !o.hidden; });
export async function ponPin(p, digitos, { entra = true } = {}) {
  for (let i = 0; i < 40 && !(await candadoVisible(p)); i++) await espera(50);
  for (const d of digitos) { await p.evaluate((d) => { const e = [...document.querySelectorAll('.npk [data-a="k"]')].find((x) => x.dataset.x === d); if (e) e.click(); }, d); await espera(40); }
  await espera(500);
  if (!entra) return;
  for (let i = 0; i < 3; i++) {
    const hizo = await p.evaluate(() => { const b = document.querySelector('.npk [data-a="luego"]') || document.querySelector('.npk [data-a="entrar"]'); if (b && b.offsetParent) { b.click(); return true; } return false; });
    if (!hizo) break; await espera(450);
  }
}
export const mensajeCandado = (p) => p.evaluate(() => { const m = document.querySelector(".npk .m"); return m ? m.textContent : ""; });
