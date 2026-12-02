/* =====================================================================
   PONTOS EM CANVAS ("Cada ponto e uma pessoa")
   Cada ponto anda com uma mola ate o seu lugar, quadro a quadro.
   - troca de etapa: os pontos se soltam um pouco e se juntam no novo lugar
   - entrada: na primeira vez que o quadro aparece, os pontos voam para o lugar
   - mouse/dedo: os pontos perto se afastam e voltam; o grupo embaixo fica
     aceso e os outros recuam
   - clique/toque: uma onda de gota d'agua sai do ponto e some com a distancia
   Inspirado no grafico de pontos do dissolve (rselmi.com), feito em JS puro,
   com a forca do mouse um pouco abaixo da do original.
   ===================================================================== */
const PontosCanvas = (() => {
  const MOLA = 190, AMORT = 21;          /* forca e freio da mola (um pouco de balanco, para em ~0,4 s) */
  /* mouse/dedo: mesmo modelo do original (dissolve: raio 44, empurrao 20, mola 260/24), so um pouco mais fraco */
  const RAIO_EMPURRA = 48, FORCA_EMPURRA = 21, MOLA_DESVIO = 260, FREIO_DESVIO = 24;
  /* clique: gota na agua. Um anel sai do ponto clicado e vai perdendo forca com a distancia e o tempo */
  const ONDA_FORCA = 14, ONDA_VELOC = 480, ONDA_COMPR = 52, ONDA_ALCANCE = 150, ONDA_VIDA = 1.6;
  let ondas = [];
  const ESCALONA = 110;                  /* atraso maximo entre o primeiro e o ultimo ponto (ms) */
  let cv, ctx, svg, caixa, dpr = 1, W = 0, H = 0;
  let pts = [], cores = {}, raio = 4, rodando = false, ultimo = 0;
  let mouse = null, grupoAtivo = -1, entrou = false, esperandoEntrada = true;
  const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* cores vem do CSS (acompanham o modo claro/escuro) */
  function resolverCor(c) {
    if (cores[c]) return cores[c];
    const m = /var\((--[\w-]+)\)/.exec(c);
    const txt = m ? getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() : c;
    let rgb = [0, 64, 125];
    if (/^#([0-9a-f]{6})$/i.test(txt)) rgb = [1, 3, 5].map(i => parseInt(txt.slice(i, i + 2), 16));
    else if (/^#([0-9a-f]{3})$/i.test(txt)) rgb = [1, 2, 3].map(i => parseInt(txt[i] + txt[i], 16));
    else { const n = txt.match(/\d+(\.\d+)?/g); if (n && n.length >= 3) rgb = n.slice(0, 3).map(Number); }
    return (cores[c] = rgb);
  }
  /* troca de modo: as cores mudam na hora (a pagina inteira ja faz a transicao) */
  new MutationObserver(() => { cores = {}; pts.forEach(p => { if (p.corNome) { p.alvoCor = resolverCor(p.corNome); p.cor = p.alvoCor.slice(); } }); desenhar(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-modo"] });

  function iniciar(caixaEl, svgEl, n) {
    caixa = caixaEl; svg = svgEl;
    if (!cv) {
      cv = document.createElement("canvas");
      cv.className = "pontos-canvas";
      cv.setAttribute("aria-hidden", "true");
      caixa.style.position = "relative";
      caixa.insertBefore(cv, svg);
      ctx = cv.getContext("2d");
      cv.addEventListener("pointermove", e => { const r = cv.getBoundingClientRect(); mouse = { x: e.clientX - r.left, y: e.clientY - r.top }; acordar(); });
      cv.addEventListener("pointerleave", () => { mouse = null; acender(-1); acordar(); });
      cv.addEventListener("pointerdown", e => { const r = cv.getBoundingClientRect(); mouse = { x: e.clientX - r.left, y: e.clientY - r.top }; acordar(); });
      cv.addEventListener("click", e => {
        if (reduz) return;
        const r = cv.getBoundingClientRect();
        ondas.push({ x: e.clientX - r.left, y: e.clientY - r.top, t0: performance.now() });
        if (ondas.length > 4) ondas.shift();
        acordar();
      });
      if ("IntersectionObserver" in window) new IntersectionObserver(es => {
        if (es[0].isIntersecting && esperandoEntrada) { esperandoEntrada = false; entrada(); }
      }, { threshold: .25 }).observe(caixa);
    }
    pts = Array.from({ length: n }, () => ({ x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, r: 0, tr: 0, a: 0, ta: 1, cor: [0, 64, 125], alvoCor: [0, 64, 125], corNome: "", g: -1, atraso: 0, jx: 0, jy: 0, ox: 0, oy: 0, ovx: 0, ovy: 0, fator: 1, giro: 0, ang0: 0 }));
    /* um tremidinho fixo em cada ponto: a grade fica viva, sem parecer bagunca */
    pts.forEach(p => {
      p.jx = (Math.random() - .5) * .07; p.jy = (Math.random() - .5) * .07;
      p.fator = .6 + .8 * Math.random(); p.giro = (Math.random() - .5) * .9; p.ang0 = Math.random() * 6.283;
    });
    entrou = false; esperandoEntrada = true;
  }

  /* novos lugares (troca de etapa ou tamanho de tela) */
  function alvos(o) {
    if (!cv) return;
    W = o.W; H = o.H; raio = o.raio;
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + "px"; cv.style.height = H + "px";
    /* o canvas fica exatamente em cima do SVG (que guarda os rotulos) */
    const rs = svg.getBoundingClientRect(), rc = caixa.getBoundingClientRect();
    cv.style.left = (rs.left - rc.left - caixa.clientLeft) + "px";
    cv.style.top = (rs.top - rc.top - caixa.clientTop) + "px";
    const agora = performance.now(), n = pts.length, s = o.s || raio * 2.4;
    pts.forEach((p, i) => {
      const q = o.pos[i];
      if (q) {
        p.tx = q.x + p.jx * s; p.ty = q.y + p.jy * s; p.ta = 1; p.g = q.g;
        p.corNome = q.cor; p.alvoCor = resolverCor(q.cor);
      } else p.ta = 0;
      p.tr = raio;
      if (o.semAnim || reduz || !entrou) {
        p.x = p.tx; p.y = p.ty; p.vx = p.vy = 0; p.r = p.tr; p.cor = p.alvoCor.slice();
        if (entrou || reduz) p.a = p.ta;
        p.atraso = 0;
      } else {
        /* solta de leve antes de ir: pequeno pulo para cima e para os lados */
        p.vx += (Math.random() - .5) * 60; p.vy -= 30 + Math.random() * 50;
        p.atraso = agora + i / n * ESCALONA;
      }
    });
    if (!o.semAnim && entrou) acordar(); else desenhar();
  }

  /* entrada: os pontos vem de baixo, espalhados, e se juntam */
  function entrada() {
    if (reduz) { pts.forEach(p => (p.a = p.ta)); desenhar(); entrou = true; return; }
    const agora = performance.now(), n = pts.length;
    pts.forEach((p, i) => {
      p.x = p.tx + (Math.random() - .5) * W * .5;
      p.y = p.ty + H * (.35 + Math.random() * .4);
      p.vx = p.vy = 0; p.a = 0;
      p.atraso = agora + i / n * 260;
    });
    entrou = true;
    acordar();
  }

  function acender(g) {
    if (g === grupoAtivo) return;
    grupoAtivo = g;
    const rot = svg && svg.querySelector(".rotulos");
    if (!rot) return;
    rot.classList.toggle("destacando", g >= 0);
    rot.querySelectorAll("text").forEach((t, i) => t.classList.toggle("ativo", i === g));
  }

  function acordar() { if (!rodando) { rodando = true; ultimo = performance.now(); requestAnimationFrame(passo); } }

  function passo(t) {
    const dt = Math.min(.033, (t - ultimo) / 1000); ultimo = t;
    let mexendo = false, perto = -1, dPerto = Infinity;
    for (const p of pts) {
      if (t >= p.atraso) {
        const fx = MOLA * (p.tx - p.x) - AMORT * p.vx;
        const fy = MOLA * (p.ty - p.y) - AMORT * p.vy;
        p.vx += fx * dt; p.vy += fy * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
      /* desvio do mouse: quem esta dentro do raio foge (mais perto = mais longe), cada um num angulo
         um pouco diferente; quando o mouse sai, a mola traz de volta */
      let gx = 0, gy = 0;
      if (mouse) {
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
        if (d < dPerto && p.ta > 0) { dPerto = d; perto = p.g; }
        if (d < RAIO_EMPURRA && !reduz) {
          const forca = (1 - d / RAIO_EMPURRA) * FORCA_EMPURRA * p.fator;
          const ang = (d > .01 ? Math.atan2(dy, dx) : p.ang0) + p.giro;
          gx = Math.cos(ang) * forca; gy = Math.sin(ang) * forca;
        }
      }
      /* ondas do clique: empurram para fora do centro so perto da frente do anel;
         a forca cai com a distancia do centro e com o tempo */
      for (const o of ondas) {
        const idade = (t - o.t0) / 1000, frente = idade * ONDA_VELOC;
        const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy) || .01;
        const atras = frente - d;                        /* quanto a frente ja passou deste ponto */
        if (atras <= 0 || atras > ONDA_COMPR * 2) continue;
        const onda = Math.sin(atras / ONDA_COMPR * Math.PI) * Math.exp(-atras / ONDA_COMPR);
        const f = ONDA_FORCA * onda / (1 + d / ONDA_ALCANCE) * Math.exp(-idade / (ONDA_VIDA * .45));
        gx += dx / d * f; gy += dy / d * f;
      }
      p.ovx += (MOLA_DESVIO * (gx - p.ox) - FREIO_DESVIO * p.ovx) * dt;
      p.ovy += (MOLA_DESVIO * (gy - p.oy) - FREIO_DESVIO * p.ovy) * dt;
      p.ox += p.ovx * dt; p.oy += p.ovy * dt;
      if (Math.abs(p.ox) + Math.abs(p.oy) + Math.abs(p.ovx) + Math.abs(p.ovy) > .05) mexendo = true;
      else if (!mouse) p.ox = p.oy = p.ovx = p.ovy = 0;
      p.r += (p.tr - p.r) * Math.min(1, dt * 14);
      const alvoA = p.ta * (grupoAtivo >= 0 && p.g !== grupoAtivo ? .35 : 1);
      p.a += (alvoA - p.a) * Math.min(1, dt * (t >= p.atraso ? 12 : 0));
      for (let k = 0; k < 3; k++) p.cor[k] += (p.alvoCor[k] - p.cor[k]) * Math.min(1, dt * 10);
      if (Math.abs(p.vx) + Math.abs(p.vy) > 2 || Math.abs(p.tx - p.x) + Math.abs(p.ty - p.y) > .3 ||
          Math.abs(alvoA - p.a) > .01 || t < p.atraso) mexendo = true;
    }
    ondas = ondas.filter(o => (t - o.t0) / 1000 < ONDA_VIDA);
    if (ondas.length) mexendo = true;
    acender(mouse && dPerto < raio * 3.2 ? perto : -1);
    desenhar();
    if (mexendo) requestAnimationFrame(passo); else rodando = false;
  }

  function desenhar() {
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (const p of pts) {
      if (p.a < .01 || p.r < .2) continue;
      ctx.globalAlpha = p.a;
      ctx.fillStyle = `rgb(${p.cor[0] | 0},${p.cor[1] | 0},${p.cor[2] | 0})`;
      ctx.beginPath(); ctx.arc(p.x + p.ox, p.y + p.oy, p.r, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  return { iniciar, alvos };
})();
