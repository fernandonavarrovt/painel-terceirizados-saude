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
  document.addEventListener("pointermove", function (e) {
    if (!ligado() || e.pointerType !== "mouse") return;
    var el = e.target.closest && e.target.closest(ALVOS);
    if (!el) return;
    var r = el.getBoundingClientRect();
    el.style.setProperty("--mx", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%");
    el.style.setProperty("--my", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%");
  }, { passive: true });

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
