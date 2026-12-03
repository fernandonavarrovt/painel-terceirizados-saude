/* =====================================================================
   SECAO "O DINHEIRO DO CONTRATO"
   Usa os mesmos dados do painel (contrato_itens, contratado_x_alocado,
   municipios). Se existir dados/pagamentos.csv, mostra tambem os
   pagamentos mes a mes; se nao existir, mostra o que falta pedir.

   dados/pagamentos.csv (separador ;, decimal com virgula):
     municipio;mes;valor_pago_rs;fonte
     Mossoró;2025-12;2950000,00;Portal da Transparência
   ===================================================================== */

const mi = v => `R$ ${num(v / 1e6, Math.abs(v) >= 1e7 ? 1 : 2)} mi`;
const milR = v => Math.abs(v) >= 1e6 ? mi(v) : `R$ ${num(Math.round(v / 1e3))} mil`;
const NOME_MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
let pagamentosPromessa = null;

function renderOrcamento(m) {
  const itens = doMuni("contrato_itens"), comp = doMuni("contratado_x_alocado");
  if (!itens.length) return;
  const anualItens = soma(itens, "valor_total_anual_rs");
  const mensalPrev = anualItens / 12;
  const mensalEst = soma(comp, "custo_mensal_estimado_alocados_rs");
  const postos = soma(itens, "postos_por_mes"), pessoas = soma(comp, "trabalhadores");
  const dif = mensalPrev - mensalEst, p = mensalEst / mensalPrev * 100;

  /* 0. resumo: os tres numeros que contam a historia */
  document.getElementById("orc-resumo").innerHTML = `
    <div class="orc-num"><b>${mi(mensalPrev)}</b><span>previstos por mês no contrato, para ${num(postos)} postos</span></div>
    <div class="orc-num"><b>${mi(mensalEst)}</b><span>custo estimado dos ${num(pessoas)} trabalhadores informados (${num(p, 0)}%)</span></div>
    <div class="orc-num orc-num-dif"><b>${milR(dif)}</b><span>por mês em postos previstos sem trabalhador informado (${milR(dif * 12)} por ano)</span></div>
    <div class="orc-num"><b>R$ ${num(Math.round(mensalEst / pessoas))}</b><span>por mês, em média, por trabalhador informado (valor do posto, não salário)</span></div>`;   /* [17] */

  /* [22] sensibilidade: alguns itens tiveram a jornada presumida (40h). Se cada trabalhador desses itens
     estivesse no posto mais barato, ou no mais caro, da mesma funcao, o custo estimado mudaria assim: */
  const porItem = Object.fromEntries(itens.map(r => [r.item, r]));
  let baixo = mensalEst, alto = mensalEst, presumidos = 0;
  comp.forEach(r => {
    const it = porItem[r.item];
    if (!it || !/presumid/i.test(String(it.regime_inferido)) || !r.trabalhadores) return;
    presumidos++;
    const precos = itens.filter(x => x.funcao === it.funcao).map(x => x.valor_unitario_mensal_rs);
    baixo += r.trabalhadores * (Math.min(...precos) - r.valor_unitario_mensal_rs);
    alto += r.trabalhadores * (Math.max(...precos) - r.valor_unitario_mensal_rs);
  });
  /* [21] o numero de postos e uma leitura; [22] a faixa de variacao */
  document.getElementById("orc-resumo-nota").textContent =
    `Postos por mês = quantidade anual de cada item ÷ 12 (leitura do ODSS). O custo estimado supõe que cada trabalhador ocupa um posto do item da sua função e jornada` +
    (presumidos ? `; em ${presumidos} itens com trabalhadores informados a jornada foi presumida (40h). Se essa suposição estiver errada, o custo estimado ficaria entre ${mi(baixo)} e ${mi(alto)} por mês.` : ".");

  /* 1. previsto x estimado, por mes */
  document.getElementById("orc-mensal").innerHTML = `
    <div class="orc-comp" data-dica-area>
      <div class="rot">Previsto no contrato<small>${num(postos)} postos por mês</small></div>
      <div class="orc-trilho" tabindex="0" data-dica="${esc(dTit("Previsto no contrato") + dNum(reais(mensalPrev), "por mês") + dExtra(`${num(postos)} postos x o valor de cada posto (itens 1 a ${itens.length}).`))}">
        <span class="cheio" style="width:100%"></span>
      </div>
      <div class="orc-val">${mi(mensalPrev)}</div>
      <div class="rot">Estimado com os trabalhadores informados<small>${num(pessoas)} pessoas</small></div>
      <div class="orc-trilho" tabindex="0" data-dica="${esc(dTit("Estimado com os trabalhadores informados") + dNum(reais(mensalEst), `por mês · ${num(p, 0)}% do previsto`) + dExtra(`Cada trabalhador informado vezes o valor do posto da função dele. Ficam de fora ${milR(dif)} por mês em postos sem trabalhador informado.`))}">
        <span class="cheio" style="width:${p}%"></span><span class="vazio" style="width:${100 - p}%"></span>
      </div>
      <div class="orc-val">${mi(mensalEst)}</div>
    </div>
    <div class="legenda orc-leg" aria-hidden="true">
      <span><i class="quadradinho" style="background:var(--azul)"></i>Postos com trabalhador informado</span>
      <span><i class="quadradinho orc-q-vazio"></i>Postos previstos sem trabalhador informado</span>
    </div>`;
  const resto = m.valor_anual_contrato_rs - anualItens;
  document.getElementById("orc-mensal-nota").textContent =
    `Os itens de postos (1 a ${itens.length}) somam ${reais(anualItens)} por ano.` +
    (resto > 1 ? ` O contrato vale ${reais(m.valor_anual_contrato_rs)}: a diferença de ${reais(resto)} é do item ${itens.length + 1}, que não está detalhado nos dados do painel.` : "");

  /* 2. para onde vai o dinheiro (por funcao) */
  const porFuncao = agrupar(itens, "funcao", "valor_total_anual_rs").sort((a, b) => b.val - a.val);
  const maxF = porFuncao[0].val, MOSTRAR = 10;
  /* as 10 maiores e, se sobrar, uma linha "Outras N funcoes" */
  const visiveis = porFuncao.length > MOSTRAR + 1 ? porFuncao.slice(0, MOSTRAR) : porFuncao;
  const outras = porFuncao.slice(visiveis.length);
  if (outras.length) visiveis.push({ rot: `Outras ${outras.length} funções`, val: soma(outras, "val"), outras });
  document.getElementById("orc-funcoes").innerHTML = `<div class="barras-h orc-barras" data-dica-area>${visiveis.map(l => {
    const its = itens.filter(r => r.funcao === l.rot);
    const extra = l.outras
      ? l.outras.map(o => `${esc(o.rot)}: ${milR(o.val)}`).join("<br>")
      : its.map(r => `${esc(r.regime)}: ${num(r.postos_por_mes)} postos · ${milR(r.valor_total_anual_rs)}`).join("<br>");
    return `
      <div class="rot">${esc(l.rot)}</div>
      <div class="trilho" tabindex="0" data-dica="${esc(dTit(esc(l.rot)) + dNum(reais(l.val), `por ano · ${pct(l.val, anualItens)} dos postos`) + dExtra(extra))}">
        <div class="barra${l.outras ? " orc-outras" : ""}" style="width:${l.val / maxF * 70}%"></div>
        <span class="val">${milR(l.val)} <small>${pct(l.val, anualItens, 0)}</small></span>
      </div>`;
  }).join("")}</div>` + detalhesTabela(
    [{ t: "Função", k: "rot" }, { t: "Valor por ano", f: r => reais(r.val), num: 1 }, { t: "Parte", f: r => pct(r.val, anualItens), num: 1 }], porFuncao);

  /* 3. quanto custa um posto (faixa por funcao, conforme a jornada) */
  const faixas = [...new Set(itens.map(r => r.funcao))].map(f => {
    const its = itens.filter(r => r.funcao === f).sort((a, b) => a.valor_unitario_mensal_rs - b.valor_unitario_mensal_rs);
    return { f, its, min: its[0].valor_unitario_mensal_rs, max: its[its.length - 1].valor_unitario_mensal_rs,
      postos: its.reduce((a, r) => a + (Number(r.postos_por_mes) || 0), 0) };
  }).sort((a, b) => b.max - a.max);
  const topo = Math.max(...faixas.map(x => x.max));
  const base = Math.floor(Math.min(...faixas.map(x => x.min)) / 1000) * 1000;   /* escala comeca perto do menor valor */
  /* os pontos usam a pista inteira; o valor fica numa coluna propria, sempre dentro do cartao */
  const pos = v => (3 + (v - base) / (topo - base) * 94).toFixed(2) + "%";
  const real0 = v => "R$ " + num(Math.round(v));
  /* na: o quadro mostra sempre todas as funcoes (antes recolhia as de ate 2 postos) */
  const tudoAberto = document.documentElement.classList.contains("na");
  const menor = x => !tudoAberto && x.postos <= 2 ? " vg-menor" : "";   /* cargos com ate 2 postos: recolhidos */
  document.getElementById("orc-posto").innerHTML = `<div class="orc-faixas" data-dica-area>${faixas.map(x => `
      <div class="rot${menor(x)}">${esc(x.f)}</div>
      <div class="orc-pista${menor(x)}" tabindex="0" data-dica="${esc(dTit(esc(x.f)) + dExtra(x.its.map(r => `${esc(r.regime)}: <b>${reais(r.valor_unitario_mensal_rs)}</b> por mês`).join("<br>")))}">
        <span class="liga" style="left:${pos(x.min)};width:calc(${pos(x.max)} - ${pos(x.min)})"></span>
        <span class="p" style="left:${pos(x.min)}"></span>${x.max > x.min ? `<span class="p" style="left:${pos(x.max)}"></span>` : ""}
      </div>
      <div class="orc-faixa-val${menor(x)}">${x.max > x.min ? `${real0(x.min)} a ${num(Math.round(x.max))}` : real0(x.max)}</div>
    `).join("")}</div>` + (tudoAberto ? "" : botaoExpandir(faixas.filter(x => x.postos <= 2).length)) +
    /* custo item a item: o detalhamento para quem quer conferir */
    `<details class="tabela-det"><summary>Ver o custo item por item</summary>${tabela([
      { t: "Item", k: "item", num: 1 }, { t: "Função", k: "funcao" }, { t: "Jornada", k: "regime" },
      { t: "Postos por mês", f: r => num(r.postos_por_mes), num: 1 },
      { t: "Valor do posto por mês", f: r => reais(r.valor_unitario_mensal_rs), num: 1 },
      { t: "Valor por ano", f: r => reais(r.valor_total_anual_rs), num: 1 },
    ], [...itens].sort((a, b) => b.valor_total_anual_rs - a.valor_total_anual_rs))}</details>`;

  ligarExpandir(document.getElementById("orc-posto"));

  /* concentracao: quantas funcoes levam a maior parte do dinheiro, e o valor por area */
  const ordem = [...porFuncao];
  let acc = 0, k = 0;
  /* as 4 funcoes que mais custam */
  while (k < Math.min(4, ordem.length)) { acc += ordem[k].val; k++; }
  const topo4 = ordem.slice(0, k), restoConc = anualItens - acc;
  /* n9: degraus bem separados, do mais forte (maior fatia) ao mais fraco, com o % dentro da barra */
  const ordemClara = document.documentElement.classList.contains("n9");
  const tons = ordemClara ? ["var(--conc-1)", "var(--conc-2)", "var(--conc-3)", "var(--conc-4)", "var(--conc-4)"] : ["var(--azul)", "#2F6FB0", "#5B95D6", "#8DB8EA", "#B9D3EF"];
  const rotSeg = (v, i) => ordemClara && v / anualItens >= .07 ? `<em style="color:var(--conc-t${i + 1})">${pct(v, anualItens, 0)}</em>` : "";
  const areaDe = Object.fromEntries(doMuni("funcao_regime").map(r => [r.funcao, r.area]));
  const porArea = new Map();
  itens.forEach(r => { const a = areaDe[r.funcao] || (typeof AREA_DO_PAINEL !== "undefined" && AREA_DO_PAINEL[r.funcao]) || "Outras"; porArea.set(a, (porArea.get(a) || 0) + r.valor_total_anual_rs); });
  const areas = [...porArea].sort((a, b) => b[1] - a[1]), maxA = areas[0][1];
  document.getElementById("orc-concentra").innerHTML = `
    <p class="conc-frase"><b>${k} funções</b> ficam com <b>${pct(acc, anualItens, 0)}</b> do valor anual dos postos.</p>
    <div class="conc-barra" role="img" aria-label="${esc(topo4.map(l => `${l.rot}: ${pct(l.val, anualItens, 0)}`).join("; "))}; outras: ${pct(restoConc, anualItens, 0)}">
      ${topo4.map((l, i) => `<span style="width:${(l.val / anualItens * 100).toFixed(2)}%;background:${tons[i] || tons[4]}">${rotSeg(l.val, i)}</span>`).join("")}<span class="conc-resto" style="width:${(restoConc / anualItens * 100).toFixed(2)}%">${ordemClara && restoConc / anualItens >= .07 ? `<em style="color:var(--conc-t5)">${pct(restoConc, anualItens, 0)}</em>` : ""}</span>
    </div>
    <ul class="conc-leg${ordemClara ? " conc-leg-ordem" : ""}">${topo4.map((l, i) => `<li><i style="background:${tons[i] || tons[4]}"></i>${ordemClara ? `<span class="conc-pos">${i + 1}º</span>` : ""}${esc(l.rot)} <b>${pct(l.val, anualItens, 0)}</b></li>`).join("")}<li><i class="conc-resto"></i>Outras ${ordem.length - k} funções <b>${pct(restoConc, anualItens, 0)}</b></li></ul>
    <h4 class="conc-tit">Valor anual por área</h4>
    <div class="conc-areas">${areas.map(([a, v]) => `
      <div class="vg-rot">${esc(a)}</div>
      <div class="conc-pista"><span style="width:${(v / maxA * 62).toFixed(2)}%"></span><small>${milR(v)}</small></div>`).join("")}
    </div>`;

  /* [18] quanto custa a noite */
  const pares = [...new Set(itens.map(r => r.funcao))].map(f => {
    const d = itens.find(r => r.funcao === f && /12x36 diurno/i.test(r.regime));
    const n = itens.find(r => r.funcao === f && /12x36 noturno/i.test(r.regime));
    return d && n ? { f, d: d.valor_unitario_mensal_rs, n: n.valor_unitario_mensal_rs } : null;
  }).filter(Boolean).sort((a, b) => (b.n / b.d) - (a.n / a.d));
  const maxN = Math.max(...pares.map(x => x.n), 1);
  document.getElementById("orc-noite").innerHTML = pares.length ? `<div class="noite-linhas">${pares.map(x => `
      <div class="vg-rot">${esc(x.f)}</div>
      <div class="noite-barras" tabindex="0" aria-label="${esc(x.f)}: ${reais(x.d)} de dia e ${reais(x.n)} de noite">
        <div class="noite-l"><span class="noite-b dia" style="--w:${(x.d / maxN * 100).toFixed(2)}"></span><small>dia ${reais(x.d)}</small></div>
        <div class="noite-l"><span class="noite-b noite" style="--w:${(x.n / maxN * 100).toFixed(2)}"></span><small>noite ${reais(x.n)}</small></div>
      </div>
      <div class="noite-dif">+${num((x.n / x.d - 1) * 100, 1)}%</div>`).join("")}</div>
`
    : `<p class="nota">Não há funções com plantão de dia e de noite neste contrato.</p>`;

  /* 4. pagamentos de fato (quando houver dados) ou o que falta pedir */
  pagamentosPromessa ||= fetch("dados/pagamentos.csv").then(r => r.ok ? r.text() : "").then(t => t ? lerCSV(t) : []).catch(() => []);
  pagamentosPromessa.then(rows => renderPagamentos(rows.filter(r => !("municipio" in r) || r.municipio === muni), mensalPrev));
}

