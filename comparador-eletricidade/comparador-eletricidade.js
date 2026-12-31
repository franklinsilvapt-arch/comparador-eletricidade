/* Comparador de eletricidade - literaciafinanceira.pt
   Dados: ofertas comerciais comunicadas a ERSE (data/ofertas.json, gerado todos os dias por scripts/atualizar_ofertas.py).
   Calculo da fatura: mesma metodologia do simulador de precos da ERSE (validado ao centimo nos consumidores-tipo), mais a taxa de exploracao da DGEG.
   Reutiliza o CSS do comparador de depositos (#lf-dp .dp-*) mais o suplemento comparador-eletricidade.css. */
(function () {
  'use strict';
  if (window.__lfElInit) return;
  window.__lfElInit = true;

  var SRC = (document.currentScript && document.currentScript.src) || '';
  var BASE = SRC ? SRC.replace(/[^\/]*(\?.*)?$/, '') : 'https://franklinsilvapt-arch.github.io/comparador-eletricidade/';
  var DATA_URL = BASE + 'data/ofertas.json';
  /* Copia do repositorio servida pelo jsDelivr: usada se o GitHub Pages falhar (como na avaria de 6/10/2026). Pode ter ate 12 h de atraso. */
  var BASE_ALT = 'https://cdn.jsdelivr.net/gh/franklinsilvapt-arch/comparador-eletricidade@main/comparador-eletricidade/';

  /* ---------- Parametros regulados (ERSE, 2026) ---------- */
  var POTS = [1.15, 2.3, 3.45, 4.6, 5.75, 6.9, 10.35, 13.8, 17.25, 20.7, 27.6, 34.5, 41.4];
  /* Termo fixo das tarifas de acesso as redes em BTN, EUR/dia (so e preciso ate 3,45 kVA, onde tem IVA a 6%) */
  var TAR_POT = [0.0573, 0.1145, 0.1718];
  var IEC = 0.001;            /* imposto especial de consumo, EUR/kWh */
  var CAV = 2.85;             /* contribuicao audiovisual, EUR/mes */
  var KWH_IVA6 = 200, KWH_IVA6_FAM = 300; /* kWh por 30 dias com IVA a 6%, potencias ate 6,9 kVA */
  /* Tarifa social 2026 (ERSE): desconto no termo fixo em EUR/dia por potencia (1,15 a 6,9 kVA) e na energia em EUR/kWh
     (igual em todos os periodos horarios), isencao do IEC e contribuicao audiovisual reduzida para 1 EUR/mes.
     Valores iguais aos que o simulador da ERSE aplica a todas as ofertas. */
  var TS_POT = [0.0361, 0.0722, 0.1083, 0.1444, 0.1806, 0.2166];
  var TS_KWH = 0.0468, CAV_TS = 1, IEC_TS = 0;
  var CAV_MIN_KWH = 400;      /* abaixo deste consumo anual nao se paga contribuicao audiovisual */
  /* Taxa de exploracao da DGEG, EUR/mes com IVA a 23%. O simulador da ERSE nao a conta, mas vem em todas as faturas. */
  var DGEG = 0.07;
  /* Ofertas indexadas: a ERSE calcula os precos com um preco OMIE de referencia (futuros a 3 meses, em ofertas.json: omie_ref).
     O comparador ajusta-os ao OMIE real (data/omie.json): preco = preco ERSE + PERDAS x (OMIE do periodo - referencia).
     PERDAS e o coeficiente medio de perdas da rede em BTN usado nas formulas dos comercializadores (cerca de 1,16). */
  var PERDAS = 1.16;
  var OMIE_URL = BASE + 'data/omie.json';
  var FATURA_URL = BASE + 'fatura.js';
  var EREDES_URL = BASE + 'eredes.js';
  var OMIE_QH_URL = BASE + 'data/omie_qh.json';
  /* Leitor por AI (funcao no Vercel, repositorio pedrofintech/lf-site-assets, leitor-fatura/api/ler.js). So e chamado depois de a pessoa aceitar. */
  var AI_URL = 'https://lf-site-assets-leitor-fatura.vercel.app/api/ler';
  /* O CSS e carregado pelo proprio script com a mesma versao, para nunca ficar um CSS antigo em cache com um JS novo */
  var VERSAO = '20261113';
  (function () {
    var href = BASE + 'comparador-eletricidade.css?v=' + VERSAO;
    if (document.querySelector('link[href="' + href + '"]')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href;
    l.onerror = function () { var l2 = document.createElement('link'); l2.rel = 'stylesheet'; l2.href = BASE_ALT + 'comparador-eletricidade.css?v=' + VERSAO; document.head.appendChild(l2); };
    document.head.appendChild(l);
  })();
  /* Estes valores sao so a reserva: o ofertas.json traz os parametros calibrados todos os dias com o simulador da ERSE. */
  function aplicarParams(P) {
    if (!P) return;
    if (P.TAR_POT) TAR_POT = P.TAR_POT; if (P.TS_POT) TS_POT = P.TS_POT;
    if (P.IEC != null) IEC = P.IEC; if (P.CAV != null) CAV = P.CAV;
    if (P.KWH_IVA6) KWH_IVA6 = P.KWH_IVA6; if (P.KWH_IVA6_FAM) KWH_IVA6_FAM = P.KWH_IVA6_FAM;
    if (P.TS_KWH != null) TS_KWH = P.TS_KWH; if (P.CAV_TS != null) CAV_TS = P.CAV_TS; if (P.IEC_TS != null) IEC_TS = P.IEC_TS;
    if (P.CAV_MIN_KWH != null) CAV_MIN_KWH = P.CAV_MIN_KWH;
  }

  var NOMES = {
    TUR: 'Mercado regulado', ALFAENERGIA: 'Alfa Energia', AUDAX: 'Audax', COOP: 'Coopérnico', EDPC: 'EDP',
    END: 'Endesa', ENIPLENITUDE: 'Plenitude', EZUENERGIA: 'EZU Energia', GALP: 'Galp', GOLD: 'Goldenergy',
    IBD: 'Iberdrola', IBELECTRA: 'Ibelectra', JAFPLUS: 'JAFplus', LUZBOA: 'Luzboa', LUZIGAS: 'Luzigás', MUON: 'MUON',
    MEOENERGIA: 'MEO Energia', NABALIAENERGIA: 'Nabalia Energia', NOSSAENERGIA: 'Nossa Energia', OENEO: 'Oeneo',
    PORTULOGOS: 'Portulogos', REPSOL: 'Repsol', YESENERGY: 'Yes Energy', ACCIONA: 'Acciona', ELERGONE: 'Elergone',
    LOGICA: 'Logica Energy', 'ZUG POWER': 'Zug Power', G9: 'G9', ROCKWATT: 'Rockwatt'
  };
  /* Logotipos em logos/<codigo em minusculas>.png. LARGOS: logotipos horizontais, recortados por CSS para mostrar so o simbolo no quadrado. */
  var LOGOS = { TUR: 1, ALFAENERGIA: 1, AUDAX: 1, COOP: 1, EDPC: 1, END: 1, ENIPLENITUDE: 1, EZUENERGIA: 1, GALP: 1, GOLD: 1, IBD: 1,
    IBELECTRA: 1, JAFPLUS: 1, LUZBOA: 1, LUZIGAS: 1, MUON: 1, MEOENERGIA: 1, NABALIAENERGIA: 1, NOSSAENERGIA: 1, OENEO: 1, PORTULOGOS: 1, REPSOL: 1, YESENERGY: 1, G9: 1 };
  var LARGOS = { COOP: 1, END: 1, IBD: 1 };
  var NOMES_ERSE = {};
  function nomeDe(c) { return NOMES[c] || NOMES_ERSE[c] || c; }
  function ficheiroLogo(c) { return c.toLowerCase().replace(/ /g, ''); }

  var PERFIS = [
    { k: 'p1', l: 'Casal sem filhos', kwh: 1900, pot: 2 },
    { k: 'p4', l: 'Casal + 1 filho', kwh: 3400, pot: 3 }, /* a meio caminho dos dois perfis da ERSE (sem referencia propria) */
    { k: 'p2', l: 'Casal + 2 filhos', kwh: 5000, pot: 5 },
    { k: 'p3', l: 'Casal + 4 filhos', kwh: 10900, pot: 7 }
  ];
  var TARIFAS = { s: 'Simples', b: 'Bi-horária', t: 'Tri-horária' };

  var FILTROS = [
    { k: 'semServ', i: 'wal', l: 'Sem serviços adicionais', f: function (o) { return o.f.charAt(4) === '0'; } },
    { k: 'semCond', i: 'usr', l: 'Sem restrições de adesão', f: function (o) { return o.f.charAt(2) === '0'; } },
    { k: 'mb', i: 'card', l: 'Sem débito direto obrigatório', f: function (o) { return !o.pg || o.pg !== '100'; } }
  ];

  var S = {
    data: null, erro: false,
    unid: 'eur', valor: 45, kwhIn: null, eurIn: 45, eurTocado: false, kwhMes: 0, pot: 2, tarifa: 'auto', vazio: 40, ponta: 20, fam: false, social: false, idx: false, mais: false, ciclo: 'd', omie: null,
    on: {}, novo: true, open: null, visible: 10, formOpen: true, perfil: null,
    ver: 'melhor', com: '', sort: 'total', meuCom: '', meuId: '', fat: null, meuFat: null, calculado: false
  };
  /* F = o que esta no formulario; S = o que foi comparado (so muda ao carregar em "Comparar ofertas") */
  var CAMPOS = ['unid', 'valor', 'kwhIn', 'eurIn', 'eurTocado', 'kwhMes', 'pot', 'tarifa', 'vazio', 'ponta', 'ciclo', 'fam', 'social', 'novo', 'perfil', 'meuCom', 'meuId'];
  var F = {};
  function sincronizarF() { CAMPOS.forEach(function (k) { F[k] = S[k]; }); }
  sincronizarF();
  function alterado() { return S.calculado && CAMPOS.some(function (k) { return k !== 'kwhMes' && F[k] !== S[k]; }); }
  function comparar(semScroll) {
    if (!temConsumo(F)) { S.erroForm = 'Indica o consumo em kWh ou quanto pagas por mês.'; render(); refocus('elKwh'); return; }
    S.erroForm = '';
    CAMPOS.forEach(function (k) { S[k] = F[k]; });
    S.calculado = true; S.visible = 10; S.open = null;
    if (semScroll) { S.formOpen = false; render(); return; } /* fatura lida: a pessoa confirma os dados primeiro e desce quando quiser */
    /* Em dois passos, para a pagina deslizar para baixo ate as ofertas (sobretudo em mobile, onde o formulario e alto):
       1) os resultados aparecem por baixo do formulario e a pagina desce ate eles;
       2) depois o formulario fecha-se na faixa, com a posicao ajustada para as ofertas nao saltarem no ecra. */
    S.formOpen = true; render();
    var alvo = alvoResultados();
    if (!alvo) { S.formOpen = false; render(); return; }
    var topo = alvo.getBoundingClientRect().top + window.pageYOffset - MARGEM_TOPO;
    if (topo > window.pageYOffset) rolar(topo, true); else topo = window.pageYOffset;
    var token = ++scrollToken;
    esperarScroll(topo, function () {
      if (token !== scrollToken || S.formOpen === false) return;
      var antes = alvoResultados(), yAntes = antes ? antes.getBoundingClientRect().top : 0;
      S.formOpen = false; render();
      var depois = alvoResultados();
      if (depois) rolar(window.pageYOffset + (depois.getBoundingClientRect().top - yAntes), false);
    });
  }
  var MARGEM_TOPO = 120, scrollToken = 0; /* a mesma margem do scroll-margin-top no CSS (barra de navegacao fixa) */
  function alvoResultados() { return document.querySelector('#lf-dp .el-anl, #lf-dp .el-banner, #lf-dp .dp-bar'); }
  /* O site usa o Lenis (scroll suave). Um window.scrollTo durante uma animacao do Lenis (por exemplo, logo depois de a
     pessoa rodar a roda do rato) e anulado por ele e a pagina nao desce. Com o Lenis presente, o scroll passa por ele. */
  function rolar(y, suave) {
    var L = window.lenis;
    if (L && typeof L.scrollTo === 'function') L.scrollTo(y, { immediate: !suave, duration: suave ? 0.9 : 0, force: true, lock: suave });
    else window.scrollTo({ top: y, behavior: suave ? 'smooth' : 'auto' });
  }
  function esperarScroll(topo, fim) {
    /* chama fim() quando a pagina chega ao destino (ou desiste ao fim de 1,2 s, se a pessoa mexer entretanto) */
    var inicio = Date.now();
    (function ver() {
      var chegou = Math.abs(window.pageYOffset - topo) < 2 || window.innerHeight + window.pageYOffset >= document.documentElement.scrollHeight - 2;
      if (chegou || Date.now() - inicio > 1200) { setTimeout(fim, chegou ? 80 : 0); return; }
      requestAnimationFrame(ver);
    })();
  }

  /* ---------- Helpers ---------- */
  function esc(a) { return String(a == null ? '' : a).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /* Link do botao: a pagina comercial da oferta (LinkOfertaCom da ERSE), salvo quando essa e um PDF, uma FAQ ou a pagina inicial
     e a pagina de contratacao da oferta e mais especifica, ou quando esta e a pagina da campanha (ex.: EDP "campanha-vinte"). */
  function linkFraco(u) { return !u || /\.pdf(\?|$)|\/faq|perguntas-frequentes|\/contact/i.test(u) || /^https?:\/\/[^\/]+\/?$/i.test(u); }
  function host(u) { var m = /^https?:\/\/(?:www\.)?([^\/]+)/i.exec(u || ''); return m ? m[1].toLowerCase() : ''; }
  var LINK_COM = null; /* por site, a pagina de ofertas mais usada nas suas ofertas (para quando a da oferta e um PDF) */
  /* Links de parceiros (afiliacao): substituem o link da ERSE no botao. Endesa via Suebi (nov 2026); manter igual ao preco-kwh.js */
  var LINK_PARCEIRO = { END: 'https://tracking.suebiads.com/B8B25F/38QT3FR/?uid=2072&sub1=literaciafinanceira' };
  function linkOferta(o) {
    if (LINK_PARCEIRO[o.c]) return LINK_PARCEIRO[o.c];
    if (o.ce &&!linkFraco(o.ce) && (linkFraco(o.u) || /campanha|promo/i.test(o.ce) && !/campanha|promo/i.test(o.u || ''))) return o.ce;
    if (!linkFraco(o.u)) return o.u;
    if (/^https?:/i.test(o.web || '') && !linkFraco(o.web)) return o.web;
    if (!LINK_COM && S.data) {
      var cont = {}; LINK_COM = {};
      S.data.ofertas.forEach(function (x) { var h = host(x.u); if (h && !linkFraco(x.u)) { var k = h + '|' + x.u; cont[k] = (cont[k] || 0) + 1; if (!LINK_COM[h] || cont[k] > cont[h + '|' + LINK_COM[h]]) LINK_COM[h] = x.u; } });
    }
    return (LINK_COM && LINK_COM[host(o.u)]) || o.u || o.ce || '';
  }
  function url(u) { return /^https?:\/\//i.test(u || '') ? esc(u) : ''; }
  function milhar(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function eur(v) { var p = Math.abs(v).toFixed(2).split('.'); return (v < 0 ? '-' : '') + milhar(p[0]) + ',' + p[1] + '€'; }
  function eurInt(v) { return (v < 0 ? '-' : '') + milhar(String(Math.round(Math.abs(v)))) + '€'; }
  function num(v, d) { return v.toFixed(d).replace('.', ','); }
  function potTxt(p) { return String(p).replace('.', ',') + ' kVA'; }
  function meses(n) { return n + (n === 1 ? ' mês' : ' meses'); }
  function dataPT(iso) {
    var M = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    var p = String(iso || '').split('-'); if (p.length < 3) return '';
    return parseInt(p[2], 10) + ' de ' + M[parseInt(p[1], 10) - 1] + ' de ' + p[0];
  }
  function dataSemAno(iso) { return dataPT(iso).replace(/ de \d{4}$/, ''); }
  function dataCurta(iso) { var M = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']; var q = String(iso || '').split('-'); return q.length === 3 ? parseInt(q[2], 10) + ' ' + M[parseInt(q[1], 10) - 1] : ''; }
  function hojeISO() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function pctTxt(v) { return num(v, v % 1 ? 1 : 0) + '%'; }
  function ico(path) { return '<svg class="dp-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg>'; }
  var IC = {
    cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    unl: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
    wal: '<path d="M20 12V8H6a2 2 0 0 1 0-4h12v4"/><path d="M4 6v12a2 2 0 0 0 2 2h14v-4"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>',
    usr: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    leaf: '<path d="M11 20A7 7 0 0 1 4 13c0-6 7-9 16-9 0 9-3 16-9 16Z"/><path d="M4 20c2-4 5-7 9-9"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
    doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
    fam: '<circle cx="9" cy="7" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 21v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M15 14h3a3 3 0 0 1 3 3v4"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8Z"/>',
    wave: '<path d="M3 17l5-6 4 3 4-7 5 6"/>',
    out: '<path d="M7 17 17 7M7 7h10v10"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    down: '<path d="M12 5v14M5 12l7 7 7-7"/>',
    bolt: '<path d="M13 2 3 14h8l-1 8 10-12h-8l1-8Z"/>',
    slid: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="#fff"/><circle cx="15" cy="12" r="2" fill="#fff"/><circle cx="7" cy="18" r="2" fill="#fff"/>',
    bars: '<path d="M4 20V12M10 20V6M16 20v-4M22 20H2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    lupa: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'
  };
  var CARET = '<svg class="dp-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';

  /* ---------- Calculo (metodologia do simulador da ERSE) ---------- */
  /* c = { kwh (ano), vz (parte em vazio), pt (parte em ponta), novo, fam } */
  function calcOpcao(o, i, c, k) {
    var p = o[k] && o[k][i];
    if (!p) return null;
    var omie = null;
    if (o.f.charAt(3) === '1' && c.omie && S.data && S.data.omie_ref) {
      /* precos de energia ajustados do OMIE de referencia da ERSE para o OMIE real do periodo */
      var per = c.omie[c.ciclo || 'd'] || {}, ref = S.data.omie_ref;
      omie = k === 's' ? [c.omie.media] : k === 'b' ? [per.fv, per.vz] : [per.p, per.c, per.vz];
      if (omie.some(function (x) { return x == null; })) omie = null;
      else p = p.map(function (v, j) { return j === 0 ? v : Math.round((v + PERDAS * (omie[j - 1] - ref) / 1000) * 1e5) / 1e5; });
    }
    var pot = POTS[i], kwh = c.kwh, tarDia = TAR_POT[i] || 0, iecKwh = IEC, cavMes = CAV;
    if (c.social) {
      if (i >= TS_POT.length) return null; /* so ate 6,9 kVA */
      p = p.map(function (v, j) { return Math.round((v - (j === 0 ? TS_POT[i] : TS_KWH)) * 1e5) / 1e5; });
      tarDia -= TS_POT[i]; iecKwh = IEC_TS; cavMes = CAV_TS;
    }
    if (kwh < CAV_MIN_KWH) cavMes = 0;
    var lim = (c.fam ? KWH_IVA6_FAM : KWH_IVA6) * 365 / 30;
    var sh6 = pot <= 6.9 && kwh > 0 ? Math.min(1, lim / kwh) : 0;
    var ivaE = sh6 * 1.06 + (1 - sh6) * 1.23;
    var en;
    if (k === 's') en = p[1] * kwh;
    else if (k === 'b') en = p[1] * kwh * (1 - c.vz) + p[2] * kwh * c.vz;
    else { var pt = Math.min(c.pt, 1 - c.vz); en = p[1] * kwh * pt + p[2] * kwh * (1 - c.vz - pt) + p[3] * kwh * c.vz; }
    var tf = p[0] * 365, tar = tarDia * 365;
    var tfIva = pot <= 3.45 ? tar * 1.06 + (tf - tar) * 1.23 : tf * 1.23;
    var enIva = en * ivaE, iec = kwh * iecKwh * 1.23, cav = cavMes * 12 * 1.06, dgeg = DGEG * 12 * 1.23;
    /* Descontos e reembolsos (colunas da ERSE): parte fixa em EUR/ano ja com IVA, % do termo fixo, % da energia
       (a ERSE aplica-a a energia mais o IEC) e EUR/kWh. Validado oferta a oferta com o simulador da ERSE (scripts/validar_erse.py). */
    function desc(a) { return a ? a[0] + a[1] * tf * 1.23 + (a[2] * (en + kwh * iecKwh) + a[3] * kwh) * ivaE : 0; }
    var reemb = desc(o.r), dNovo = c.novo ? desc(o.d) : 0, serv = o.cs || 0;
    var total = enIva + tfIva + iec + cav + dgeg + serv - reemb - dNovo;
    return {
      k: k, total: total, mes: total / 12, p: p, omie: omie,
      energia: en, potencia: tf, iva: (enIva - en) + (tfIva - tf) + kwh * iecKwh * 0.23 + cavMes * 12 * 0.06 + DGEG * 12 * 0.23,
      iec: kwh * iecKwh, cav: cavMes * 12, dgeg: DGEG * 12, serv: serv, reemb: reemb, dNovo: dNovo,
      precoMedio: kwh > 0 ? en / kwh : 0
    };
  }
  /* tarifa: 'auto' compara simples e bi-horaria (e usa tri-horaria se for a unica opcao, caso das potencias acima de 20,7 kVA) */
  function calc(o, i, c, tarifa) {
    if (tarifa !== 'auto') return calcOpcao(o, i, c, tarifa);
    var a = calcOpcao(o, i, c, 's'), b = calcOpcao(o, i, c, 'b');
    if (a && b) return a.total <= b.total ? a : b;
    return a || b || calcOpcao(o, i, c, 't');
  }
  function ctx() { return { kwh: S.kwhMes * 12, vz: S.vazio / 100, pt: S.ponta / 100, novo: S.novo, fam: S.fam, social: S.social, omie: S.omie, ciclo: S.ciclo }; }
  /* Oferta pelo id, incluindo a oferta virtual 'FATURA' construida com os precos lidos da fatura */
  function ofertaPorId(id) {
    if (!id) return null;
    if (id === 'FATURA') return S.meuFat;
    for (var q = 0; q < S.data.ofertas.length; q++) if (S.data.ofertas[q].id === id) return S.data.ofertas[q];
    return null;
  }
  function regulada() { for (var i = 0; i < S.data.ofertas.length; i++) if (S.data.ofertas[i].c === 'TUR') return S.data.ofertas[i]; return null; }
  /* Fatura do regulado com os dados do formulario (F): a estimativa do consumo a partir do valor pago tem de usar
     a potencia e as opcoes que a pessoa escolheu agora, nao as da ultima simulacao. */
  function faturaRegulada(kwhAno) {
    var t = regulada(), c = { kwh: kwhAno, vz: F.vazio / 100, pt: F.ponta / 100, novo: F.novo, fam: F.fam, social: F.social, omie: S.omie, ciclo: F.ciclo };
    if (!t) return null;
    return calcOpcao(t, F.pot, c, 's') || calcOpcao(t, F.pot, c, 't');
  }
  /* Quem so sabe quanto paga: estima o consumo que da essa fatura aos precos do mercado regulado */
  function kwhDaFatura(eurMes) {
    var alvo = eurMes * 12, a = 0, b = 250000, r0 = faturaRegulada(CAV_MIN_KWH);
    if (!r0 || alvo <= r0.total) return Math.min(CAV_MIN_KWH / 12, 33);
    for (var n = 0; n < 50; n++) { var m = (a + b) / 2, r = faturaRegulada(m); if (r.total < alvo) a = m; else b = m; }
    return (a + b) / 2 / 12;
  }
  /* kwhIn (consumo em kWh/mes) manda; sem ele, o consumo e estimado a partir do valor pago (eurIn) aos precos do regulado.
     unid/valor ficam derivados, para o resumo e para o link partilhavel. */
  function atualizarConsumo() {
    if (!S.data) return;
    if (F.kwhIn > 0) { F.unid = 'kwh'; F.valor = F.kwhIn; F.kwhMes = F.kwhIn; }
    else if (F.eurIn > 0) { F.unid = 'eur'; F.valor = F.eurIn; F.kwhMes = kwhDaFatura(F.eurIn); }
    else { F.unid = 'kwh'; F.valor = 0; F.kwhMes = 0; }
  }
  function temConsumo(X) { return X.kwhIn > 0 || X.eurIn > 0; }

  function resultados() {
    var c = ctx(), todos = [], reg = null, coms = {}, nIdx = 0;
    S.data.ofertas.forEach(function (o) {
      var r = calc(o, S.pot, c, S.tarifa);
      if (!r) return;
      if (o.c === 'TUR') reg = r;
      if (o.f.charAt(3) === '1') { nIdx++; if (!S.idx) return; }
      for (var j = 0; j < FILTROS.length; j++) if (S.on[FILTROS[j].k] && !FILTROS[j].f(o)) return;
      coms[o.c] = 1;
      todos.push({ o: o, r: r });
    });
    var lista;
    if (S.com) lista = todos.filter(function (x) { return x.o.c === S.com; });
    else if (S.ver === 'todas') lista = todos;
    else {
      var porCom = {};
      todos.forEach(function (x) { if (!porCom[x.o.c] || x.r.total < porCom[x.o.c].r.total) porCom[x.o.c] = x; });
      lista = Object.keys(porCom).map(function (k) { return porCom[k]; });
    }
    var f = {
      total: function (a, b) { return a.r.total - b.r.total; },
      energia: function (a, b) { return a.r.precoMedio - b.r.precoMedio || a.r.total - b.r.total; },
      potencia: function (a, b) { return a.r.p[0] - b.r.p[0] || a.r.total - b.r.total; },
      nome: function (a, b) { return nomeDe(a.o.c).localeCompare(nomeDe(b.o.c), 'pt') || a.r.total - b.r.total; }
    }[S.sort] || null;
    lista.sort(f);
    var melhor = todos.slice().sort(function (a, b) { return a.r.total - b.r.total; })[0] || null;
    return { lista: lista, todos: todos, reg: reg, nOfertas: todos.length, coms: Object.keys(coms), melhor: melhor, nIdx: nIdx };
  }

  /* ---------- Render ---------- */
  function tags(o) {
    var t = [];
    if (o.c === 'TUR') t.push('<span class="dp-tag">Tarifa regulada</span>');
    if (o.f.charAt(3) === '1') t.push('<span class="dp-tag is-warn">Preço indexado · estimativa</span>');
    if (o.f.charAt(7) === '1') t.push('<span class="dp-tag is-warn">Só novos clientes</span>');
    if (o.f.charAt(0) === '1') t.push('<span class="dp-tag is-warn">Fidelização</span>');
    if (o.f.charAt(4) === '1') t.push('<span class="dp-tag is-warn">Serviços adicionais</span>');
    if (o.f.charAt(2) === '1') t.push('<span class="dp-tag">Restrições de adesão</span>');
    if (o.f.charAt(1) === '1') t.push('<span class="dp-tag">100% renovável</span>');
    if (o.src === 'site') t.push('<span class="dp-tag">Preço do site da empresa</span>');
    if (o.id === S.meuId) t.push('<span class="dp-tag is-warn">O teu tarifário atual</span>');
    return t.join(' ');
  }
  function iniciais(nome) {
    var w = nome.replace(/[^A-Za-zÀ-ÿ ]/g, '').split(' ').filter(Boolean);
    return (w.length > 1 ? w[0].charAt(0) + w[1].charAt(0) : nome.slice(0, 2)).toUpperCase();
  }
  function logo(c, nome) {
    return '<span class="dp-logo el-logo' + (LARGOS[c] ? ' el-lg-' + c.toLowerCase() : '') + '"><span class="dp-logo-ini">' + esc(iniciais(nome)) + '</span>' +
      (LOGOS[c] ? '<img src="' + BASE + 'logos/' + ficheiroLogo(c) + '.png" alt="Logótipo ' + esc(c === 'TUR' ? 'SU Eletricidade' : nome) + '" loading="lazy" onload="this.classList.add(\'is-on\')">' : '') + '</span>';
  }
  function lista(bits, nomes, sep) {
    var t = [];
    for (var i = 0; i < nomes.length; i++) if (bits && bits.charAt(i) === '1') t.push(nomes[i]);
    return t.length ? t.join(sep || ', ') : 'Não indicado';
  }
  function energiaKpi(r) {
    if (r.k === 's') return [num(r.p[1], 4) + '€', 'por kWh, sem IVA'];
    if (r.k === 'b') return [num(r.p[1], 4) + '€', 'fora de vazio · ' + num(r.p[2], 4) + '€ em vazio'];
    return [num(r.p[1], 4) + '€', 'ponta · ' + num(r.p[2], 4) + '€ cheias · ' + num(r.p[3], 4) + '€ vazio'];
  }

  function cartao(it, idx, base, baseLabel) {
    var o = it.o, r = it.r, nome = nomeDe(o.c), aberto = S.open === o.id;
    var dif = base != null ? base - r.total : null, poup;
    /* poupanca por baixo da fatura por mes: "5,70€ a menos por mês" + "face ao regulado" */
    var ref = baseLabel.replace(/^Face /, 'face ');
    if (o.c === 'TUR' && !(S.eurIn > 0 && S.eurTocado) && !S.meuId) poup = '<div class="el-poup is-ref">É a referência</div>';
    else if (dif == null) poup = '';
    else if (dif >= 0.5) poup = '<div class="el-poup el-pos">' + eur(dif / 12) + ' a menos por mês</div><div class="dp-kpi-s">' + ref + '</div>';
    else if (dif <= -0.5) poup = '<div class="el-poup el-neg">' + eur(-dif / 12) + ' a mais por mês</div><div class="dp-kpi-s">' + ref + '</div>';
    else poup = '<div class="el-poup is-ref">Igual ' + ref + '</div>';

    var ek = energiaKpi(r), link = url(linkOferta(o));
    var cta = link ? '<a class="dp-btn" href="' + link + '" target="_blank" rel="' + (LINK_PARCEIRO[o.c] ? 'sponsored nofollow noopener' : 'nofollow noopener') + '" data-stop>Ir para a ' + esc(o.c === 'TUR' ? 'SU Eletricidade' : nome) + ico(IC.out) + '</a>' : '';

    var h = '<div class="dp-c' + (aberto ? ' is-open' : '') + '" data-id="' + esc(o.id) + '"><div class="dp-c-main">' +
      '<div class="dp-rank">' + (idx + 1) + '</div>' +
      '<div class="dp-ent">' + logo(o.c, nome) + '<div>' +
      '<div class="dp-c-head"><span class="dp-name">' + esc(nome) + '</span></div>' +
      '<div class="dp-prod">' + esc(o.n) + '</div>' + tags(o) + '</div></div>' +
      '<div class="dp-kpis">' +
      '<div class="dp-kpi el-kpi-fat"><div class="dp-kpi-l">' + (o.f.charAt(3) === '1' ? 'Fatura estimada por mês' : 'Fatura por mês') + '</div><div class="dp-kpi-v">' + eur(r.mes) + '</div>' + poup + (r.omie ? '<div class="dp-kpi-s">OMIE de ' + num(S.omie.media, 0) + '€/MWh</div>' : '') + '</div>' +
      '<div class="dp-kpi"><div class="dp-kpi-l">Tarifa</div><div class="dp-kpi-v is-plain">' + TARIFAS[r.k] + '</div><div class="dp-kpi-s">' + (S.tarifa === 'auto' ? 'a mais barata para ti' : '&nbsp;') + '</div></div>' +
      '<div class="dp-kpi"><div class="dp-kpi-l">Energia</div><div class="dp-kpi-v is-plain">' + ek[0] + '</div><div class="dp-kpi-s">' + ek[1] + '</div></div>' +
      '<div class="dp-kpi"><div class="dp-kpi-l">Potência</div><div class="dp-kpi-v is-plain">' + num(r.p[0], 4) + '€</div><div class="dp-kpi-s">por dia, sem IVA</div></div>' +
      '</div>' +
      '<div class="dp-c-cta">' + cta + '<span class="dp-kpi-s">' + (o.f.charAt(3) === '1' ? 'Preço varia com o mercado' : (o.du ? 'Contrato de ' + meses(o.du) : '&nbsp;')) + '</span></div></div>';

    if (aberto) h += detalhe(o, r);
    return h + '<button type="button" class="dp-c-toggle" data-toggle>' + (aberto ? 'Menos detalhes' : 'Ver as contas e as condições') + CARET + '</button></div>';
  }

  function notaIdx(n) {
    /* explica a diferenca entre preco fixo e indexado junto ao botao, em vez de so na nota tecnica do fim da pagina */
    if (!n) return '';
    if (!S.idx) return ''; /* so preco fixo: a explicacao esta no glossario */
    return '<p class="dp-form-note el-idx-nota is-on">Estão incluídas <b>' + n + ' tarifas indexadas</b>, marcadas com a etiqueta "Preço indexado". A fatura delas é uma estimativa com o preço médio do mercado grossista dos últimos 30 dias e sobe e desce todos os meses. As restantes têm preço fixo durante o contrato.</p>';
  }
  function notaIndexada(o, r) {
    var om = S.omie;
    if (!r.omie || !om) return '<b>Preço indexado.</b> O valor mostrado é a estimativa da ERSE com o preço esperado do mercado grossista para os próximos três meses' + (S.data.omie_ref ? ' (' + num(S.data.omie_ref, 2) + '€/MWh)' : '') + '. A fatura real sobe e desce com o mercado.';
    var per = om[S.ciclo || 'd'] || {}, t = '<b>Preço indexado.</b> Estimativa com o preço ' + (om.perfil ? 'do mercado grossista (OMIE) pesado pelo teu consumo de 15 em 15 minutos (ficheiro da E-REDES)' : 'médio do mercado grossista (OMIE)') + ' entre ' + dataPT(om.de) + ' e ' + dataPT(om.ate) + ': ' + num(om.media, 2) + '€/MWh';
    if (r.k === 'b') t += ' (' + num(per.fv, 2) + ' fora de vazio, ' + num(per.vz, 2) + ' em vazio)';
    if (r.k === 't') t += ' (' + num(per.p, 2) + ' em ponta, ' + num(per.c, 2) + ' em cheias, ' + num(per.vz, 2) + ' em vazio)';
    var c = ctx(); c.omie = null;
    var e = calcOpcao(o, S.pot, c, r.k);
    t += '. A ERSE estima ' + num(S.data.omie_ref, 2) + '€/MWh para os próximos três meses com base nos futuros' + (e ? ', o que daria ' + eur(e.mes) + ' por mês' : '') + '. A fatura real sobe e desce com o mercado todos os meses.';
    return t;
  }

  function detalhe(o, r) {
    var c = ctx(), kwhAno = Math.round(c.kwh);
    var kv = function (a, b) { return '<div class="dp-kv"><span>' + a + '</span><span>' + b + '</span></div>'; };
    var a = function (u, t) { u = url(u); return u ? '<a href="' + u + '" target="_blank" rel="nofollow noopener" data-stop>' + t + '</a>' : ''; };
    var linhas = '<table class="dp-sub"><thead><tr><th>Parcela</th><th class="num">Por ano</th></tr></thead><tbody>' +
      '<tr><td>Energia (' + milhar(String(kwhAno)) + ' kWh)</td><td class="num">' + eur(r.energia) + '</td></tr>' +
      '<tr><td>Potência contratada (' + potTxt(POTS[S.pot]) + ')</td><td class="num">' + eur(r.potencia) + '</td></tr>' +
      '<tr><td>Imposto especial de consumo' + (S.social ? ' (isento)' : '') + '</td><td class="num">' + eur(r.iec) + '</td></tr>' +
      '<tr><td>Contribuição audiovisual' + (S.social ? ' (reduzida)' : '') + '</td><td class="num">' + eur(r.cav) + '</td></tr>' +
      '<tr><td>Taxa de exploração da DGEG</td><td class="num">' + eur(r.dgeg) + '</td></tr>' +
      '<tr><td>IVA</td><td class="num">' + eur(r.iva) + '</td></tr>' +
      (r.serv ? '<tr><td>Serviços adicionais obrigatórios</td><td class="num">' + eur(r.serv) + '</td></tr>' : '') +
      (r.reemb ? '<tr><td>Descontos e reembolsos</td><td class="num">-' + eur(r.reemb) + '</td></tr>' : '') +
      (r.dNovo ? '<tr><td>Desconto de novo cliente (1.º ano)</td><td class="num">-' + eur(r.dNovo) + '</td></tr>' : '') +
      '<tr class="is-on"><td>Total</td><td class="num">' + eur(r.total) + '</td></tr></tbody></table>';

    /* A mesma oferta nas tres tarifas, para o consumo e a potencia indicados */
    var ops = '';
    ['s', 'b', 't'].forEach(function (k) {
      var x = calcOpcao(o, S.pot, c, k);
      if (!x) return;
      var pr = k === 's' ? num(x.p[1], 4) + '€' : k === 'b' ? num(x.p[1], 4) + '€ · ' + num(x.p[2], 4) + '€' : num(x.p[1], 4) + '€ · ' + num(x.p[2], 4) + '€ · ' + num(x.p[3], 4) + '€';
      ops += '<tr' + (k === r.k ? ' class="is-on"' : '') + '><td>' + TARIFAS[k] + '</td><td>' + pr + '</td><td class="num">' + num(x.p[0], 4) + '€</td><td class="num">' + eur(x.mes) + '</td></tr>';
    });
    var tabOps = '<div class="dp-h">Esta oferta em cada tarifa, para ' + potTxt(POTS[S.pot]) + '</div><table class="dp-sub el-ops"><thead><tr><th>Tarifa</th><th>Energia por kWh</th><th class="num">Potência por dia</th><th class="num">Fatura por mês</th></tr></thead><tbody>' + ops + '</tbody></table>' +
      '<p class="el-mini">Preços sem IVA. Na bi-horária: fora de vazio e vazio. Na tri-horária: ponta, cheias e vazio.</p>';

    var cond = kv('Tipo de preço', o.c === 'TUR' ? 'Regulado pela ERSE' : (o.f.charAt(3) === '1' ? 'Indexado ao mercado grossista' : 'Fixo')) +
      kv('Fidelização', o.f.charAt(0) === '1' ? 'Sim' : 'Não') +
      kv('Duração do contrato', o.du ? meses(o.du) : 'Não indicada') +
      kv('Pagamento', esc(lista(o.pg, ['débito direto', 'multibanco', 'outros meios']))) +
      kv('Fatura', esc(lista(o.ft, ['eletrónica', 'em papel'], ' ou '))) +
      (o.tfa ? kv('Faturação', esc(o.tfa)) : '') +
      kv('Contratação', esc(lista(o.ct, ['online', 'presencial', 'por telefone']))) +
      kv('Atendimento', esc(lista(o.at, ['por escrito', 'presencial', 'telefónico', 'online']))) +
      kv('Energia 100% renovável', o.f.charAt(1) === '1' ? 'Sim' : 'Não') +
      (o.m ? kv('Modalidade', esc(o.m)) : '') +
      (o.tel ? kv('Telefone comercial', esc(o.tel)) : '') +
      (o.src === 'site' ? kv('Preços lidos no site', esc(o.ini || '')) : (o.ini || o.fim ? kv('Validade dos preços', esc((o.ini ? 'de ' + o.ini + ' ' : '') + (o.fim ? 'até ' + o.fim : ''))) : ''));
    var docs = [a(o.fp, 'Ficha padronizada'), a(o.cg, 'Condições gerais'), a(o.ce, 'Contratar online')].filter(Boolean);
    if (docs.length) cond += kv('Documentos', docs.join(' · '));

    var notas = [];
    if (o.src === 'site') notas.push('<b>Fonte.</b> Esta oferta está em vigor mas ainda não aparece no ficheiro da ERSE. Os preços foram lidos no site do comercializador, que é a fonte oficial da oferta.');
    if (o.f.charAt(3) === '1') notas.push(notaIndexada(o, r));
    if (o.to) notas.push('<b>A oferta.</b> ' + esc(o.to));
    if (o.f.charAt(0) === '1' && o.tfi) notas.push('<b>Fidelização.</b> ' + esc(o.tfi));
    if (o.tr || o.dr) notas.push('<b>Restrições de adesão.</b> ' + esc([o.tr, o.dr].filter(Boolean).join(' ')));
    if (o.aj && o.aj.n) notas.push('<b>Corrigido face à ERSE.</b> ' + esc(o.aj.n.join(' ')));
    if (o.ts || o.tos) notas.push('<b>Serviços adicionais.</b> ' + esc([o.ts, o.tos].filter(Boolean).join(' ')));
    if (o.trb) notas.push('<b>Descontos e reembolsos.</b> ' + esc(o.trb));
    if (o.ob) notas.push('<b>Outros benefícios.</b> ' + esc(o.ob));
    if (o.tap) notas.push('<b>Atualização de preços.</b> ' + esc(o.tap));
    if (o.d && !S.novo) notas.push('Esta oferta tem um desconto para novos clientes que não está contado.');

    return '<div class="dp-c-detail"><div class="dp-detail-grid"><div><div class="dp-h">Como se chega a ' + eur(r.total) + ' por ano</div>' + linhas + tabOps +
      '</div><div><div class="dp-h">Condições</div>' + cond + '</div></div>' +
      (notas.length ? '<div class="dp-h el-h-notas">' + (o.src === 'site' ? 'O que o comercializador indica no site' : 'O que o comercializador comunicou à ERSE') + '</div><ul class="dp-notes el-notas"><li>' + notas.join('</li><li>') + '</li></ul>' : '') + '</div>';
  }

  var AR = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  function cabecalho() {
    var n = S.data ? S.data.ofertas.length : 0, c = S.data ? Object.keys(S.data.ofertas.reduce(function (m, o) { m[o.c] = 1; return m; }, {})).length : 0;
    return '<div class="max-width-37-5 dp-lead"><div class="text-color-secondary"><div class="text-size-large"><div class="text-align-center">' +
      'Indica o teu consumo e vê quanto pagas por mês em ' + (n ? n + ' ofertas de ' + c + ' comercializadores' : 'cada comercializador') + '. Preços comunicados à ERSE, o regulador da energia, ou lidos no site da empresa quando a ERSE ainda não tem a oferta. Atualizados todos os dias.' +
      '</div></div></div></div>' +
      '<div class="dp-meta"><div class="dp-authors">' +
      '<a class="dp-author" href="https://www.literaciafinanceira.pt/autores/franklin-silva"><img class="dp-author-img" src="https://cdn.prod.website-files.com/67922c46c9da6bf5d9bfdf20/683ee0ae5bc67fe0ef48466e_franklin-silva.avif" alt="Franklin C. da Silva"><span><span class="dp-author-l">Autor</span><span class="dp-author-n">Franklin C. da Silva</span></span></a>' +
      '<a class="dp-author" href="https://www.literaciafinanceira.pt/autores/pedro-braz"><img class="dp-author-img" src="https://cdn.prod.website-files.com/67922c46c9da6bf5d9bfdf20/683ee0f9b80a20ec1767fab5_Pedro-Braz.avif" alt="Pedro Braz"><span><span class="dp-author-l">Revisor</span><span class="dp-author-n">Pedro Braz</span></span></a>' +
      '<span class="dp-author dp-author-date"><span class="dp-author-ico">' + ico(IC.cal) + '</span><span><span class="dp-author-l">Preços atualizados</span><span class="dp-author-n">' + (S.data ? dataPT(S.data.atualizado) : '...') + '</span></span></span>' +
      '</div></div>';
  }

  /* Aviso quando a ERSE ainda nao publicou o ficheiro novo e os precos ja passaram da validade (tipico no inicio do ano ou do trimestre).
     So aparece se a tarifa regulada ou mais de 10% das ofertas estiverem fora de prazo. Desaparece sozinho com o ficheiro novo. */
  function avisoValidade() {
    var d = new Date(), hoje = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(), n = 0, ult = 0, reg = false;
    S.data.ofertas.forEach(function (o) {
      var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(o.fim || ''), f = m ? +(m[3] + m[2] + m[1]) : 0;
      if (!f || f >= hoje) return;
      n++; if (f > ult) ult = f; if (o.c === 'TUR') reg = true;
    });
    if (!reg && n <= S.data.ofertas.length * 0.1) return '';
    var ano = Math.floor(ult / 10000), mes = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][Math.floor(ult / 100) % 100 - 1];
    return '<p class="dp-form-note el-idx-nota is-on" role="status">A ERSE ainda está a atualizar as ofertas' + (d.getFullYear() > ano ? ' de ' + d.getFullYear() : '') + '. Alguns preços são de ' + mes + ' de ' + ano + (reg ? ', incluindo os da tarifa regulada' : '') + '.</p>';
  }

  function tarifaDisponivel(k) {
    if (k === 'auto') return true;
    return S.data.ofertas.some(function (o) { return o[k] && o[k][S.pot]; });
  }

  function render() {
    var root = document.getElementById('lf-dp');
    if (!root) return;
    if (S.erro) { root.innerHTML = cabecalho() + '<div class="dp-empty">Não foi possível carregar os preços. <button type="button" class="dp-btn is-secondary" data-recarregar>Tentar outra vez</button></div>'; return; }
    if (!S.data) { root.innerHTML = cabecalho() + '<div class="dp-empty">A carregar os preços...</div>'; return; }
    if (S.tarifa !== 'auto' && !tarifaDisponivel(S.tarifa)) S.tarifa = 'auto';
    if (F.tarifa !== 'auto' && !tarifaDisponivel(F.tarifa)) F.tarifa = 'auto';

    var res = resultados(), lst = res.lista, vis = lst.slice(0, S.visible);
    /* Para o alerta por email (alertas-lf.js): consumo simulado e melhor fatura mensal. So leitura. */
    window.LFEletricidade = { pot: S.pot, kwhAno: Math.round(S.kwhMes * 12), melhorMes: res.melhor ? res.melhor.r.total / 12 : null, nome: res.melhor ? nomeDe(res.melhor.o.c) : '' };
    var eurM = S.eurIn > 0 && S.eurTocado; /* o 45€ de exemplo nao serve de base */
    var base = eurM ? S.eurIn * 12 : (res.reg ? res.reg.total : null);
    var baseLabel = eurM ? 'Face à tua fatura' : 'Face ao regulado', baseTxt = eurM ? 'a tua fatura' : 'o mercado regulado';
    var meuF = null;
    if (F.meuId) {
      var moF = ofertaPorId(F.meuId);
      var mrF = moF ? calc(moF, F.pot, { kwh: F.kwhMes * 12, vz: F.vazio / 100, pt: F.ponta / 100, novo: F.novo, fam: F.fam, social: F.social, omie: S.omie, ciclo: F.ciclo }, F.tarifa) : null;
      if (mrF) meuF = { o: moF, r: mrF };
    }
    ANALISE = '';
    var meu = null, temp = !!(S.fat && S.fat.temp && S.fat.r);
    if (S.meuId) {
      var mo = ofertaPorId(S.meuId);
      var mr = mo ? calc(mo, S.pot, ctx(), S.tarifa) : null;
      if (mr) { meu = { o: mo, r: mr }; base = mr.total; baseLabel = temp ? 'Face ao teu tarifário sem o desconto' : 'Face ao teu tarifário'; baseTxt = temp ? 'o teu tarifário sem o desconto' : 'o teu tarifário atual'; }
    }
    ANALISE = analiseFatura(res, meu);
    var tri = F.tarifa === 't' || (F.tarifa === 'auto' && POTS[F.pot] > 20.7);

    var potOpts = POTS.map(function (p, i) { return '<option value="' + i + '"' + (F.pot === i ? ' selected' : '') + '>' + potTxt(p) + '</option>'; }).join('');
    var tarifas = [['auto', 'Mais barata'], ['s', 'Simples'], ['b', 'Bi-horária'], ['t', 'Tri-horária']].map(function (t) {
      var ok = tarifaDisponivel(t[0]);
      return '<button type="button" class="dp-tab' + (F.tarifa === t[0] ? ' is-active' : '') + (ok ? '' : ' el-off') + '" data-tarifa="' + t[0] + '"' + (ok ? '' : ' disabled') + '>' + t[1] + '</button>';
    }).join('');
    var op = function (v, sel, txt) { return '<option value="' + v + '"' + (sel === v ? ' selected' : '') + '>' + txt + '</option>'; };
    var comV = function (l, v) { return l.indexOf(v) >= 0 ? l : l.concat([v]).sort(function (a, b) { return a - b; }); };
    var vzOpts = comV([10, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80], F.vazio).map(function (v) { return op(v, F.vazio, v + '% em vazio'); }).join('');
    var ptOpts = comV([10, 15, 20, 25, 30, 35], F.ponta).map(function (v) { return op(v, F.ponta, v + '% em ponta'); }).join('');
    var txtNum = function (v) { return v > 0 ? milhar(String(v).replace('.', ',')) : ''; };
    var pfSel = PERFIS.filter(function (p) { return p.k === F.perfil; })[0] || null;
    var perfis = PERFIS.map(function (p) {
      return '<button type="button" class="dp-irs-b' + (F.perfil === p.k ? ' is-on' : '') + '" data-perfil="' + p.k + '">' + p.l + '<small>' + milhar(String(Math.round(p.kwh / 12))) + ' kWh · ' + potTxt(POTS[p.pot]) + '</small></button>';
    }).join('');
    var chips = '<button type="button" class="dp-chip' + (S.idx ? '' : ' is-on') + '" data-idx>' + ico(IC.wave) + 'Só preço fixo' + (S.idx ? '' : ' (' + res.nIdx + ' indexadas de fora)') + '</button>' + FILTROS.map(function (f) {
      return '<button type="button" class="dp-chip' + (S.on[f.k] ? ' is-on' : '') + '" data-f="' + f.k + '">' + ico(IC[f.i]) + esc(f.l) + '</button>';
    }).join('');
    var caso = '<button type="button" class="dp-chip' + (F.novo ? ' is-on' : '') + '" data-novo>' + ico(IC.gift) + 'Contar descontos de novo cliente</button>' +
      '<button type="button" class="dp-chip' + (F.fam ? ' is-on' : '') + '" data-fam>' + ico(IC.fam) + 'Família numerosa</button>' +
      '<button type="button" class="dp-chip' + (F.social ? ' is-on' : '') + '" data-social>' + ico(IC.heart) + 'Tenho tarifa social</button>';

    var AD = '<div class="table-results_wrapper is-pub dp-ad-card"><a class="button-arrow is-trigger w-inline-block" href="https://www.literaciafinanceira.pt/visita/trade-republic" target="_blank" rel="nofollow sponsored" data-stop><div class="calc-banner_wrapper"><div class="pub_wrapper"><div class="pub-left_wrapper"><div class="pub-logo-text_wrapper"><div class="pub-logo_wrapper is-big"><div class="pub-text-logo_wrapper"><div class="text-size-caps"><div class="text-color-quarterary"><div class="text-weight-medium">Anúncio</div></div></div><img class="image-102" src="https://cdn.prod.website-files.com/67922c46c9da6bf5d9bfdf09/681e26cb7eaca82c7095d5c7_Trade_Republic_logo_2021.svg.avif" alt="logo Trade Republic" loading="lazy"></div><div class="pub-line-divider is-full-height"></div><div class="pub-title_wrapper"><div class="text-color-primary"><div class="text-size-large"><div class="text-weight-semibold">Ganha 4% em juros, até 20.000€ (novos clientes)</div></div></div><div class="max-width-31"><div class="text-color-tertiary"><div class="text-size-extra-extra-small is-0-75-mobile">Até 01/03/2027. Pagamentos mensais na tua conta. Flexibilidade total. Investir envolve risco. Este conteúdo é uma comunicação comercial da Trade Republic Bank GmbH.</div></div></div></div></div></div></div><div class="pub-right_wrapper"><div class="hide-mobile-landscape"><div class="button-arrow"><div class="text-weight-medium"><div class="text-size-small"><div class="text-weight-medium"><div>Sabe mais</div></div></div></div><div class="button-arrow_wrapper"><div class="button-arrow-icon w-embed">' + AR + '</div></div></div></div><div class="visible-mobile-landscape"><div class="banner-button-position"><div class="rotate-45"><div class="button-arrow_wrapper"><div class="button-arrow-icon w-embed">' + AR + '</div></div></div></div></div></div></div></div></a></div>';

    var cards = '';
    vis.forEach(function (it, i) { cards += cartao(it, i, base, baseLabel); if (i === 2) cards += AD; });
    if (vis.length && vis.length < 3) cards += AD;

    var tarTxt = S.tarifa === 'auto' ? 'Tarifa mais barata' : TARIFAS[S.tarifa];
    var resumo = temConsumo(S) ? (S.kwhIn > 0 ? milhar(String(Math.round(S.kwhMes))) + ' kWh' : eurInt(S.eurIn)) + ' por mês · ' + potTxt(POTS[S.pot]) + ' · ' + tarTxt : 'Indica o consumo ou carrega a fatura';

    /* Resumo: a oferta mais barata face a referencia */
    var mk = '';
    if (res.melhor) {
      var m = res.melhor, dm = base != null ? base - m.r.total : 0;
      mk = '<div class="dp-mk"><b>' + res.nOfertas + '</b> ofertas de <b>' + res.coms.length + '</b> comercializadores' + (S.idx ? '' : ', só de preço fixo') + '<span class="dp-mk-sep">·</span>A mais barata: <b>' + esc(nomeDe(m.o.c)) + '</b>, ' + eur(m.r.mes) + ' por mês' +
        (dm >= 0.5 ? '<span class="dp-mk-sep">·</span><b>' + eur(dm / 12) + '</b> a menos por mês do que ' + baseTxt + ' (' + eurInt(dm) + ' por ano)' : '') + (meu ? '<span class="dp-mk-sep">·</span>O teu tarifário: ' + eur(meu.r.mes) + ' por mês' : '') + (S.social ? '<span class="dp-mk-sep">·</span>Com tarifa social' : '') + '</div>';
    }

    var todosComs = Object.keys(S.data.ofertas.reduce(function (m, o) { m[o.c] = 1; return m; }, {})).sort(function (a, b) { return nomeDe(a).localeCompare(nomeDe(b), 'pt'); });
    var meuComOpts = op('', F.meuCom, 'Não comparar com o meu tarifário') + todosComs.map(function (k) { return op(k, F.meuCom, esc(nomeDe(k))); }).join('');
    var meuOfOpts = op('', F.meuId, F.meuCom ? 'Escolhe o tarifário' : 'Primeiro o comercializador') + (S.meuFat && (!F.meuCom || F.meuCom === S.meuFat.c) ? op('FATURA', F.meuId, 'Preços da minha fatura') : '') + (F.meuCom ? S.data.ofertas.filter(function (o) { return o.c === F.meuCom && (o.s && o.s[F.pot] || o.b && o.b[F.pot] || o.t && o.t[F.pot]); })
      .map(function (o) { return op(o.id, F.meuId, esc(o.n) + (o.f.charAt(3) === '1' ? ' (indexada)' : '')); }).join('') : '');
    var comOpts = op('', S.com, 'Todos os comercializadores') + res.coms.slice().sort(function (a, b) { return nomeDe(a).localeCompare(nomeDe(b), 'pt'); })
      .map(function (k) { return op(k, S.com, esc(nomeDe(k))); }).join('');
    if (S.com && res.coms.indexOf(S.com) < 0) comOpts += op(S.com, S.com, esc(nomeDe(S.com)));
    var ctl = '<div class="el-ctl"><span class="dp-count">' + lst.length + (lst.length === 1 ? ' resultado' : ' resultados') + '<button type="button" class="dp-chip el-share' + (S.copiado ? ' is-on' : '') + '" data-share title="Copiar o link desta simulação">' + ico(IC.link) + (S.copiado ? 'Link copiado' : 'Partilhar') + '</button></span><div class="el-ctl-r">' +
      '<select class="dp-select" id="elVer" aria-label="O que mostrar"' + (S.com ? ' disabled' : '') + '>' + op('melhor', S.com ? 'todas' : S.ver, 'A melhor oferta de cada empresa') + op('todas', S.com ? 'todas' : S.ver, 'Todas as ofertas') + '</select>' +
      '<select class="dp-select" id="elCom" aria-label="Comercializador">' + comOpts + '</select>' +
      '<select class="dp-select" id="elSort" aria-label="Ordenar por">' + op('total', S.sort, 'Fatura mais baixa') + op('energia', S.sort, 'Energia mais barata') + op('potencia', S.sort, 'Potência mais barata') + op('nome', S.sort, 'Nome do comercializador') + '</select>' +
      '</div></div>';

    var cicloSel = '<div' + (F.tarifa === 's' ? ' class="el-off"' : '') + '><label class="dp-label" for="elCiclo">Ciclo horário</label><select class="dp-input dp-input-select" id="elCiclo"' + (F.tarifa === 's' ? ' disabled' : '') + '>' + op('d', F.ciclo, 'Ciclo diário') + op('s', F.ciclo, 'Ciclo semanal') + '</select></div>';
    var horas = tri
      ? '<div class="el-duo"><div><label class="dp-label" for="elVazio">Consumo em vazio</label><select class="dp-input dp-input-select" id="elVazio">' + vzOpts + '</select></div><div><label class="dp-label" for="elPonta">Em ponta</label><select class="dp-input dp-input-select" id="elPonta">' + ptOpts + '</select></div></div>' + cicloSel
      : '<div' + (F.tarifa === 's' ? ' class="el-off"' : '') + '><label class="dp-label" for="elVazio">Consumo em vazio</label><select class="dp-input dp-input-select" id="elVazio"' + (F.tarifa === 's' ? ' disabled' : '') + '>' + vzOpts + '</select></div>' + cicloSel;

    /* Depois de comparar, o formulario fecha-se numa faixa com o essencial; "Afinar a simulação" volta a abri-lo */
    var faixa = '';
    if (S.calculado && !S.formOpen) {
      var fr0 = S.fat && S.fat.r ? S.fat.r : null, itensF = [];
      if (fr0) {
        var comF = fr0.com ? nomeDe(fr0.com) : (fr0.comNome || null);
        itensF.push((fr0.com ? logo(fr0.com, comF) : '') + '<span>' + (fr0.eredes ? 'Consumos E-REDES' : comF ? esc(comF) : 'Fatura') + (fr0.de && fr0.ate ? ' <span class="el-strip-s">· ' + dataSemAno(fr0.de) + ' a ' + dataSemAno(fr0.ate) + '</span>' : '') + '</span>');
        /* o total e os dias da fatura, para quem tem faturas de dois meses perceber logo a conversao para "por mês" */
        if (!fr0.eredes && fr0.total && fr0.dias) itensF.push('<b>' + eur(fr0.total) + '</b> <span class="el-strip-s">em ' + fr0.dias + ' dias</span>');
      }
      itensF.push('<b>' + (S.kwhIn > 0 ? milhar(String(Math.round(S.kwhMes))) + ' kWh' : eurInt(S.eurIn)) + '</b> <span class="el-strip-s">por mês</span>');
      itensF.push('<b>' + potTxt(POTS[S.pot]) + '</b>');
      itensF.push(S.tarifa === 'auto' ? 'Tarifa mais barata' : TARIFAS[S.tarifa]);
      if (fr0 && fr0.eredes) itensF.push('<b>' + S.vazio + '%</b> <span class="el-strip-s">em vazio</span>');
      if (meu && meu.o.id === 'FATURA' && meu.r.p) itensF.push('<b>' + num(meu.r.p[1], 4) + '€</b> <span class="el-strip-s">por kWh</span>', '<b>' + num(meu.r.p[0], 4) + '€</b> <span class="el-strip-s">por dia</span>');
      else if (meu) itensF.push('<span class="el-strip-s">O teu tarifário:</span> ' + esc(meu.o.n), '<b>' + num(meu.r.p[1], 4) + '€</b> <span class="el-strip-s">por kWh</span>', '<b>' + num(meu.r.p[0], 4) + '€</b> <span class="el-strip-s">por dia</span>');
      else if (S.eurIn > 0 && S.eurTocado && S.kwhIn > 0) itensF.push('<b>' + eurInt(S.eurIn) + '</b> <span class="el-strip-s">pagos por mês</span>');
      /* desconto de campanha com prazo: os precos acima sao os de tabela, sem o desconto */
      if (meu && temp && fr0.campanha) itensF.push('<b>' + pctTxt(fr0.campanha.pct) + ' de desconto</b> <span class="el-strip-s">' + (fr0.campanha.ate ? 'até ' + dataCurta(fr0.campanha.ate) : fr0.campanha.meses ? 'durante ' + meses(fr0.campanha.meses) : 'temporário') + '</span>');
      faixa = '<div class="el-strip"><span class="el-strip-t">' + (fr0 && fr0.eredes ? 'O teu consumo' : fr0 ? 'A tua fatura' : 'A tua simulação') + '</span>' + itensF.map(function (x) { return '<span class="el-strip-i">' + x + '</span>'; }).join('') +
        '<span class="el-strip-acts"><button type="button" class="el-strip-b" data-cardtoggle>' + (fr0 ? 'Afinar a simulação' : 'Alterar os dados') + '</button>' + (fr0 ? '<button type="button" class="el-strip-b" data-fatura>' + (fr0.eredes ? 'Carregar outro ficheiro' : 'Carregar outra fatura') + '</button>' : '') + '</span></div>';
    }
    var banner = '';
    if (S.calculado && res.melhor) {
      var refTot = meu ? meu.r.total : (eurM ? S.eurIn * 12 : null);
      var nMais = refTot ? res.todos.filter(function (it) { return it.r.total < refTot - 0.5; }).length : 0;
      var soMelhor = S.ver !== 'todas' && !S.com;
      banner = '<p class="el-banner">' + (refTot && nMais ? '🎉 Há <b>' + nMais + '</b> ' + (nMais === 1 ? 'oferta mais barata' : 'ofertas mais baratas') + ' do que ' + (meu && temp ? 'o teu tarifário sem o desconto' : 'a tua') : 'Há <b>' + res.nOfertas + '</b> ofertas para o teu consumo') + (soMelhor ? '. Mostramos a melhor de cada comercializador ↓' : ' ↓') + '</p>';
    }
    root.innerHTML = cabecalho() + avisoValidade() + (faixa ? faixa + ANALISE : '') +
      (faixa ? '' : '<div class="dp-card is-open"><button type="button" class="dp-card-toggle" data-cardtoggle aria-expanded="true"' + (S.calculado ? '' : ' disabled') + '><span><span class="dp-card-toggle-t">Consumo, potência e tarifa</span><span class="dp-card-toggle-s">' + resumo + '</span></span>' + (S.calculado ? CARET : '') + '</button>' +
      '<div class="dp-card-body"><div class="el-vias">' +
      '<section class="el-via el-via-pdf"><div class="el-via-h"><span class="el-via-t">Carregar a fatura em PDF</span><span class="el-via-s">Lemos o consumo, a potência, a tarifa e o que pagas hoje.</span></div>' +
      zonaFatura() +
      '<input type="file" id="elFatura" accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,.xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" class="el-fat-in" tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none">' +
      '</section>' +
      '<div class="el-ou" aria-hidden="true"><span>ou</span></div>' +
      '<section class="el-via el-via-mao"><div class="el-via-h"><span class="el-via-t">Preencher à mão</span></div>' +
      '<div class="el-duo">' +
      '<div><label class="dp-label" for="elKwh">Consumo por mês</label><div class="dp-input-wrap el-val"><input id="elKwh" class="dp-input" type="text" inputmode="decimal" autocomplete="off" placeholder="ex.: 150" value="' + txtNum(F.kwhIn) + '"><span class="el-suf">kWh</span></div></div>' +
      '<div><label class="dp-label" for="elEur">Quanto pagas por mês</label><div class="dp-input-wrap el-val"><input id="elEur" class="dp-input" type="text" inputmode="decimal" autocomplete="off" placeholder="ex.: 45" value="' + txtNum(F.eurIn) + '"><span class="el-suf">€</span></div></div>' +
      '</div>' +
      '<p class="el-ajuda">' + (F.meuId && F.kwhIn > 0 ? 'A poupança é calculada face ao teu tarifário atual' + (temp && F.meuId === S.meuId ? ', sem o desconto da fatura' : '') + '.' : F.kwhIn > 0 && F.eurIn > 0 && F.eurTocado ? 'A poupança é calculada face aos <b>' + eurInt(F.eurIn) + '</b> que pagas hoje.' : F.kwhIn > 0 && F.eurIn > 0 ? 'Os ' + eurInt(F.eurIn) + ' são um exemplo: põe o que pagas para veres a poupança face à tua fatura.' : F.eurIn > 0 ? (F.eurTocado ? 'Com ' + eurInt(F.eurIn) + ' estimamos cerca de <b>' + milhar(String(Math.round(F.kwhMes))) + ' kWh</b> por mês aos preços do regulado. Se souberes o consumo em kWh, põe-no ao lado.' : 'Valor de exemplo (cerca de <b>' + milhar(String(Math.round(F.kwhMes))) + ' kWh</b> por mês). Põe o que pagas, ou o consumo em kWh se o souberes.') : F.kwhIn > 0 ? 'Põe também quanto pagas para veres a poupança face à tua fatura.' : 'Basta um dos dois. Os dois estão na fatura.') + '</p>' +
      '<div class="el-via-g"><label class="dp-label" for="elPot">Potência contratada</label><select class="dp-input dp-input-select" id="elPot">' + potOpts + '</select></div>' +
      '<div class="el-via-g"><span class="dp-label">Não sabes quanto gastas? Escolhe uma casa parecida com a tua e preenchemos o consumo e a potência</span><div class="el-perfis">' + perfis + '</div>' +
      '</div>' +
      '<button type="button" class="el-mais' + (S.mais ? ' is-open' : '') + '" data-mais aria-expanded="' + (S.mais ? 'true' : 'false') + '">Mais opções: o teu tarifário atual, tarifa, consumo em vazio, tarifa social' + CARET + '</button>' +
      (S.mais ? '<div class="el-avancado">' +
      '<div class="el-meu"><label class="dp-label" for="elMeuCom">Já tens contrato? Compara com o teu tarifário atual</label><div class="el-duo">' +
      '<select class="dp-input dp-input-select" id="elMeuCom" aria-label="O teu comercializador">' + meuComOpts + '</select>' +
      '<select class="dp-input dp-input-select" id="elMeuOf" aria-label="O teu tarifário"' + (F.meuCom || S.meuFat ? '' : ' disabled') + '>' + meuOfOpts + '</select></div>' +
      (meuF ? '<p class="el-ajuda">Com o teu consumo, o <b>' + esc(nomeDe(meuF.o.c)) + ' · ' + esc(meuF.o.n) + '</b> custa <b>' + eur(meuF.r.mes) + ' por mês</b>. As poupanças são face a este valor.</p>' : '') + '</div>' +
        '<div class="el-av-g">' +
        '<div><span class="dp-label">Tarifa</span><div class="dp-toggle el-toggle4">' + tarifas + '</div></div>' + horas + '</div>' +
        '<div class="el-caso"><span class="dp-label">O teu caso</span><div class="el-caso-c">' + caso + '</div></div>' +
        '<p class="dp-form-note">' + (F.ciclo === 's' ? 'No ciclo semanal, o vazio é das 0h às 7h nos dias úteis, grande parte do sábado e todo o domingo. Em casas com consumo ao fim de semana costuma ficar entre 50% e 60%. ' : 'No ciclo diário, o vazio é das 22h às 8h, todos os dias. Numa casa típica fica entre 35% e 45% do consumo. ') + 'O ciclo está na fatura e podes pedir ao comercializador para o mudar sem custos. ' + (F.tarifa === 'auto' ? 'Em "Mais barata" comparamos a tarifa simples com a bi-horária. ' : '') +
        'As famílias numerosas (cinco ou mais pessoas) têm IVA a 6% nos primeiros ' + KWH_IVA6_FAM + ' kWh por mês, em vez de ' + KWH_IVA6 + ' kWh. A tarifa social é um desconto para famílias com rendimentos baixos, atribuído de forma automática, e aplica-se em qualquer comercializador.</p></div>' : '') +
      '</section></div>' +
      '<div class="el-go"><button type="button" class="dp-btn el-go-b" data-comparar>' + (S.calculado ? (alterado() ? 'Atualizar a comparação' : 'Comparar outra vez') : 'Comparar ofertas') + ico(IC.down) + '</button>' +
      (S.erroForm ? '<span class="el-go-n is-erro">' + esc(S.erroForm) + '</span>' : alterado() ? '<span class="el-go-n">Alteraste os dados. Os resultados em baixo ainda são da comparação anterior.</span>' : '') + '</div>' +
      '</div></div>' + ANALISE) +
      (S.calculado ? banner + '<div class="dp-bar"><div class="dp-chips">' + chips + '</div></div>' + notaIdx(res.nIdx) +
      ctl +
      (lst.length ? '<div class="dp-cards">' + cards + '</div>' : '<div class="dp-empty">' + (S.social && S.pot >= TS_POT.length ? 'A tarifa social só existe para potências contratadas até 6,9 kVA.' : 'Nenhuma oferta cumpre estes filtros para ' + potTxt(POTS[S.pot]) + '. Tira um filtro ou muda a tarifa.') + '</div>') +
      (lst.length > vis.length ? '<div class="dp-more"><button type="button" class="dp-btn is-secondary" id="elMore">Mostrar mais ' + Math.min(10, lst.length - vis.length) + ' de ' + (lst.length - vis.length) + '</button></div>' : '')
      : '<div class="dp-empty el-vazio">' + ico(IC.wave) + '<b>' + S.data.ofertas.length + ' ofertas de ' + Object.keys(S.data.ofertas.reduce(function (m, o) { m[o.c] = 1; return m; }, {})).length + ' comercializadores</b> à espera do teu consumo. Preenche os dados e carrega em "Comparar ofertas". Se carregares a fatura, comparamos logo.</div>') +
      '<p class="dp-foot">Preços de todas as ofertas de eletricidade para clientes domésticos comunicadas pelos comercializadores à <a href="https://simuladorprecos.erse.pt/" target="_blank" rel="noopener">ERSE</a>, atualizados a ' + dataPT(S.data.atualizado) + ', para Portugal continental. Ficam de fora os pacotes de eletricidade com gás. ' +
      'A fatura inclui energia, potência, IVA, imposto especial de consumo, contribuição audiovisual e taxa de exploração da DGEG (0,07€ por mês mais IVA). Segue a metodologia do simulador de preços da ERSE, que não conta esta taxa. Quando uma oferta em vigor ainda não está no ficheiro da ERSE, os preços são lidos todos os dias no site do comercializador e a oferta mostra essa fonte. A fatura por mês é a média do ano (o total anual a dividir por 12), por isso uma fatura real de 30 ou 31 dias pode diferir alguns cêntimos. Quando o consumo vem de uma única fatura, lembra-te de que um mês de inverno ou de verão pode estar longe da média do ano. ' +
      'Nas tarifas indexadas, a fatura é uma estimativa: os preços comunicados à ERSE são ajustados ao preço médio do mercado grossista (<a href="https://www.omie.es/pt/market-results/daily/daily-market/day-ahead-price" target="_blank" rel="noopener">OMIE</a>) dos últimos 30 dias, por período horário. A fatura real sobe e desce com o mercado todos os meses. Por defeito ficam de fora; o botão "Só preço fixo" mostra-as. ' +
      'Com a opção "Tenho tarifa social", os preços levam o <a href="https://www.erse.pt/media/02gh5y04/tarifa-social-eletricidade-jan2026.pdf" target="_blank" rel="noopener">desconto fixado pela ERSE para 2026</a> (33,8% sobre a tarifa regulada), a isenção do imposto especial de consumo e a contribuição audiovisual reduzida. Os descontos de novo cliente valem só no primeiro ano. Confirma sempre as condições no site do comercializador antes de mudares.</p>';
  }

  /* ---------- Eventos ---------- */
  function refocus(id) {
    var el = document.getElementById(id);
    if (el) { el.focus(); if (el.setSelectionRange && el.value) el.setSelectionRange(el.value.length, el.value.length); }
  }
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t.closest || !t.closest('#lf-dp') || t.closest('[data-stop]')) return;
    if (t.closest('[data-cardtoggle]')) { if (!S.calculado) return; S.formOpen = !S.formOpen; render(); var c0 = document.querySelector('#lf-dp .dp-card, #lf-dp .el-strip'); if (c0) rolar(c0.getBoundingClientRect().top + window.pageYOffset - MARGEM_TOPO, true); return; }
    if (t.closest('[data-mais]')) { S.mais = !S.mais; render(); return; }
    if (t.closest('[data-recarregar]')) { S.erro = false; render(); carregarOfertas(0); return; }
    if (t.closest('[data-idx]')) { S.idx = !S.idx; S.visible = 10; render(); return; }
    if (t.closest('[data-share]')) { partilhar(); return; }
    if (t.closest('[data-comparar]')) { comparar(); return; }
    if (t.closest('[data-fatura]')) { var fi = document.getElementById('elFatura'); if (!fi) { S.formOpen = true; render(); fi = document.getElementById('elFatura'); } if (fi) fi.click(); return; }
    if (t.closest('[data-fat-fechar]')) { S.fat = null; limparPerfil(); render(); return; }
    if (t.closest('[data-ai]')) { lerComAI(); return; }
    var a = t.closest('[data-tarifa]');
    if (a) { if (a.disabled) return; F.tarifa = a.getAttribute('data-tarifa'); S.visible = 10; render(); return; }
    var p = t.closest('[data-perfil]');
    if (p) {
      var pf = PERFIS.filter(function (x) { return x.k === p.getAttribute('data-perfil'); })[0];
      if (pf) {
        F.perfil = pf.k; F.pot = pf.pot; F.kwhIn = Math.round(pf.kwh / 12); F.eurIn = null;
        atualizarConsumo(); S.visible = 10; render();
      }
      return;
    }
    if (t.closest('[data-novo]')) { F.novo = !F.novo; render(); return; }
    if (t.closest('[data-fam]')) { F.fam = !F.fam; atualizarConsumo(); render(); return; }
    if (t.closest('[data-social]')) { F.social = !F.social; atualizarConsumo(); S.visible = 10; render(); return; }
    var c = t.closest('.dp-chip');
    if (c) { var k = c.getAttribute('data-f'); if (S.on[k]) delete S.on[k]; else S.on[k] = true; S.visible = 10; render(); return; }
    if (t.closest('#elMore')) { S.visible += 10; render(); return; }
    var g = t.closest('[data-toggle]');
    if (g) { var id = g.closest('.dp-c').getAttribute('data-id'); S.open = S.open === id ? null : id; render(); }
  });
  /* Arrastar e largar a fatura na zona do PDF */
  function zona(e) { var t = e.target; return t && t.closest ? t.closest('#lf-dp .el-via-pdf') : null; }
  document.addEventListener('dragover', function (e) { var z = zona(e); if (!z) return; e.preventDefault(); z.classList.add('is-drag'); });
  document.addEventListener('dragleave', function (e) { var z = zona(e); if (z && !z.contains(e.relatedTarget)) z.classList.remove('is-drag'); });
  document.addEventListener('drop', function (e) {
    var z = zona(e); if (!z) return;
    e.preventDefault(); z.classList.remove('is-drag');
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) lerFatura(f);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target && (e.target.id === 'elKwh' || e.target.id === 'elEur')) { e.preventDefault(); clearTimeout(window.__elT); lerNumero(e.target); atualizarConsumo(); comparar(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.classList && e.target.classList.contains('el-drop')) { e.preventDefault(); var fi = document.getElementById('elFatura'); if (fi) fi.click(); }
  });
  function lerNumero(el) {
    var n = parseFloat(String(el.value).replace(/\./g, '').replace(',', '.'));
    var v = isNaN(n) || n <= 0 ? null : Math.min(n, 20000);
    if (el.id === 'elKwh') F.kwhIn = v; else { F.eurIn = v; F.eurTocado = true; }
    F.perfil = null;
  }
  document.addEventListener('input', function (e) {
    var id = e.target && e.target.id;
    if (id === 'elKwh' || id === 'elEur') {
      var el = e.target, raw = String(el.value).replace(/[^\d,]/g, '');
      if (el.value !== raw) el.value = raw;
      clearTimeout(window.__elT);
      window.__elT = setTimeout(function () {
        lerNumero(el); atualizarConsumo(); S.visible = 10; S.erroForm = '';
        var foco = document.activeElement && document.activeElement.id === id;
        render(); if (foco) refocus(id);
      }, 450);
    }
  });
  document.addEventListener('change', function (e) {
    var id = e.target && e.target.id, v = e.target && e.target.value;
    if (id === 'elPot') { F.pot = parseInt(v, 10) || 0; F.perfil = null; atualizarConsumo(); S.visible = 10; render(); }
    if (id === 'elVazio') { F.vazio = parseInt(v, 10) || 40; render(); }
    if (id === 'elPonta') { F.ponta = parseInt(v, 10) || 20; render(); }
    if (id === 'elCiclo') { F.ciclo = v === 's' ? 's' : 'd'; repartirEredes(); render(); }
    if (id === 'elVer') { S.ver = v; S.visible = 10; render(); }
    if (id === 'elCom') { S.com = v; S.visible = 10; render(); }
    if (id === 'elMeuCom') { F.meuCom = v; F.meuId = ''; render(); }
    if (id === 'elMeuOf') { F.meuId = v; render(); }
    if (id === 'elSort') { S.sort = v; S.visible = 10; render(); }
    if (id === 'elFatura' && e.target.files && e.target.files[0]) { var ff = e.target.files[0]; e.target.value = ''; lerFatura(ff); }
  });

  /* Formato compacto do JSON (v3): s = [termosFixos, kWh], b = [termosFixos, foraVazio, vazio], t = [termosFixos, ponta, cheias, vazio].
     termosFixos e uma lista por potencia; cada preco de energia e um numero (igual em todas as potencias) ou uma lista por potencia.
     Expande para uma lista por potencia de [termoFixo, precos...] ou 0 quando a oferta nao existe nessa potencia. */
  function expandir(o) {
    function v(x, i) { return typeof x === 'number' ? x : x[i]; }
    var tfS = o.s && Array.isArray(o.s[0]) ? o.s[0].slice() : null;
    ['s', 'b', 't'].forEach(function (k) {
      var a = o[k];
      if (!a) return;
      var tfs = a[0] === 1 ? tfS : a[0];
      if (!Array.isArray(tfs) || Array.isArray(tfs[0])) return; /* ja expandido */
      o[k] = tfs.map(function (tf, i) {
        if (!tf) return 0;
        var row = [tf];
        for (var j = 1; j < a.length; j++) { var x = v(a[j], i); if (!x) return 0; row.push(x); }
        return row;
      });
    });
  }

  /* ---------- Arranque ---------- */
  /* ---------- Estado no URL (link partilhavel) ---------- */
  var URL_KEYS = { val: 'valor', un: 'unid', pot: 'pot', tar: 'tarifa', vz: 'vazio', pt: 'ponta', ci: 'ciclo', meu: 'meuId', com: 'com', ver: 'ver', ord: 'sort' };
  var URL_BOOL = { fam: 'fam', soc: 'social', novo: 'novo', idx: 'idx' };
  /* ---------- Fatura em PDF ---------- */
  var fatLib = null;
  function carregarFatura() {
    if (window.LF_FATURA) return Promise.resolve(window.LF_FATURA);
    if (fatLib) return fatLib;
    fatLib = new Promise(function (ok, ko) {
      var sc = document.createElement('script'); sc.src = FATURA_URL + '?v=' + VERSAO; sc.async = true;
      sc.onload = function () { ok(window.LF_FATURA); }; sc.onerror = function () { fatLib = null; ko(new Error('Não foi possível carregar o leitor de faturas.')); };
      document.head.appendChild(sc);
    });
    return fatLib;
  }
  var ficheiroFatura = null; /* ultimo ficheiro escolhido, para a leitura por AI se a pessoa aceitar */
  function ehImagem(file) { return /^image\/(jpeg|png|webp)$/.test(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name); }
  function ehEredes(file) { return /\.(xlsx|xls|csv)$/i.test(file.name) || /spreadsheet|ms-excel|text\/csv/.test(file.type); }
  function carregarEredes() {
    if (window.LF_EREDES) return Promise.resolve(window.LF_EREDES);
    return new Promise(function (ok, ko) {
      var sc = document.createElement('script'); sc.src = EREDES_URL + '?v=' + VERSAO; sc.async = true;
      sc.onload = function () { ok(window.LF_EREDES); }; sc.onerror = function () { ko(new Error('Não foi possível carregar o leitor do ficheiro da E-REDES.')); };
      document.head.appendChild(sc);
    });
  }
  function omieQh() {
    return fetch(OMIE_QH_URL + '?d=' + new Date().toISOString().slice(0, 10)).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  /* Ficheiro de consumos da E-REDES (15 em 15 minutos): consumo anual, reparticao por periodo horario e OMIE pesado pelo perfil */
  function lerEredes(file) {
    if (file.size > 20 * 1024 * 1024) { S.fat = { erro: 'O ficheiro é demasiado grande (máximo 20 MB).' }; render(); return; }
    S.fat = { aLer: true, eredes: true }; render();
    carregarEredes().then(function (L) {
      return Promise.all([L.ler(file), omieQh()]).then(function (a) { var r = a[0]; r.omie = L.omiePerfil(r, a[1]); return r; });
    }).then(aplicarEredes).catch(function (e) { S.fat = { erro: (e && e.message) || 'Não conseguimos ler o ficheiro da E-REDES.' }; render(); });
  }
  function repartirEredes() {
    var r = S.fat && S.fat.r; if (!r || !r.eredes) return;
    var c = F.ciclo || 'd';
    if (r.vz[c] != null) F.vazio = Math.max(5, Math.min(90, r.vz[c]));
    if (r.pt[c] != null) F.ponta = Math.max(5, Math.min(60, r.pt[c]));
  }
  function aplicarEredes(r) {
    F.kwhIn = r.kwhMes; F.eurIn = null; F.eurTocado = false; F.perfil = null;
    atualizarConsumo();
    F.tarifa = 'auto';
    S.fat = { r: r, eredes: true, lidos: [], faltas: [], meu: null };
    repartirEredes();
    if (r.omie) { S.omiePerfil = r.omie; if (S.omie && !S.omie.perfil) S.omieBase = S.omie; S.omie = r.omie; }
    S.mais = true;
    comparar(true);
  }
  function limparPerfil() { if (S.omiePerfil) { S.omiePerfil = null; S.omie = S.omieBase || null; } }
  function lerFatura(file) {
    if (ehEredes(file)) { lerEredes(file); return; }
    limparPerfil();
    var pdf = /pdf$/i.test(file.name) || file.type === 'application/pdf';
    if (!pdf && !ehImagem(file)) { S.fat = { erro: 'Só conseguimos ler faturas em PDF ou fotografias (JPG, PNG). Descarrega a fatura eletrónica na área de cliente do teu comercializador.' }; render(); return; }
    if (file.size > 15 * 1024 * 1024) { S.fat = { erro: 'O ficheiro é demasiado grande (máximo 15 MB).' }; render(); return; }
    ficheiroFatura = file;
    if (!pdf) { S.fat = { erro: 'Uma fotografia só se lê com AI.', podeAI: true, motivoAI: 'foto' }; render(); return; }
    S.fat = { aLer: true }; render();
    carregarFatura().then(function (L) { return L.ler(file); }).then(aplicarFatura).catch(function (e) {
      S.fat = { erro: (e && e.message) || 'Não conseguimos ler esta fatura.', podeAI: true }; render();
    });
  }
  /* Fotografias: reduz para 1600 px e JPEG, para caber nos 3 MB do servico */
  function paraBase64(file) {
    return new Promise(function (ok, ko) {
      if (!ehImagem(file)) {
        var fr = new FileReader(); fr.onload = function () { ok({ mime: 'application/pdf', dados: String(fr.result).split(',')[1] }); }; fr.onerror = function () { ko(new Error('Não foi possível ler o ficheiro.')); }; fr.readAsDataURL(file); return;
      }
      var img = new Image(), urlObj = URL.createObjectURL(file);
      img.onload = function () {
        var esc0 = Math.min(1, 1600 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
        cv.width = Math.round(img.width * esc0); cv.height = Math.round(img.height * esc0);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(urlObj);
        ok({ mime: 'image/jpeg', dados: cv.toDataURL('image/jpeg', 0.85).split(',')[1] });
      };
      img.onerror = function () { URL.revokeObjectURL(urlObj); ko(new Error('Não foi possível abrir a imagem.')); };
      img.src = urlObj;
    });
  }
  var ERROS_AI = { tipo: 'Este tipo de ficheiro não é aceite. Usa PDF, JPG ou PNG.', grande: 'O ficheiro é demasiado grande para a leitura por AI (máximo cerca de 3 MB). Tenta uma fotografia mais pequena ou o PDF da área de cliente.', limite: 'Muitos pedidos seguidos. Espera um minuto e tenta outra vez.', servico: 'A leitura por AI não está disponível neste momento. Preenche os dados à mão.', pedido: 'Não foi possível enviar a fatura. Tenta outra vez.' };
  function lerComAI() {
    var file = ficheiroFatura; if (!file) return;
    S.fat = { aLer: true, ai: true }; render();
    paraBase64(file).then(function (b) {
      if (b.dados.length > 4.2 * 1024 * 1024) throw new Error(ERROS_AI.grande);
      return fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(function (resp) {
        return resp.json().catch(function () { return { erro: 'servico' }; }).then(function (j) { if (!resp.ok || j.erro) throw new Error(ERROS_AI[j.erro] || ERROS_AI.servico); return j; });
      });
    }).then(function (j) {
      if (j.e_fatura_eletricidade === false) throw new Error('Este documento não parece uma fatura de eletricidade.');
      var kwh = j.kwh_total, dias = j.dias, r = {
        avisos: [], ai: true, com: j.comercializador && j.comercializador !== 'OUTRO' ? j.comercializador : null, comNome: j.comercializador_nome || null,
        pot: j.potencia_kva || null, tarifa: j.opcao_horaria === 'bi-horaria' ? 'b' : j.opcao_horaria === 'tri-horaria' ? 't' : j.opcao_horaria === 'simples' ? 's' : null,
        ciclo: null, dias: dias || null, de: j.periodo_inicio || null, ate: j.periodo_fim || null, kwh: kwh != null ? Math.round(kwh) : null, kwhMes: kwh && dias ? Math.round(kwh / dias * 365.25 / 12) : null,
        precoEnergia: j.preco_kwh ? [j.preco_kwh] : [], precoPotencia: j.preco_potencia_dia || null, plano: j.tarifario || null,
        indexada: false, descontoPct: 0, redesSeparadas: false, total: j.total_eletricidade_eur || null, totalMes: j.total_eletricidade_eur && dias ? Math.round(j.total_eletricidade_eur / dias * 365.25 / 12 * 100) / 100 : null
      };
      if (kwh && j.kwh_vazio != null) { r.vazioPct = Math.round(j.kwh_vazio / kwh * 100); if (j.kwh_ponta != null) r.pontaPct = Math.round(j.kwh_ponta / kwh * 100); }
      /* A AI devolve os precos de tabela e o desconto a parte: fica como no leitor do browser (precos pagos + precos de tabela + campanha) */
      var r4 = function (v) { return Math.round(v * 1e4) / 1e4; }, dE = j.desconto_energia_pct > 0 && j.desconto_energia_pct < 100 ? j.desconto_energia_pct : 0, dP = j.desconto_potencia_pct > 0 && j.desconto_potencia_pct < 100 ? j.desconto_potencia_pct : 0;
      r.precoEnergiaTabela = r.precoEnergia.slice(); r.precoPotenciaTabela = r.precoPotencia; r.descEnergiaPct = dE; r.descPotenciaPct = dP;
      if (dE) r.precoEnergia = r.precoEnergia.map(function (v) { return r4(v * (1 - dE / 100)); });
      if (dP && r.precoPotencia) r.precoPotencia = r4(r.precoPotencia * (1 - dP / 100));
      r.campanha = (dE || dP) && (j.desconto_ate || j.desconto_meses) ? { pct: dE || dP, texto: j.desconto_texto || '', ate: /^\d{4}-\d{2}-\d{2}$/.test(j.desconto_ate || '') ? j.desconto_ate : null, meses: j.desconto_meses > 0 ? j.desconto_meses : null } : null;
      /* o consumo devolvido pela AI tambem tem de bater certo com o total da fatura (mesma regra do leitor do browser) */
      return carregarFatura().then(function (L) {
        L.validarConsumo(r);
        if (!r.pot) r.avisos.push('potência contratada');
        if (!r.kwhMes && !r.kwhIncoerente) r.avisos.push(r.kwh ? 'dias do período de faturação' : 'consumo em kWh');
        aplicarFatura(r);
      });
    }).catch(function (e) { S.fat = { erro: (e && e.message) || ERROS_AI.servico }; render(); });
  }
  function maisPerto(lista, v) { var best = lista[0]; lista.forEach(function (x) { if (Math.abs(x - v) < Math.abs(best - v)) best = x; }); return best; }
  /* Tenta reconhecer o tarifario da pessoa entre as ofertas do seu comercializador, pelos precos sem IVA da fatura. So conta se houver uma unica oferta com esses precos. */
  function reconhecerTarifario(r, precosE, precoP) {
    var k = r.tarifa || 's', cands = S.data.ofertas.filter(function (o) { return o.c === r.com && o[k] && o[k][F.pot]; });
    var achado = cands.filter(function (o) {
      var p = o[k][F.pot];
      var okE = precosE && precosE.length ? precosE.some(function (pe) { return p.slice(1).some(function (x) { return Math.abs(x - pe) < 0.0006; }); }) : false;
      var okP = precoP ? Math.abs(p[0] - precoP) < 0.0011 : true;
      return okE && okP;
    });
    return achado.length === 1 ? achado[0] : null;
  }
  /* Oferta virtual com os precos da fatura: [potencia por dia, energia por kWh...] na tarifa da fatura, so para a potencia contratada */
  function linhaVirtual(kk, precosE, precoP, descontoPct) {
    var pe = precosE.slice(), linha = null;
    if (kk === 's') linha = [precoP, pe[pe.length - 1]];
    else if (kk === 'b' && pe.length >= 2) { pe.sort(function (a, b) { return b - a; }); linha = [precoP, pe[0], pe[pe.length - 1]]; }
    else if (kk === 't' && pe.length >= 3) { pe.sort(function (a, b) { return b - a; }); linha = [precoP, pe[0], pe[1], pe[pe.length - 1]]; }
    if (linha && descontoPct) linha = linha.map(function (v) { return Math.round(v * (1 - descontoPct / 100) * 1e6) / 1e6; });
    return linha;
  }
  function ofertaVirtual(id, nome, kk, linha, com) {
    var arr = POTS.map(function () { return 0; }); arr[F.pot] = linha;
    var virt = { id: id, c: com || '', n: nome, f: '00000000', pg: '', ft: '', ct: '', at: '1111', src: 'fatura' };
    virt[kk] = arr;
    return virt;
  }
  function aplicarFatura(r) {
    var f = { r: r, lidos: [], faltas: r.avisos.slice(), meu: null };
    if (r.pot) { var pi = POTS.indexOf(maisPerto(POTS, r.pot)); if (pi >= 0) F.pot = pi; }
    if (r.kwhMes) { F.kwhIn = r.kwhMes; F.eurIn = null; F.perfil = null; }
    if (r.totalMes) { F.eurIn = Math.round(r.totalMes * 100) / 100; F.eurTocado = true; }
    atualizarConsumo();
    var temRep = r.vazioPct != null;
    if (temRep) {
      F.vazio = maisPerto([10, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80], r.vazioPct);
      if (r.pontaPct != null) F.ponta = maisPerto([10, 15, 20, 25, 30, 35], r.pontaPct);
    }
    F.tarifa = temRep || !r.tarifa ? 'auto' : r.tarifa;
    if (r.ciclo) F.ciclo = r.ciclo;
    F.meuCom = ''; F.meuId = '';
    if (r.indexada) S.idx = true; /* quem ja tem preco indexado quer ver as indexadas na comparacao */
    /* Desconto de campanha com prazo (ex.: EDP, 35% ate 18 de novembro): a base das poupancas e o preco sem o desconto, que e o que
       a pessoa paga quando ele acabar (uma oferta da ERSE com esses precos, se houver uma so, senao os precos de tabela da fatura).
       O que a pessoa paga hoje, com o desconto, fica em S.meuFatHoje (a oferta da ERSE em campanha ou uma oferta virtual), so para a analise.
       Se a data ja passou, o desconto acabou e as contas sao sem ele, sem mais. */
    var camp = r.campanha || null, acabou = !!(camp && camp.ate && camp.ate < hojeISO());
    var temp = !!camp && !acabou;
    var temTabela = !!(camp && r.precoEnergiaTabela && r.precoEnergiaTabela.length && (r.precoPotenciaTabela || r.precoPotencia));
    var pE = temTabela ? r.precoEnergiaTabela : r.precoEnergia, pP = temTabela ? (r.precoPotenciaTabela || r.precoPotencia) : r.precoPotencia;
    var existe = S.data.ofertas.some(function (o) { return o.c === r.com; }), meuHoje = null;
    if (r.com && existe) {
      F.meuCom = r.com;
      var meuNet = reconhecerTarifario(r, r.precoEnergia, r.precoPotencia);
      if (temTabela) { f.meu = reconhecerTarifario(r, pE, pP); if (f.meu) f.meuSemDesconto = true; if (meuNet && meuNet !== f.meu) meuHoje = meuNet; }
      else f.meu = meuNet;
      if (f.meu) F.meuId = f.meu.id;
    }
    /* Sem tarifario reconhecido, os precos da propria fatura servem de base: oferta virtual 'FATURA' */
    S.meuFat = null; S.meuFatHoje = null;
    var kk = r.tarifa || 's';
    if (!f.meu && !r.indexada && pP && pE.length) {
      var linha = linhaVirtual(kk, pE, pP, r.descontoPct);
      if (linha) { S.meuFat = ofertaVirtual('FATURA', 'O teu tarifário (preços da fatura' + (temTabela ? ' sem o desconto' : '') + ')', kk, linha, r.com); F.meuId = 'FATURA'; f.virt = linha; }
    }
    if (temp && temTabela && (r.descEnergiaPct || r.descPotenciaPct) && r.precoPotencia && r.precoEnergia.length) {
      var hoje = linhaVirtual(kk, r.precoEnergia, r.precoPotencia, r.descontoPct);
      if (hoje) { S.meuFatHoje = meuHoje || ofertaVirtual('FATURA_HOJE', 'O teu tarifário (preços da fatura com o desconto)', kk, hoje, r.com); f.virtHoje = hoje; }
    }
    f.temp = temp; f.acabou = acabou;
    f.podeAI = !r.ai && (!r.kwhMes || !r.pot);
    S.fat = f; S.mais = S.mais || temRep || (r.tarifa && r.tarifa !== 's');
    comparar(true);
  }
  function zonaFatura() {
    var f = S.fat;
    if (f && f.aLer) return '<div class="el-drop is-busy"><div class="el-drop-i">' + ico(IC.doc) + '</div><p class="el-drop-t">' + (f.ai ? 'A ler a fatura com AI… pode demorar uns segundos.' : f.eredes ? 'A ler o ficheiro da E-REDES…' : 'A ler a fatura…') + '</p></div>';
    if (f && (f.erro || f.r)) return resumoFatura() + '<button type="button" class="el-fat-outra" data-fatura>' + ico(IC.doc) + 'Carregar outra fatura</button>';
    return '<div class="el-drop" data-fatura role="button" tabindex="0" aria-label="Carregar a fatura em PDF"><div class="el-drop-i">' + ico(IC.doc) + '</div>' +
      '<p class="el-drop-t">Arrasta a fatura para aqui ou <span class="el-drop-l">escolhe o ficheiro</span></p>' +
      '<p class="el-drop-s">PDF da área de cliente. Fotografias também, com leitura por AI. Ou o ficheiro de consumos da E-REDES (Excel), para contas com o teu consumo real de 15 em 15 minutos.</p>' +
      '<p class="el-drop-p">' + ico(IC.lock) + 'É lida no teu browser e não sai do teu computador.</p></div>' +
      '<details class="el-eredes"><summary>Como tirar o ficheiro de consumos da E-REDES?</summary><p>Entra no <a href="https://balcaodigital.e-redes.pt/home" target="_blank" rel="noopener">Balcão Digital da E-REDES</a>, abre os consumos da tua instalação, escolhe o período (até 24 meses) e descarrega em Excel. Só existe se tiveres contador inteligente ligado à rede. Com um ano completo, a simulação apanha o inverno e o verão.</p></details>';
  }
  var ANALISE = '';
  /* Texto curto sobre a situacao da pessoa face ao mercado, quando ha fatura lida e base conhecida */
  function analiseFatura(res, meu) {
    if (!S.calculado || !S.fat || !S.fat.r || !res.melhor) return '';
    var r = S.fat.r, m = res.melhor, itens = [];
    /* Sem tarifario reconhecido (ex.: indexada), a referencia e o que a fatura diz que a pessoa paga, com os precos lidos */
    if (!meu && S.eurIn > 0 && S.eurTocado) {
      var pe0 = r.precoEnergia && r.precoEnergia.length ? r.precoEnergia[r.precoEnergia.length - 1] : null;
      meu = { o: { id: 'EUR', n: 'a tua fatura' }, r: { mes: S.eurIn, total: S.eurIn * 12, k: r.tarifa || 's', p: pe0 && r.precoPotencia ? [r.precoPotencia, pe0] : null, potencia: r.precoPotencia ? r.precoPotencia * 365.25 : 0 } };
    }
    if (!meu) return '';
    var nomeM = esc(nomeDe(m.o.c)), temp = !!S.fat.temp, camp = r.campanha || null;
    var fim = camp && camp.ate ? dataPT(camp.ate) : null, prazo = camp && camp.ate ? 'até ' + dataSemAno(camp.ate) : camp && camp.meses ? 'durante ' + meses(camp.meses) : '';
    var hoje = temp && S.meuFatHoje ? calc(S.meuFatHoje, S.pot, ctx(), S.tarifa) : null; /* o que a pessoa paga enquanto tem o desconto */
    if (!hoje && temp && r.totalMes) hoje = { mes: r.totalMes, total: r.totalMes * 12, p: null, daFatura: true }; /* sem precos com desconto na fatura: vale o total dela */
    var difMes = (meu.r.total - m.r.total) / 12, cheaper = res.todos.filter(function (it) { return it.r.total < meu.r.total - 0.5; }).length;
    var cheaperHoje = hoje ? res.todos.filter(function (it) { return it.r.total < hoje.total - 0.5; }).length : null;
    /* A fatura em numeros: total e dias primeiro, e so depois o mes. Quem tem faturas de dois meses ve logo a conversao. */
    var fat = r.total && r.dias ? 'A tua fatura de <b>' + eur(r.total) + '</b> cobre ' + r.dias + ' dias' + (r.de && r.ate ? ' (' + dataSemAno(r.de) + ' a ' + dataSemAno(r.ate) + ')' : '') + (meu.o.id === 'EUR' ? ', ou seja <b>' + eur(meu.r.mes) + '</b> num mês médio. ' : '. ') : '';
    var mes = meu.o.id === 'EUR' ? '' : (fat ? 'Aos preços dela, um mês custa <b>' + eur(meu.r.mes) + '</b>. ' : 'A tua fatura é de <b>' + eur(meu.r.mes) + '</b> por mês' + (meu.o.id === 'FATURA' ? ' aos preços do teu tarifário' : '') + '. ');
    var big, sub;
    if (temp) {
      big = fim ? 'O teu desconto de ' + pctTxt(camp.pct) + ' acaba a ' + fim : 'A tua fatura tem um desconto temporário de ' + pctTxt(camp.pct);
      sub = fat + (hoje ? (hoje.daFatura ? 'Com o desconto, dá <b>' + eur(hoje.mes) + '</b> num mês médio. ' : 'Aos preços dela, com o desconto, um mês custa <b>' + eur(hoje.mes) + '</b>. ') : '') +
        'Sem o desconto, o mesmo consumo custa <b>' + eur(meu.r.mes) + '</b> por mês' + (S.fat.meuSemDesconto ? ' (' + esc(meu.o.n) + ')' : '') + '. ' +
        (difMes >= 1 ? 'A oferta mais barata, da ' + nomeM + ', fica em <b>' + eur(m.r.mes) + '</b>: <b>' + eur(difMes) + '</b> a menos por mês do que o teu tarifário sem o desconto.' : 'A oferta mais barata fica em ' + eur(m.r.mes) + ': mesmo sem o desconto, estás perto do melhor preço.');
    } else if (difMes <= -5 && m.r.mes > meu.r.mes * 1.3) {
      /* A oferta mais barata do mercado custa bem mais do que a pessoa paga: o consumo ou o valor nao batem certo */
      big = 'Confirma o teu consumo';
      sub = fat + mes + 'Com ' + milhar(String(Math.round(S.kwhMes))) + ' kWh por mês, a oferta mais barata ficaria em ' + eur(m.r.mes) + ', mais do que pagas hoje. O consumo ou o valor não batem certo: confirma os kWh por mês na tua fatura e corrige-os nos dados acima.';
    } else if (difMes >= 1) {
      big = 'Podes poupar ' + eurInt(difMes * 12) + ' por ano';
      sub = fat + mes + 'Com a oferta mais barata, da ' + nomeM + ', ficaria em <b>' + eur(m.r.mes) + '</b>, menos <b>' + eur(difMes) + '</b> por mês.';
    } else {
      big = 'Já estás perto do melhor preço';
      sub = fat + mes + 'A oferta mais barata fica em ' + eur(m.r.mes) + '. Mudar dava pouco.';
    }
    if (S.fat.acabou && camp) sub += ' O desconto de ' + pctTxt(camp.pct) + ' que tinhas na fatura acabou a ' + dataPT(camp.ate) + ', por isso as contas são sem ele.';
    /* energia vs potencia */
    if (meu.r.p && m.r.p && meu.r.k === m.r.k) {
      var dE = (meu.r.p[1] - m.r.p[1]) * S.kwhMes, dP = (meu.r.p[0] - m.r.p[0]) * 365.25 / 12;
      if (hoje && hoje.p && r.descEnergiaPct) itens.push(['bolt', '<b>Energia:</b> pagas ' + num(meu.r.p[1], 4) + '€ por kWh com ' + pctTxt(r.descEnergiaPct) + ' de desconto ' + prazo + ', ou seja ' + num(hoje.p[1], 4) + '€. A oferta mais barata cobra ' + num(m.r.p[1], 4) + '€.']);
      else if (dE > 0.5) itens.push(['bolt', '<b>Energia:</b> pagas ' + num(meu.r.p[1], 4) + '€ por kWh' + (r.indexada ? ' (preço indexado, muda todos os meses)' : '') + '. A oferta mais barata cobra ' + num(m.r.p[1], 4) + '€ (' + eur(dE) + ' por mês de diferença, sem IVA).']);
      else if (dE < -0.5) itens.push(['bolt', '<b>Energia:</b> o teu preço do kWh (' + num(meu.r.p[1], 4) + '€) já é mais baixo do que o da oferta mais barata (' + num(m.r.p[1], 4) + '€). A diferença está na potência.']);
      if (hoje && hoje.p && r.descPotenciaPct) itens.push(['slid', '<b>Potência:</b> pagas ' + num(meu.r.p[0], 4) + '€ por dia com ' + pctTxt(r.descPotenciaPct) + ' de desconto ' + prazo + ', ou seja ' + num(hoje.p[0], 4) + '€. A oferta mais barata cobra ' + num(m.r.p[0], 4) + '€.']);
      else if (dP > 0.5 && dP >= dE) itens.push(['slid', '<b>Potência:</b> pagas ' + num(meu.r.p[0], 4) + '€ por dia contra ' + num(m.r.p[0], 4) + '€ na oferta mais barata (' + eur(dP) + ' por mês, sem IVA).']);
    }
    /* descer um escalao de potencia */
    if (S.pot >= 3 && S.pot < POTS.length && m.o[m.r.k] && m.o[m.r.k][S.pot - 1]) {
      var rb = calc(m.o, S.pot - 1, ctx(), S.tarifa);
      if (rb && m.r.mes - rb.mes >= 1) itens.push(['slid', '<b>Potência:</b> se o quadro nunca dispara, descer de ' + potTxt(POTS[S.pot]) + ' para ' + potTxt(POTS[S.pot - 1]) + ' poupa mais ' + eur(m.r.mes - rb.mes) + ' por mês. Confirma com o comercializador.']);
    }
    /* bi-horaria */
    if (r.vazioPct != null && meu.r.k === 's' && m.r.k === 'b') itens.push(['clock', '<b>Bi-horária:</b> com ' + r.vazioPct + '% do consumo em vazio compensa mudar de tarifa. A melhor oferta já é bi-horária.']);
    else if (r.vazioPct != null && meu.r.k === 's' && r.vazioPct >= 45) itens.push(['clock', '<b>Bi-horária:</b> tens ' + r.vazioPct + '% do consumo em vazio, acima do habitual. Vale a pena olhar para as ofertas bi-horárias.']);
    /* a oferta mais barata pode contar com o desconto de novo cliente do 1.o ano: os precos por kWh e por dia nao o mostram, por isso diz-se */
    if (m.r.dNovo > 0.5) {
      var cN = ctx(); cN.novo = false;
      var semN = calcOpcao(m.o, S.pot, cN, m.r.k);
      if (semN) itens.push(['gift', '<b>Novo cliente:</b> os ' + eur(m.r.mes) + ' da ' + nomeM + ' já contam com ' + eur(m.r.dNovo) + ' de desconto de novo cliente no 1.º ano. Sem ele, a fatura é ' + eur(semN.mes) + ' por mês.']);
    }
    /* mercado */
    var pct = res.todos.length ? Math.round(cheaper / res.todos.length * 100) : 0;
    itens.push(['bars', '<b>Mercado:</b> ' + cheaper + ' das ' + res.todos.length + ' ofertas ' + (cheaper === 1 ? 'é mais barata' : 'são mais baratas') + ' do que ' + (temp ? 'o teu tarifário sem o desconto' : 'a tua') + (hoje ? ' (com o desconto, ' + (cheaperHoje ? cheaperHoje : 'nenhuma') + ')' : '') + '.<span class="el-anl-bar"><span style="width:' + pct + '%"></span></span>']);
    return '<div class="el-anl"><div class="el-anl-h"><div><div class="el-anl-k">Análise da tua fatura</div><div class="el-anl-big' + (difMes >= 1 && !temp ? ' is-pos' : '') + '">' + big + '</div><p class="el-anl-sub">' + sub + '</p></div><span class="el-anl-ico">' + ico(IC.lupa) + '</span></div>' +
      '<ul class="el-anl-l">' + itens.map(function (x) { return '<li><span class="el-anl-i">' + ico(IC[x[0]]) + '</span><span>' + x[1] + '</span></li>'; }).join('') + '</ul></div>';
  }
  function blocoAI(f) {
    return '<div class="el-ai"><p>' + (f.motivoAI === 'foto' ? 'Fotografias não se leem no browser. ' : 'Não conseguimos ler esta fatura no teu browser. ') + 'Queres tentar com AI? A fatura é enviada para ser lida e <b>não fica guardada</b>.</p>' +
      '<button type="button" class="dp-irs-b el-ai-b" data-ai>' + ico(IC.wave) + 'Tentar com AI</button></div>';
  }
  function resumoFatura() {
    var f = S.fat;
    if (!f || f.aLer) return '';
    if (f.erro) return '<div class="el-fat-res is-erro"><p>' + esc(f.erro) + '</p>' + (f.podeAI ? blocoAI(f) : '') + '<button type="button" class="el-fat-x" data-fat-fechar aria-label="Fechar">×</button></div>';
    if (f.r.eredes) return resumoEredes(f.r);
    var r = f.r, com = r.com ? nomeDe(r.com) : (r.comNome || null), camp = r.campanha || null;
    var tile = function (l, v, sub) { return '<div class="el-ft"><div class="el-ft-l">' + l + '</div><div class="el-ft-v">' + v + '</div>' + (sub ? '<div class="el-ft-s">' + sub + '</div>' : '') + '</div>'; };
    var tiles = '', descE = f.temp && r.descEnergiaPct ? ' · sem o desconto de ' + pctTxt(r.descEnergiaPct) : '', descP = f.temp && r.descPotenciaPct ? ' · sem o desconto de ' + pctTxt(r.descPotenciaPct) : '';
    if (r.kwh) tiles += tile('Consumo', r.kwh + ' kWh', r.dias ? 'em ' + r.dias + ' dias · ' + r.kwhMes + ' kWh/mês' : 'no período');
    if (r.total) tiles += tile('Total da fatura', eur(r.total), 'com IVA' + (r.dias ? ', ' + r.dias + ' dias' : '') + (r.totalMes ? ' · ' + eur(r.totalMes) + ' num mês médio' : ''));
    if (r.pot) tiles += tile('Potência', potTxt(POTS[F.pot]), '');
    if (r.tarifa) tiles += tile('Tarifa', TARIFAS[r.tarifa], r.ciclo ? 'ciclo ' + (r.ciclo === 's' ? 'semanal' : 'diário') : (r.vazioPct != null ? r.vazioPct + '% em vazio' + (r.pontaPct != null ? ', ' + r.pontaPct + '% em ponta' : '') : ''));
    if (f.virt) tiles += tile('Energia', num(f.virt[1], 4) + '€', 'por kWh, sem IVA' + descE) + tile('Potência/dia', num(f.virt[0], 4) + '€', 'sem IVA' + descP);
    else if (r.precoEnergia.length && r.precoPotencia) tiles += tile('Energia', num(r.precoEnergia[r.precoEnergia.length - 1], 4) + '€', 'por kWh, sem IVA') + tile('Potência/dia', num(r.precoPotencia, 4) + '€', 'sem IVA');
    var h = '<div class="el-fat-h">' + (r.com ? logo(r.com, com) : '<span class="dp-logo el-logo"><span class="dp-logo-ini">' + ico(IC.doc) + '</span></span>') +
      '<div class="el-fat-t"><div class="el-fat-n">' + (com ? esc(com) : 'Fatura') + (r.plano ? ' <span class="el-fat-p">' + esc(r.plano) + '</span>' : '') + '</div>' +
      '<div class="el-fat-d">' + (r.de && r.ate ? dataCurta(r.de) + ' → ' + dataCurta(r.ate) : 'Fatura lida') + (r.indexada ? ' · tarifa indexada' : '') + '</div></div></div>' +
      (tiles ? '<div class="el-fat-g">' + tiles + '</div>' : '');
    /* desconto de campanha com prazo: a base e o preco sem o desconto, que e o que a pessoa paga quando ele acabar */
    var campTxt = camp ? 'desconto de <b>' + pctTxt(camp.pct) + '</b>' + (camp.ate ? ' até <b>' + dataPT(camp.ate) + '</b>' : camp.meses ? ' durante ' + meses(camp.meses) : '') : '';
    if (f.meu && f.meuSemDesconto) h += '<p>A tua fatura tem um ' + campTxt + '. Sem ele, os preços são os do tarifário <b>' + esc(f.meu.n) + '</b>: as poupanças são face a ele.</p>';
    else if (f.meu) h += '<p>O teu tarifário é o <b>' + esc(f.meu.n) + '</b>: as poupanças são face a ele.</p>';
    else if (f.virt && f.temp) h += '<p>A tua fatura tem um ' + campTxt + '. A poupança é face aos <b>preços da fatura sem o desconto</b>, que é o que pagas quando ele acabar.</p>';
    else if (f.virt && f.acabou) h += '<p>O ' + campTxt + ' já acabou, por isso a poupança é face aos <b>preços da tua fatura sem ele</b>.</p>';
    else if (f.virt) h += '<p>Este tarifário já não está nas ofertas de hoje: a poupança é face aos <b>preços da tua fatura</b>' + (r.redesSeparadas || r.descontoPct ? ' (' + [r.redesSeparadas ? 'acesso às redes somado' : '', r.descontoPct ? 'desconto de ' + num(r.descontoPct, 0) + '% incluído' : ''].filter(Boolean).join(', ') + ')' : '') + '.</p>';
    else if (r.indexada) h += '<p>Tens um tarifário indexado, com preço que muda todos os meses, por isso não dá para o reconhecer pelos preços. Para a poupança ser face ao que pagas, põe ao lado o valor da fatura em euros.</p>';
    else if (F.meuCom) h += '<p>Não reconhecemos o tarifário' + (r.plano ? ' "' + esc(r.plano) + '"' : '') + ' pelos preços. Escolhe-o em baixo, se o encontrares, para a poupança ser face ao que pagas.</p>';
    else if (com) h += '<p>A ' + esc(com) + ' não tem ofertas no comparador neste momento, por isso a poupança é face ao mercado regulado.</p>';
    if (r.kwhIncoerente) h += '<p>Lemos <b>' + milhar(String(r.kwhLido)) + ' kWh</b> na fatura, um valor que não bate certo com o total de ' + eur(r.total) + '. Por isso a simulação usa o total da fatura. Confirma o consumo em kWh na fatura e põe-no ao lado.</p>';
    if (f.faltas.length) h += '<p>Não encontrámos na fatura: <b>' + esc(f.faltas.join(', ')) + '</b>.' + (f.podeAI ? '' : ' Preenche ao lado.') + '</p>';
    if (f.podeAI) h += blocoAI(f);
    if (r.ai) h += '<p class="el-fat-nota">Lida com AI. Confirma os valores antes de comparar.</p>';
    return '<div class="el-fat-res">' + h + '<button type="button" class="el-fat-x" data-fat-fechar aria-label="Fechar">×</button></div>';
  }

  function resumoEredes(r) {
    var M = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    var dc = function (iso) { var q = String(iso || '').split('-'); return q.length === 3 ? parseInt(q[2], 10) + ' ' + M[parseInt(q[1], 10) - 1] + ' ' + q[0] : ''; };
    var tile = function (l, v, sub) { return '<div class="el-ft"><div class="el-ft-l">' + l + '</div><div class="el-ft-v">' + v + '</div>' + (sub ? '<div class="el-ft-s">' + sub + '</div>' : '') + '</div>'; };
    var c = F.ciclo || 'd';
    var tiles = tile('Consumo', num(r.kwh, 0) + ' kWh', 'em ' + r.dias + ' dias · ' + num(r.kwhMes, 0) + ' kWh/mês') +
      tile('Em vazio', r.vz[c] + '%', 'ciclo ' + (c === 's' ? 'semanal' : 'diário') + (r.pt[c] != null ? ' · ' + r.pt[c] + '% em ponta' : '')) +
      tile('Pico de 15 min', num(r.picoKw, 2) + ' kW', 'média do quarto de hora mais alto');
    var h = '<div class="el-fat-h"><span class="dp-logo el-logo"><span class="dp-logo-ini">' + ico(IC.bars) + '</span></span>' +
      '<div class="el-fat-t"><div class="el-fat-n">Consumos da E-REDES</div><div class="el-fat-d">' + dc(r.de) + ' → ' + dc(r.ate) + '</div></div></div>' +
      '<div class="el-fat-g">' + tiles + '</div>';
    h += '<p>Usámos o teu consumo real de 15 em 15 minutos para repartir a energia pelos períodos horários' + (r.omie ? ' e para calcular as tarifas indexadas com o preço do mercado nas horas em que gastas' : '') + '.</p>';
    if (r.dias < 330) h += '<p>O ficheiro tem ' + r.dias + ' dias: o consumo anual é uma estimativa a partir desse período. Com um ano completo a conta fica mais certa, porque o inverno e o verão são diferentes.</p>';
    if (r.estimados) h += '<p>' + r.estimados + ' leituras são estimadas pela E-REDES.</p>';
    h += '<p>Escolhe a potência contratada ao lado: não vem neste ficheiro.</p>';
    return '<div class="el-fat-res">' + h + '<button type="button" class="el-fat-x" data-fat-fechar aria-label="Fechar">×</button></div>';
  }

  function lerURL() {
    var q = {};
    String(location.search || '').replace(/^\?/, '').split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) q[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); });
    if (!q.sim) return false;
    S.calculado = true; S.formOpen = false;
    var v = parseFloat(String(q.val || '').replace(',', '.'));
    if (v > 0 && v < 100000) { if (q.un === 'eur') { S.eurIn = v; S.eurTocado = true; } else S.kwhIn = v; }
    var vk = parseFloat(String(q.kwh || '').replace(',', '.')); if (vk > 0 && vk < 100000) S.kwhIn = vk;
    var ve = parseFloat(String(q.eur || '').replace(',', '.')); if (ve > 0 && ve < 100000) { S.eurIn = ve; S.eurTocado = true; }
    var pi = parseInt(q.pot, 10); if (pi >= 0 && pi < POTS.length) S.pot = pi;
    if (q.tar in TARIFAS || q.tar === 'auto') S.tarifa = q.tar;
    var vz = parseInt(q.vz, 10); if (vz >= 5 && vz <= 90) S.vazio = vz;
    var pt = parseInt(q.pt, 10); if (pt >= 5 && pt <= 60) S.ponta = pt;
    if (q.ci === 'd' || q.ci === 's') S.ciclo = q.ci;
    if (q.meu && /^[\w -]{1,40}$/.test(q.meu)) S.meuId = q.meu; /* o comercializador e preenchido quando os dados chegam */
    if (q.com && /^[\w ]{1,30}$/.test(q.com)) S.com = q.com;
    if (q.ver === 'todas') S.ver = 'todas';
    if (q.ord === 'energia' || q.ord === 'potencia' || q.ord === 'nome') S.sort = q.ord;
    S.fam = q.fam === '1'; S.social = q.soc === '1'; S.novo = q.novo !== '0'; S.idx = q.idx === '1'; /* por defeito so preco fixo; fixo=1 (links antigos) e o mesmo */
    S.on = {}; String(q.f || '').split(',').forEach(function (k) { if (FILTROS.some(function (x) { return x.k === k; })) S.on[k] = true; });
    if (S.tarifa !== 'auto' || S.fam || S.social || Object.keys(S.on).length) S.mais = true;
    sincronizarF(); return true;
  }
  function urlSim() {
    var p = ['sim=1', 'pot=' + S.pot];
    if (S.kwhIn > 0) p.push('kwh=' + encodeURIComponent(String(S.kwhIn)));
    if (S.eurIn > 0 && S.eurTocado) p.push('eur=' + encodeURIComponent(String(S.eurIn)));
    if (S.tarifa !== 'auto') p.push('tar=' + S.tarifa);
    if (S.vazio !== 40) p.push('vz=' + S.vazio);
    if (S.ponta !== 20) p.push('pt=' + S.ponta);
    if (S.ciclo !== 'd') p.push('ci=' + S.ciclo);
    if (S.meuId && S.meuId !== 'FATURA') p.push('meu=' + encodeURIComponent(S.meuId));
    if (S.com) p.push('com=' + encodeURIComponent(S.com));
    if (S.ver === 'todas') p.push('ver=todas');
    if (S.sort !== 'total') p.push('ord=' + S.sort);
    if (S.fam) p.push('fam=1'); if (S.social) p.push('soc=1'); if (!S.novo) p.push('novo=0'); if (S.idx) p.push('idx=1');
    var f = Object.keys(S.on).filter(function (k) { return S.on[k]; }); if (f.length) p.push('f=' + f.join(','));
    return location.origin + location.pathname + '?' + p.join('&');
  }
  function partilhar() {
    var u = urlSim();
    try { history.replaceState(null, '', u); } catch (e) { }
    var feito = function () { S.copiado = true; render(); setTimeout(function () { S.copiado = false; render(); }, 2500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(feito, feito);
    else { try { var ta = document.createElement('textarea'); ta.value = u; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); } catch (e) { } feito(); }
  }

  function montar() {
    if (!document.getElementById('lf-dp')) {
      var alvo = document.getElementById('lf-pc-calc'), div = document.createElement('div');
      div.id = 'lf-dp';
      if (alvo) alvo.parentNode.replaceChild(div, alvo);
      else { var h1 = document.querySelector('h1.heading-style-h2'); if (h1 && h1.parentNode) h1.parentNode.appendChild(div); else return; }
    }
    try { lerURL(); } catch (e) { }
    render();
    var y = new XMLHttpRequest();
    y.open('GET', OMIE_URL + '?d=' + new Date().toISOString().slice(0, 10));
    y.onload = function () { try { var d = JSON.parse(y.responseText); if (d && d.media && d.d && d.s) { if (S.omiePerfil) S.omieBase = d; else S.omie = d; render(); } } catch (err) { } };
    y.send();
    carregarOfertas(0);
  }
  /* Le o ficheiro de ofertas. Se falhar (rede, ou o GitHub Pages a meio de uma publicacao), tenta mais 3 vezes
     com intervalos crescentes antes de mostrar o erro, e mesmo ai a pessoa pode tentar outra vez sem recarregar. */
  var ESPERAS = [1500, 4000, 8000];
  function carregarOfertas(tentativa) {
    var x = new XMLHttpRequest();
    /* as duas primeiras tentativas vao ao GitHub Pages, as seguintes a copia do jsDelivr */
    var url = tentativa < 2 ? DATA_URL : BASE_ALT + 'data/ofertas.json';
    x.open('GET', url + '?d=' + new Date().toISOString().slice(0, 10) + (tentativa ? '&t=' + tentativa : ''));
    function falhou(err) {
      if (err && err !== 0 && window.console) console.error('comparador-eletricidade:', err); /* erro de codigo, nao de rede: fica no console */
      if (tentativa < ESPERAS.length) { setTimeout(function () { carregarOfertas(tentativa + 1); }, ESPERAS[tentativa]); return; }
      S.erro = true; render();
    }
    x.onload = function () {
      if (x.status && x.status >= 400) return falhou(0);
      try {
        var d = JSON.parse(x.responseText);
        if (!d.ofertas || !d.ofertas.length) throw 0;
        if (d.pots && d.pots.length) POTS = d.pots;
        aplicarParams(d.params);
        if (d.nomes) NOMES_ERSE = d.nomes;
        if (d.logos) d.logos.forEach(function (c) { LOGOS[c] = 1; }); /* junta aos logotipos fixos (ex.: G9, que nao esta na ERSE) */
        d.ofertas.forEach(expandir); S.data = d; S.erro = false;
        if (S.meuId) { var mine = null; d.ofertas.forEach(function (o) { if (o.id === S.meuId) mine = o; }); if (mine) S.meuCom = mine.c; else S.meuId = ''; F.meuCom = S.meuCom; F.meuId = S.meuId; }
        atualizarConsumo(); S.kwhMes = F.kwhMes; S.unid = F.unid; S.valor = F.valor;
        if (S.calculado && !temConsumo(S)) { S.calculado = false; S.formOpen = true; }
      } catch (err) { return falhou(err); }
      render();
    };
    x.onerror = function () { falhou(0); };
    x.send();
  }
  window.__lfElCalc = function (o, i, kwh, vz, novo, tarifa, pt, fam, social) { return calc(o, i, { kwh: kwh, vz: vz, pt: pt == null ? 0.2 : pt, novo: novo, fam: !!fam, social: !!social }, tarifa); };
  window.__lfElExpandir = expandir; window.__lfElState = S; /* expostos para testes */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})();
