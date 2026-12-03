/* =====================================================================
   VISUAL "VIDRO LIQUIDO" (VISUAL OFICIAL)
   - brilho que segue o ponteiro nos cartoes e botoes
   - lente que desliza entre as abas
   Nada disto age se a pagina nao estiver com data-visual="vidro".
   ===================================================================== */
(function () {
  var raiz = document.documentElement;
  var ligado = function () { return raiz.getAttribute("data-visual") === "vidro"; };

  /* ---------- brilho que segue o ponteiro ---------- */
  var ALVOS = ".cartao, .kpi, .mini, .lacuna, .pontos-caixa, .passo-cartao, .aviso";
  /* n2: o brilho desliza ate o ponteiro ao entrar no cartao e, ao sair, volta devagar
     para o lugar de descanso (30% 0%), em vez de pular e ficar preso onde o mouse saiu */
  var BASE_X = 30, BASE_Y = 0, estados = new Map(), atual = null, rodando = false, tAnt = 0;
  function suave() { return raiz.classList.contains("n2"); }
  function estado(el) {
    var st = estados.get(el);
    if (!st) { st = { x: BASE_X, y: BASE_Y, tx: BASE_X, ty: BASE_Y }; estados.set(el, st); }
    return st;
  }
  function passo(t) {
    var dt = Math.min(64, t - (tAnt || t)); tAnt = t;
    var vivos = 0;
    estados.forEach(function (st, el) {
      var k = 1 - Math.exp(-dt / (el === atual ? 110 : 260));   /* entra mais rapido, sai mais devagar */
      st.x += (st.tx - st.x) * k; st.y += (st.ty - st.y) * k;
      var perto = Math.abs(st.tx - st.x) < .2 && Math.abs(st.ty - st.y) < .2;
      if (perto && el !== atual) {   /* chegou no descanso: solta o cartao */
        el.style.removeProperty("--mx"); el.style.removeProperty("--my"); estados.delete(el); return;
      }
      el.style.setProperty("--mx", st.x.toFixed(1) + "%");
      el.style.setProperty("--my", st.y.toFixed(1) + "%");
      if (!perto) vivos++;
    });
    if (vivos || estados.size > (atual ? 1 : 0)) requestAnimationFrame(passo); else { rodando = false; tAnt = 0; }
  }
  function animar() { if (!rodando) { rodando = true; tAnt = 0; requestAnimationFrame(passo); } }
  function largar() {
    if (!atual) return;
    var st = estados.get(atual); if (st) { st.tx = BASE_X; st.ty = BASE_Y; }
    atual = null; animar();
  }
  document.addEventListener("pointermove", function (e) {
    if (!ligado() || e.pointerType !== "mouse") return;
    var el = e.target.closest && e.target.closest(ALVOS);
    if (!suave()) {
      if (!el) return;
      var r0 = el.getBoundingClientRect();
      el.style.setProperty("--mx", ((e.clientX - r0.left) / r0.width * 100).toFixed(1) + "%");
      el.style.setProperty("--my", ((e.clientY - r0.top) / r0.height * 100).toFixed(1) + "%");
      return;
    }
    if (el !== atual) largar();
    if (!el) return;
    atual = el;
    var r = el.getBoundingClientRect(), st = estado(el);
    st.tx = (e.clientX - r.left) / r.width * 100;
    st.ty = (e.clientY - r.top) / r.height * 100;
    animar();
  }, { passive: true });
  document.addEventListener("pointerleave", largar);
  window.addEventListener("blur", largar);

  /* ---------- lente das abas ---------- */
  function posLente(abas) {
    var lente = abas.querySelector(".lente");
    if (!lente) {
      lente = document.createElement("span");
      lente.className = "lente";
      lente.setAttribute("aria-hidden", "true");
      abas.insertBefore(lente, abas.firstChild);
    }
    var sel = abas.querySelector('[aria-selected="true"]');
    if (!sel || !sel.offsetWidth) return;
    lente.style.width = sel.offsetWidth + "px";
    lente.style.height = sel.offsetHeight + "px";
    lente.style.transform = "translate(" + sel.offsetLeft + "px," + sel.offsetTop + "px)";
  }
  function iniciarAbas() {
    document.querySelectorAll(".abas").forEach(function (abas) {
      posLente(abas);
      new MutationObserver(function () { posLente(abas); })
        .observe(abas, { subtree: true, attributes: true, attributeFilter: ["aria-selected"] });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciarAbas);
  else iniciarAbas();
  window.addEventListener("resize", function () { document.querySelectorAll(".abas").forEach(posLente); });
  /* as abas podem estar escondidas (capa) quando a pagina abre: reposiciona ao aparecer */
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) { if (en.isIntersecting) posLente(en.target); });
    });
    document.querySelectorAll(".abas").forEach(function (a) { io.observe(a); });
  }
})();