function renderPagamentos(pg, mensalPrev) {
  const el = document.getElementById("orc-pagamentos");
  /* a lista do que falta pedir fica no fim da pagina, junto das limitacoes */
  const falta = document.getElementById("falta-gasto");
  if (falta) falta.innerHTML = `
      <h3>O que falta para acompanhar o gasto</h3>
      <p class="nota nota-topo">Com estes dados, o painel passa a mostrar quanto foi pago de fato, mês a mês, ao lado do previsto no contrato (seção "O dinheiro do contrato").</p>
      <dl class="limitacoes orc-falta">
        <dt>Pagamentos mensais à empresa</dt>
        <dd>Empenhos, liquidações e pagamentos do contrato. Podem estar no Portal da Transparência do município, sem precisar de novo pedido.</dd>
        <dt>Medições e notas fiscais de cada mês</dt>
        <dd>Mostram se a Prefeitura paga só pelos postos ocupados ou pelo contrato cheio.</dd>
        <dt>Planilha de custos e formação de preços</dt>
        <dd>Abre o valor de cada posto em salário, encargos, benefícios e lucro da empresa. Responderia também quanto ganha o trabalhador.</dd>
        <dt>Aditivos, reajustes e repactuações</dt>
        <dd>Mudanças de valor ou de quantidade desde o início dos serviços.</dd>
      </dl>`;
  el.hidden = !pg.length;
  if (!pg.length) {
    el.innerHTML = "";
    return;
  }
  pg.sort((a, b) => String(a.mes).localeCompare(String(b.mes)));
  const max = Math.max(mensalPrev, ...pg.map(r => r.valor_pago_rs));
  const total = soma(pg, "valor_pago_rs");
  const nomeMes = s => { const [a, mm] = String(s).split("-"); return mm ? `${NOME_MES[+mm - 1]}/${a.slice(2)}` : s; };
  el.innerHTML = `
    <h3>Pago de fato, mês a mês</h3>
    <p class="nota nota-topo">${reais(total)} pagos em ${pg.length} ${pg.length > 1 ? "meses" : "mês"}. A linha tracejada é o valor mensal previsto no contrato (${mi(mensalPrev)}).</p>
    <div class="orc-meses" data-dica-area style="--linha-prev:${(mensalPrev / max * 100).toFixed(2)}%">
      ${pg.map(r => `<div class="orc-mes" tabindex="0" data-dica="${esc(dTit(nomeMes(r.mes)) + dNum(reais(r.valor_pago_rs), `pago · ${pct(r.valor_pago_rs, mensalPrev, 0)} do previsto`) + (r.fonte ? dExtra(esc(r.fonte)) : ""))}">
        <span class="barra" style="height:${(r.valor_pago_rs / max * 100).toFixed(2)}%"></span><small>${nomeMes(r.mes)}</small></div>`).join("")}
    </div>`;
}
