/* =====================================================================
   PONTOS DA CAPA
   - cores: de tempos em tempos um ponto ganha uma das cores da logo do ODSS
     (laranja, amarelo, azul ou rosa) e depois volta ao cinza, bem devagar
   - mouse: os pontos perto se afastam e voltam com mola; raio maior e efeito
     mais leve que o dos pontos de "Cada ponto e uma pessoa"
   Os pontos sao desenhados por painel.js (desenharCapa); aqui so ganham vida.
   ===================================================================== */
(() => {
  const svg = document.getElementById("capa-pontos");
  if (!svg) return;
  const CORES = ["#FF6C4C", "#FFA000", "#FBC76C", "#00407D", "#EB0165"];  /* tons da logo */
  const RAIO = 120, FORCA = 9, MOLA = 170, FREIO = 20;   /* mouse: alcance maior, empurrao leve */
  const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let pts = [], mouse = null, rodando = false, ultimo = 0;

  function preparar() {
    pts = [...svg.querySelectorAll("circle")].map(c => ({
      c, x: +c.getAttribute("cx"), y: +c.getAttribute("cy"),
      ox: 0, oy: 0, vx: 0, vy: 0, fator: .7 + .6 * Math.random(), ate: 0,
    }));
    /* todos comecam cinza; as cores vem aos poucos */
    pts.forEach(p => { p.c.classList.remove("c-areia", "c-coral", "c-laranja", "c-rosa"); p.c.classList.add("c-base"); });
  }

  /* cores: a cada pouco, um ou dois pontos acendem com uma cor da logo e apagam depois */
  function trocarCores() {
    /* [9] so trabalha com a capa na tela (dentro do painel ela fica escondida) */
    if (document.hidden || !pts.length || !document.documentElement.classList.contains("na-capa")) return;
    const agora = performance.now();
    pts.forEach(p => { if (p.ate && agora > p.ate) { p.c.style.fill = ""; p.ate = 0; } });
    const acesos = pts.filter(p => p.ate).length;
    const novos = acesos < pts.length * .14 ? 2 : acesos < pts.length * .2 ? 1 : 0;
    for (let k = 0; k < novos; k++) {
      const p = pts[Math.floor(Math.random() * pts.length)];
      if (p.ate) continue;
      p.c.style.fill = CORES[Math.floor(Math.random() * CORES.length)];
      p.ate = agora + 4000 + Math.random() * 5000;
    }
  }

  /* mouse: posicao na escala do desenho (o SVG muda de tamanho com a tela) */
  function noDesenho(e) {
    const m = svg.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }
  function acordar() { if (!rodando && !reduz) { rodando = true; ultimo = performance.now(); requestAnimationFrame(passo); } }
  function passo(t) {
    const dt = Math.min(.033, (t - ultimo) / 1000); ultimo = t;
    let mexendo = false;
    for (const p of pts) {
      let gx = 0, gy = 0;
      if (mouse) {
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
        if (d < RAIO && d > .01) {
          const f = (1 - d / RAIO) * FORCA * p.fator;
          gx = dx / d * f; gy = dy / d * f;
        }
      }
      p.vx += (MOLA * (gx - p.ox) - FREIO * p.vx) * dt;
      p.vy += (MOLA * (gy - p.oy) - FREIO * p.vy) * dt;
      p.ox += p.vx * dt; p.oy += p.vy * dt;
      if (Math.abs(p.ox) + Math.abs(p.oy) + Math.abs(p.vx) + Math.abs(p.vy) > .03) {
        mexendo = true;
        p.c.setAttribute("transform", `translate(${p.ox.toFixed(2)} ${p.oy.toFixed(2)})`);
      } else if (p.ox || p.oy) {
        p.ox = p.oy = p.vx = p.vy = 0;
        p.c.removeAttribute("transform");
      }
    }
    if (mexendo) requestAnimationFrame(passo); else rodando = false;
  }

  const capa = document.getElementById("capa");
  capa?.addEventListener("pointermove", e => { if (e.pointerType === "touch") return; mouse = noDesenho(e); acordar(); });
  capa?.addEventListener("pointerleave", () => { mouse = null; acordar(); });

  const iniciar = () => {
    preparar();
    if (reduz) return;
    trocarCores();
    setInterval(trocarCores, 450);
  };
  if (svg.querySelector("circle")) iniciar();
  else new MutationObserver((_, o) => { if (svg.querySelector("circle")) { o.disconnect(); iniciar(); } }).observe(svg, { childList: true });
})();
