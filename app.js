/* Analista de Dados: o site inteiro roda aqui, no navegador, a partir de dados/site.js.
   Este arquivo é copiado de scripts/site/modelo/ pelo gerar_site.py: edite lá, não em site/. */
(function () {
  'use strict';

  const S = window.SITE;
  const main = document.getElementById('conteudo');
  const lb = document.getElementById('lb');
  const VERSAO = (() => {
    try { return new URL(document.currentScript.src).searchParams.get('v') || ''; } catch (e) { return ''; }
  })() || (S.gerado || '').replace(/\D/g, '');
  const NOME_SITE = 'Analista de Dados';

  // ------------------------------------------------------------ utilidades
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const semAcento = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const norm = (s) => semAcento(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const fmtInt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const fmtDec = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
  const fmtDec1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const COL_SEM_MILHAR = /^(ano|cod|codigo|id|tabela|ordem|posicao|percentil|nivel|grafico)(_|$)|(^|_)(ano|cod)$/;

  function fmtNum(v, nomeCol) {
    if (v == null || v === '') return '';
    if (typeof v !== 'number') return String(v);
    if (nomeCol && COL_SEM_MILHAR.test(nomeCol)) return String(v);
    return Number.isInteger(v) ? fmtInt.format(v) : fmtDec.format(v);
  }
  function fmtCurto(v) {
    if (v == null || isNaN(v)) return '';
    const a = Math.abs(v);
    const un = (x, um, varios) => fmtDec1.format(x) + ' ' + (Math.abs(x) < 2 ? um : varios);
    if (a >= 1e12) return un(v / 1e12, 'trilhão', 'trilhões');
    if (a >= 1e9) return un(v / 1e9, 'bilhão', 'bilhões');
    if (a >= 1e6) return un(v / 1e6, 'milhão', 'milhões');
    if (a >= 1e4) return fmtDec1.format(v / 1e3) + ' mil';
    return fmtDec.format(v);
  }
  function fmtQtd(n) {
    if (n >= 2e6) return fmtDec1.format(n / 1e6) + ' milhões';
    if (n >= 1e6) return fmtDec1.format(n / 1e6) + ' milhão';
    if (n >= 1e4) return fmtInt.format(Math.round(n / 1e3)) + ' mil';
    return fmtInt.format(n);
  }
  function fmtData(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || '');
  }
  const plural = (n, um, varios) => `${fmtInt.format(n)} ${n === 1 ? um : varios}`;
  const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
  const caminho = (a, arq) => 'analises/' + encodeURIComponent(a.slug) + '/' + String(arq).split('/').map(encodeURIComponent).join('/');
  const titulo = (t) => { document.title = t ? `${t} · ${NOME_SITE}` : NOME_SITE; };
  function mapaNorm(txt) {
    let n = ''; const idx = [];
    for (let i = 0; i < txt.length; i++) {
      const c = semAcento(txt[i]).toLowerCase();
      for (let k = 0; k < c.length; k++) { n += c[k]; idx.push(i); }
    }
    return { n, idx };
  }
  function realce(txt, toks) {
    txt = String(txt == null ? '' : txt);
    if (!toks || !toks.length) return esc(txt);
    const { n, idx } = mapaNorm(txt);
    const marca = new Array(txt.length).fill(false);
    toks.forEach((t) => {
      if (!t) return;
      let p = n.indexOf(t);
      while (p >= 0) { for (let k = p; k < p + t.length; k++) marca[idx[k]] = true; p = n.indexOf(t, p + t.length); }
    });
    let out = '', dentro = false;
    for (let i = 0; i < txt.length; i++) {
      if (marca[i] && !dentro) { out += '<mark>'; dentro = true; }
      if (!marca[i] && dentro) { out += '</mark>'; dentro = false; }
      out += esc(txt[i]);
    }
    return out + (dentro ? '</mark>' : '');
  }
  function trecho(txt, toks, raio) {
    raio = raio || 90;
    if (!txt) return '';
    const { n, idx } = mapaNorm(txt);
    let pos = -1;
    for (const t of toks) { const p = n.indexOf(t); if (p >= 0 && (pos < 0 || p < pos)) pos = p; }
    if (pos < 0) return '';
    const centro = idx[pos];
    const ini = Math.max(0, centro - raio), fim = Math.min(txt.length, centro + raio);
    return (ini > 0 ? '…' : '') + realce(txt.slice(ini, fim), toks) + (fim < txt.length ? '…' : '');
  }

  // ------------------------------------------------------------ dados
  const temaPor = Object.fromEntries(S.temas.map((t) => [t.id, t]));
  const analisePor = Object.fromEntries(S.analises.map((a) => [a.slug, a]));
  const basePor = Object.fromEntries(S.bases.map((b) => [b.nome, b]));
  const CID = S.cidades;
  const cidadePor = new Map(CID ? CID.linhas.map((l) => [l[0], l]) : []);
  const NOMES_UF = (CID && CID.ufs) || {};

  const TRACOS = {
    dinheiro: '<circle cx="12" cy="12" r="9"/><path d="M15 9.2c-.6-1-1.700-1.500-3-1.500-1.700 0-3 .800-3 2.100 0 3 6 1.400 6 4.400 0 1.300-1.300 2.100-3 2.100-1.400 0-2.500-.600-3.100-1.600M12 6v1.700M12 16.300V18"/>',
    empresas: '<path d="M4 21V5l9-2v18M13 9h7v12M2 21h20M7.500 8.500h2M7.500 12.500h2M7.500 16.500h2M16 13h1.500M16 17h1.500"/>',
    cidades: '<path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21Z"/><circle cx="12" cy="9.500" r="2.500"/>',
    saude: '<path d="M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20Z"/><path d="M4.500 12h4l1.500-3 2.500 5.500 1.500-2.500h5"/>',
    mente: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.600 10.800c.700.600 1.100 1.300 1.100 2.200h5c0-.900.400-1.600 1.100-2.200A6 6 0 0 0 12 3Z"/>',
    dilemas: '<path d="M12 4v16M7 20h10M5 7h14M5 7l-2.500 6a2.700 2.700 0 0 0 5 0L5 7ZM19 7l-2.500 6a2.700 2.700 0 0 0 5 0L19 7Z"/>',
    mundo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.500 2.600 3.700 5.600 3.700 9s-1.200 6.400-3.700 9c-2.500-2.600-3.700-5.600-3.700-9S9.500 5.600 12 3Z"/>',
    sociedade: '<circle cx="9" cy="8" r="3.200"/><path d="M3 20c0-3.600 2.600-6 6-6s6 2.400 6 6M16 5.200a3 3 0 0 1 0 5.800M17.500 14.300c2.200.700 3.500 2.700 3.500 5.700"/>',
    outros: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.500h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
    analise: '<path d="M6 3h8l4 4v14H6ZM14 3v4h4M9 17v-3M12 17v-6M15 17v-4"/>',
    grafico: '<path d="M4 4v16h16M8 16v-4M12 16V8M16 16v-6"/>',
    resultado: '<path d="M4 5h16v14H4ZM4 10h16M4 14.500h16M10 5v14"/>',
    base: '<ellipse cx="12" cy="6" rx="7" ry="2.700"/><path d="M5 6v12c0 1.500 3.100 2.700 7 2.700s7-1.200 7-2.700V6M5 12c0 1.500 3.100 2.700 7 2.700s7-1.200 7-2.700"/>',
    coluna: '<path d="M5 4h4v16H5ZM15 4h4v16h-4Z"/>',
    fonte: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1"/>',
  };
  const ic = (n) => `<svg class="traco" viewBox="0 0 24 24" aria-hidden="true">${TRACOS[n] || TRACOS.outros}</svg>`;

  function ordemGraficos(a) {
    const ordem = [];
    (a.grupos || []).forEach((g) => g.itens.forEach((i) => ordem.push(i)));
    a.graficos.forEach((g, i) => { if (!ordem.includes(i)) ordem.push(i); });
    return ordem;
  }
  const TODOS_GRAFICOS = [];
  S.analises.forEach((a) => ordemGraficos(a).forEach((i) => TODOS_GRAFICOS.push({ a, g: a.graficos[i], i })));
  const miniDe = (a, g) => (g && g.tipo === 'img' ? caminho(a, g.mini || g.arq) : null);
  const vivo = (g) => !!g && g.tipo === 'vivo';
  function visual(a, g) { // miniatura: desenho para gráfico interativo, foto para imagem
    if (vivo(g)) return `<span class="mini-viva">${Graficos.mini(g.spec)}</span>`;
    const m = miniDe(a, g);
    return m ? `<img loading="lazy" src="${m}" alt="">` : `<span class="sem-capa">${ic('grafico')}</span>`;
  }
  function capa(a) {
    const o = ordemGraficos(a);
    return o.length ? visual(a, a.graficos[o[0]]) : `<span class="sem-capa">${ic(a.temas[0])}</span>`;
  }

  const CARREGADOS = {}, ESPERANDO = {};
  window.__dadosCarregados = function (obj) {
    CARREGADOS[obj.chave] = obj;
    (ESPERANDO[obj.chave] || []).forEach((f) => f[0](obj));
    delete ESPERANDO[obj.chave];
  };
  function carregar(chave) {
    if (CARREGADOS[chave]) return Promise.resolve(CARREGADOS[chave]);
    return new Promise((ok, falha) => {
      if (ESPERANDO[chave]) { ESPERANDO[chave].push([ok, falha]); return; }
      ESPERANDO[chave] = [[ok, falha]];
      const s = document.createElement('script');
      s.src = 'dados/' + chave + '.js?v=' + VERSAO;
      s.onerror = () => { (ESPERANDO[chave] || []).forEach((f) => f[1](new Error(chave))); delete ESPERANDO[chave]; };
      document.head.appendChild(s);
    });
  }
  function linhasDe(obj) {
    if (obj._linhas) return obj._linhas;
    const cols = obj.dados.map((c) => (Array.isArray(c) ? c : c.i.map((i) => c.d[i])));
    const n = cols.length ? cols[0].length : 0;
    const L = new Array(n);
    for (let r = 0; r < n; r++) { const l = new Array(cols.length); for (let c = 0; c < cols.length; c++) l[c] = cols[c][r]; L[r] = l; }
    obj._linhas = L;
    return L;
  }

  // ------------------------------------------------------------ pedaços de página
  function etiquetaTema(id, comLink) {
    const t = temaPor[id];
    if (!t) return '';
    const dentro = `${ic(t.id)} ${esc(t.nome)}`;
    return comLink
      ? `<a class="etiqueta etiqueta-tema" style="--cor:${t.cor}" href="#/tema/${t.id}">${dentro}</a>`
      : `<span class="etiqueta etiqueta-tema" style="--cor:${t.cor}">${dentro}</span>`;
  }
  const etiquetaStatus = (a) => (a.status === 'andamento' ? '<span class="etiqueta etiqueta-andamento">Em andamento</span>' : '');
  function contagemAnalise(a) {
    const p = [];
    if (a.graficos.length) p.push(plural(a.graficos.length, 'gráfico', 'gráficos'));
    if (a.tabelas.length) p.push(plural(a.tabelas.length, 'tabela', 'tabelas'));
    if (a.bases.length) p.push(plural(a.bases.length, 'base', 'bases'));
    return p.join(' · ');
  }
  function cartaoAnalise(a) {
    const t = temaPor[a.temas[0]];
    return `<a class="analise-cartao" href="#/analise/${encodeURIComponent(a.slug)}">
      <div class="analise-capa">${capa(a)}</div>
      <div class="analise-corpo">
        <div class="analise-meta"><b>${t ? esc(t.nome) : ''}</b><span>${fmtData(a.data)}</span>${etiquetaStatus(a)}</div>
        <h3>${esc(a.titulo)}</h3>
        <p>${esc(a.resumo)}</p>
      </div></a>`;
  }

  const dataCurta = (s) => String(s || '').replace(/^coletad[oa] em /, 'coleta ').slice(0, 60);
  function cartaoBase(b) {
    return `<a class="base-cartao" href="#/base/${b.nome}">
      <div class="analise-meta"><span>${esc(b.org)}</span>${b.status === 'preparo' ? '<span class="etiqueta etiqueta-preparo">Em preparação</span>' : ''}</div>
      <h3>${esc(b.titulo)}</h3>
      <p>${esc(b.descricao)}</p>
      <div class="base-rodape"><span><b>${b.linhas != null ? fmtInt.format(b.linhas) : '-'}</b> linhas</span>${b.data_dado ? `<span>Dado: <b>${esc(dataCurta(b.data_dado))}</b></span>` : ''}<span class="mono">${esc(b.nome)}</span></div>
    </a>`;
  }
  function miniaturaHtml(item, k) {
    const { a, g } = item;
    return `<figure class="miniatura">
      <button type="button" data-k="${k}" aria-label="Abrir o gráfico ${esc(g.titulo)}">${visual(a, g)}</button>
      <figcaption><b>${esc(g.titulo)}</b><a href="#/analise/${encodeURIComponent(a.slug)}">${esc(a.titulo)}</a></figcaption>
    </figure>`;
  }

  const itemLightbox = ({ a, g }) => ({
    src: vivo(g) ? '' : caminho(a, g.arq), spec: g.spec, tipo: g.tipo, titulo: g.titulo, sub: a.titulo, link: '#/analise/' + encodeURIComponent(a.slug),
  });

  // ------------------------------------------------------------ busca
  let INDICE = null;
  const PESO = { tema: 1.25, analise: 1.3, grafico: 1, resultado: 0.85, cidade: 1, base: 1.15, coluna: 0.7, fonte: 0.8 };
  const GRUPOS = [
    ['tema', 'Temas'], ['analise', 'Pesquisas'], ['grafico', 'Gráficos'], ['resultado', 'Tabelas de resultado'],
    ['cidade', 'Cidades e estados'], ['base', 'Bases de dados'], ['coluna', 'Dentro das bases'], ['fonte', 'Fontes de dados'],
  ];
  const LIMITE_GRUPO = { cidade: 5, coluna: 3 };
  function indice() {
    if (INDICE) return INDICE;
    const L = [];
    const add = (o) => { o.nt = norm(o.titulo); o.nk = norm(o.chave || ''); o.nc = o.corpo ? norm(o.corpo) : ''; L.push(o); };
    S.temas.forEach((t) => add({ tipo: 'tema', titulo: t.nome, sub: t.descricao, url: '#/tema/' + t.id, chave: (t.palavras || []).join(' '), icone: ic(t.id) }));
    S.analises.forEach((a) => {
      const nomesTemas = a.temas.map((t) => (temaPor[t] || {}).nome || '').join(' ');
      add({ tipo: 'analise', titulo: a.titulo, sub: `${fmtData(a.data)} · ${a.resumo}`, url: '#/analise/' + encodeURIComponent(a.slug),
        chave: a.slug.replace(/[_-]/g, ' ') + ' ' + nomesTemas, corpo: a.texto, icone: ic('analise') });
      a.graficos.forEach((g, i) => add({ tipo: 'grafico', titulo: g.titulo, sub: a.titulo, url: `#/analise/${encodeURIComponent(a.slug)}/g/${i}`,
        chave: (g.grupo || '') + ' ' + a.titulo + ' ' + g.arq, icone: ic('grafico') }));
      a.tabelas.forEach((t, i) => add({ tipo: 'resultado', titulo: t.titulo, sub: `${t.arq} · ${a.titulo}`, url: `#/analise/${encodeURIComponent(a.slug)}/t/${i}`,
        chave: (t.colunas || []).map((c) => c.r + ' ' + c.n).join(' ') + ' ' + a.titulo, icone: ic('resultado') }));
    });
    S.bases.forEach((b) => {
      add({ tipo: 'base', titulo: b.titulo, sub: b.descricao, url: '#/base/' + b.nome, chave: `${b.nome.replace(/_/g, ' ')} ${b.org} ${b.fonte}`, corpo: b.texto, icone: ic('base') });
      b.colunas.forEach((c) => add({ tipo: 'coluna', titulo: c.r, sub: `${c.desc || c.n} · ${b.titulo}`, url: `#/base/${b.nome}/c/${c.n}`,
        chave: c.n.replace(/_/g, ' ') + ' ' + (c.desc || ''), icone: ic('coluna') }));
    });
    S.fontes.forEach((f, i) => add({ tipo: 'fonte', titulo: f.nome, sub: f.oque, url: '#/fontes/f/' + i, chave: `${f.detalhe} ${f.oque} ${f.secao} ${f.status}`, icone: ic('fonte') }));
    if (CID) {
      const porUf = {};
      CID.linhas.forEach((l) => { const u = porUf[l[2]] || (porUf[l[2]] = { n: 0, pop: 0 }); u.n++; u.pop += l[4] || 0; });
      Object.keys(porUf).sort().forEach((uf) => {
        const nome = NOMES_UF[uf] || uf;
        add({ tipo: 'cidade', titulo: `${nome} (estado)`, sub: `${uf} · ${plural(porUf[uf].n, 'cidade', 'cidades')}`, url: '#/cidades?uf=' + uf, chave: uf, peso: porUf[uf].pop * 3, icone: ic('mundo') });
      });
      CID.linhas.forEach(([cod, nome, uf, regiao, pop]) => add({
        tipo: 'cidade', titulo: `${nome} (${uf})`, sub: `${NOMES_UF[uf] || uf} · ${regiao || ''}${pop ? ' · ' + fmtInt.format(pop) + ' habitantes' : ''}`,
        url: '#/cidade/' + cod, chave: `${NOMES_UF[uf] || ''} ${cod}`, peso: pop || 0, icone: ic('cidades'),
      }));
    }
    INDICE = L;
    return L;
  }
  const tokens = (q) => norm(q).split(' ').filter(Boolean);
  function buscar(q) {
    const toks = tokens(q);
    if (!toks.length) return [];
    const frase = toks.join(' ');
    const res = [];
    for (const e of indice()) {
      let s = 0, ok = true;
      for (const t of toks) {
        let v = 0;
        if ((' ' + e.nt).includes(' ' + t)) v = e.nt.startsWith(t) ? 12 : 9;
        else if (t.length > 2 && e.nt.includes(t)) v = 5;
        else if ((' ' + e.nk).includes(' ' + t)) v = 4;
        else if (t.length > 2 && e.nk.includes(t)) v = 2.5;
        else if (e.nc && (' ' + e.nc).includes(' ' + t)) v = 1.2;
        if (!v) { ok = false; break; }
        s += v;
      }
      if (!ok) continue;
      if (e.nt === frase) s += 12; else if (e.nt.startsWith(frase)) s += 6;
      s *= PESO[e.tipo] || 1;
      if (e.peso) s += Math.log10(e.peso + 10) * 0.9;
      res.push({ s, e });
    }
    res.sort((a, b) => b.s - a.s);
    return res.map((r) => r.e);
  }
  function agrupar(res) {
    // ordem fixa dos grupos (fica organizado), mas o grupo do melhor resultado vem primeiro
    const porTipo = new Map();
    res.forEach((e) => { if (!porTipo.has(e.tipo)) porTipo.set(e.tipo, []); porTipo.get(e.tipo).push(e); });
    const ordem = GRUPOS.map(([t]) => t).filter((t) => porTipo.has(t));
    if (res.length && res[0].tipo === 'cidade') ordem.unshift(ordem.splice(ordem.indexOf('cidade'), 1)[0]);
    return new Map(ordem.map((t) => [t, porTipo.get(t)]));
  }
  const rotuloGrupo = Object.fromEntries(GRUPOS);
  function iconeItem(e) {
    if (e.mini) return `<span class="sug-icone"><img src="${e.mini}" alt="" loading="lazy"></span>`;
    return `<span class="sug-icone">${e.icone || '•'}</span>`;
  }
  function htmlSugestoes(q, res) {
    const toks = tokens(q);
    const qq = encodeURIComponent(q);
    if (!res.length) {
      return `<div class="sug-vazio">Nada encontrado para “${esc(q)}”. Tente outra palavra, ou escolha um tema:</div>
        <div class="sug-chips">${S.temas.map((t) => `<a class="chip" href="#/tema/${t.id}">${ic(t.id)} ${esc(t.nome)}</a>`).join('')}</div>`;
    }
    let html = '';
    agrupar(res).forEach((itens, tipo) => {
      const lim = LIMITE_GRUPO[tipo] || 4;
      html += `<div class="sug-grupo"><div class="sug-cab"><span>${rotuloGrupo[tipo]}</span>${itens.length > lim ? `<a href="#/busca?q=${qq}&tipo=${tipo}">ver os ${itens.length}</a>` : ''}</div>`;
      itens.slice(0, lim).forEach((e) => {
        html += `<a class="sug-item" href="${e.url}">${iconeItem(e)}<span class="sug-texto"><span class="sug-titulo">${realce(e.titulo, toks)}</span><span class="sug-sub">${esc(e.sub || '')}</span></span></a>`;
      });
      html += '</div>';
    });
    return html + `<a class="sug-rodape" href="#/busca?q=${qq}">Ver todos os ${fmtInt.format(res.length)} resultados para “${esc(q)}” →</a>`;
  }
  function exemplosDeBusca() {
    const ex = [];
    if (CID && CID.linhas.length) {
      const maior = CID.linhas.reduce((m, l) => ((l[4] || 0) > (m[4] || 0) ? l : m), CID.linhas[0]);
      ex.push(maior[1]);
    }
    const palavras = ['homicídios', 'casamento', 'imóvel', 'renda', 'impostos', 'aposentadoria'];
    palavras.forEach((p) => { if (ex.length < 6 && buscar(p).length) ex.push(p); });
    return ex;
  }
  function sugestoesVazias() {
    const recentes = S.analises.slice(0, 3);
    return `<div class="sug-grupo"><div class="sug-cab"><span>Temas</span></div><div class="sug-chips">${S.temas.map((t) => `<a class="chip" href="#/tema/${t.id}">${ic(t.id)} ${esc(t.nome)}</a>`).join('')}</div></div>
      <div class="sug-grupo"><div class="sug-cab"><span>Análises mais recentes</span></div>${recentes.map((a) => `<a class="sug-item" href="#/analise/${encodeURIComponent(a.slug)}">${iconeItem({ icone: ic('analise') })}<span class="sug-texto"><span class="sug-titulo">${esc(a.titulo)}</span><span class="sug-sub">${fmtData(a.data)} · ${esc(a.resumo)}</span></span></a>`).join('')}</div>
      <div class="sug-grupo"><div class="sug-cab"><span>Experimente buscar</span></div><div class="sug-chips">${exemplosDeBusca().map((p) => `<button type="button" class="chip" data-q="${esc(p)}">${esc(p)}</button>`).join('')}</div></div>`;
  }
  const CAIXAS = [];
  function ligarBusca(caixa) {
    const input = $('input', caixa), painel = $('.sugestoes', caixa);
    let ativo = -1;
    const itens = () => $$('.sug-item', painel);
    function mostrar() {
      const q = input.value.trim();
      painel.innerHTML = q ? htmlSugestoes(q, buscar(q)) : sugestoesVazias();
      ativo = -1;
      painel.hidden = false;
    }
    function mover(d) {
      const L = itens();
      if (!L.length) return;
      if (ativo >= 0) L[ativo].classList.remove('ativo');
      ativo = (ativo + d + L.length) % L.length;
      L[ativo].classList.add('ativo');
      L[ativo].scrollIntoView({ block: 'nearest' });
    }
    input.addEventListener('input', debounce(mostrar, 70));
    input.addEventListener('focus', mostrar);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (painel.hidden) mostrar(); mover(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); mover(-1); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        const L = itens();
        if (ativo >= 0 && L[ativo]) { location.hash = L[ativo].getAttribute('href'); }
        else if (input.value.trim()) location.hash = '#/busca?q=' + encodeURIComponent(input.value.trim());
        painel.hidden = true;
        input.blur();
      } else if (e.key === 'Escape') { painel.hidden = true; input.blur(); }
    });
    painel.addEventListener('mousedown', (e) => { if (!e.target.closest('a')) e.preventDefault(); });
    painel.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-q]');
      if (chip) { input.value = chip.dataset.q; mostrar(); input.focus(); return; }
      if (e.target.closest('a')) { painel.hidden = true; input.blur(); }
    });
    for (let i = CAIXAS.length - 1; i >= 0; i--) if (!document.body.contains(CAIXAS[i].caixa)) CAIXAS.splice(i, 1);
    CAIXAS.push({ caixa, input, painel });
  }
  document.addEventListener('click', (e) => { CAIXAS.forEach((c) => { if (!c.caixa.contains(e.target)) c.painel.hidden = true; }); });
  function fecharSugestoes() { CAIXAS.forEach((c) => { c.painel.hidden = true; }); }
  function caixaBusca(id, grande, placeholder) {
    return `<div class="busca ${grande ? 'busca-grande' : ''}" id="${id}">
      <svg class="busca-lupa" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input type="search" placeholder="${esc(placeholder)}" aria-label="Buscar" autocomplete="off">
      <div class="sugestoes" role="listbox" hidden></div></div>`;
  }

  // ------------------------------------------------------------ lightbox
  let LB = null;
  function abrirLightbox(itens, i, aoFechar) {
    if (!itens.length) return;
    LB = { itens, i: Math.max(0, Math.min(i, itens.length - 1)), aoFechar };
    desenharLB();
    lb.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function desenharLB() {
    const it = LB.itens[LB.i];
    const varios = LB.itens.length > 1;
    lb.innerHTML = `<div class="lb-barra">
        <div class="lb-legenda"><b>${esc(it.titulo)}</b>${it.link ? `<a href="${it.link}">${esc(it.sub || '')}</a>` : `<span>${esc(it.sub || '')}</span>`}</div>
        ${varios ? `<span class="lb-conta">${LB.i + 1} de ${LB.itens.length}</span>` : ''}
        ${it.src ? `<a class="lb-botao" href="${it.src}" target="_blank" rel="noopener">Abrir original</a>` : ''}
        <button type="button" class="lb-botao" data-lb="fechar">Fechar</button>
      </div>
      <div class="lb-palco">${it.spec ? '<div class="lb-cartao"><div class="lb-vivo"></div></div>' : it.tipo === 'html' ? `<iframe src="${it.src}" title="${esc(it.titulo)}"></iframe>` : `<img src="${it.src}" alt="${esc(it.titulo)}" title="Clique para ampliar">`}</div>
      ${varios ? '<button type="button" class="lb-seta lb-ant" data-lb="ant" aria-label="Anterior">‹</button><button type="button" class="lb-seta lb-prox" data-lb="prox" aria-label="Próximo">›</button>' : ''}`;
    if (it.spec) Graficos.montar($('.lb-vivo', lb), it.spec, { alto: Math.min(window.innerHeight * 0.68, 760) });
  }
  function passo(d) { if (!LB) return; LB.i = (LB.i + d + LB.itens.length) % LB.itens.length; desenharLB(); }
  function fecharLightbox(silencioso) {
    if (lb.hidden) return;
    lb.hidden = true;
    lb.innerHTML = '';
    document.body.style.overflow = '';
    const f = LB && LB.aoFechar;
    LB = null;
    if (!silencioso && f) f();
  }
  lb.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lb]');
    if (b) { const acao = b.dataset.lb; if (acao === 'fechar') fecharLightbox(); else passo(acao === 'ant' ? -1 : 1); return; }
    if (e.target.tagName === 'IMG') { e.target.parentElement.classList.toggle('zoom'); return; }
    if (e.target.classList.contains('lb-palco')) fecharLightbox();
  });
  let toqueX = null;
  lb.addEventListener('touchstart', (e) => { toqueX = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  lb.addEventListener('touchend', (e) => {
    if (toqueX == null || $('.lb-palco.zoom', lb) || $('.lb-vivo', lb)) return;
    const dx = e.changedTouches[0].clientX - toqueX;
    if (Math.abs(dx) > 60) passo(dx < 0 ? 1 : -1);
    toqueX = null;
  });
  document.addEventListener('keydown', (e) => {
    if (lb.hidden || (e.key !== 'Escape' && e.target.tagName === 'INPUT')) return;
    if (e.key === 'Escape') fecharLightbox();
    else if (e.key === 'ArrowLeft') passo(-1);
    else if (e.key === 'ArrowRight') passo(1);
  });

  // ------------------------------------------------------------ tabela interativa
  function tabelaInterativa(alvo, cfg) {
    const cols = cfg.colunas;
    const linhas = cfg.linhas;
    const st = { q: '', ordem: null, dir: 1, pag: 0, filtros: {} };
    const porPagina = cfg.porPagina || 25;
    const distintos = cols.map((c, i) => {
      const m = new Map();
      for (const l of linhas) {
        const v = l[i];
        if (v == null || v === '') continue;
        m.set(v, (m.get(v) || 0) + 1);
        if (m.size > 60) return null;
      }
      return m;
    });
    const filtraveis = cols.map((c, i) => i)
      .filter((i) => distintos[i] && distintos[i].size >= 2 && (cols[i].t === 'txt' || /(^|_)ano$|^ano/.test(cols[i].n)) && !(cfg.links && cfg.links[i]))
      .slice(0, 4);
    const selects = filtraveis.map((i) => {
      const vals = Array.from(distintos[i].keys()).sort((a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'pt-BR')));
      return `<select data-f="${i}" aria-label="Filtrar ${esc(cols[i].r)}"><option value="">${esc(cols[i].r)}: todos</option>${vals.map((v) => `<option value="${esc(v)}">${esc(fmtNum(v, cols[i].n))}</option>`).join('')}</select>`;
    }).join('');
    alvo.innerHTML = `<div class="ti">
      <div class="ti-barra"><input type="search" placeholder="Filtrar nesta tabela…" aria-label="Filtrar tabela">${selects}
        <span class="ti-conta"></span><button type="button" class="botao" data-baixar>Baixar CSV</button></div>
      <div class="ti-rolo"><table><thead></thead><tbody></tbody></table></div>
      <div class="ti-paginas"></div></div>`;
    const thead = $('thead', alvo), tbody = $('tbody', alvo), conta = $('.ti-conta', alvo), pags = $('.ti-paginas', alvo);
    let cache = null;
    function filtradas() {
      if (cache) return cache;
      let L = linhas;
      const fs = Object.entries(st.filtros).filter(([, v]) => v !== '');
      if (fs.length) L = L.filter((l) => fs.every(([i, v]) => String(l[i]) === v));
      const toks = tokens(st.q);
      if (toks.length) {
        L = L.filter((l) => {
          if (l.__n == null) Object.defineProperty(l, '__n', { value: ' ' + norm(l.join(' ')), enumerable: false });
          return toks.every((t) => l.__n.includes(t));
        });
      }
      if (st.ordem != null) {
        const i = st.ordem, d = st.dir;
        L = L.slice().sort((a, b) => {
          const x = a[i], y = b[i];
          if (x == null || x === '') return 1;
          if (y == null || y === '') return -1;
          if (typeof x === 'number' && typeof y === 'number') return (x - y) * d;
          return String(x).localeCompare(String(y), 'pt-BR', { numeric: true }) * d;
        });
      }
      cache = L;
      return L;
    }
    function celula(l, c, i) {
      const v = l[i];
      if (v == null || v === '') return '<td class="vazio-cel">-</td>';
      const txt = c.t === 'num' ? fmtNum(v, c.n) : String(v);
      const dentro = cfg.links && cfg.links[i] ? `<a href="${cfg.links[i](l)}">${esc(txt)}</a>` : esc(txt);
      return `<td class="${c.t === 'num' ? 'num' : ''}"${txt.length > 40 ? ` title="${esc(txt)}"` : ''}>${dentro}</td>`;
    }
    function desenhar() {
      const L = filtradas();
      const total = L.length;
      const nPag = Math.max(1, Math.ceil(total / porPagina));
      st.pag = Math.min(st.pag, nPag - 1);
      thead.innerHTML = '<tr>' + cols.map((c, i) => {
        const seta = st.ordem === i ? `<span class="seta">${st.dir > 0 ? ' ▲' : ' ▼'}</span>` : '';
        const tecnico = c.r && c.r !== c.n ? `<small>${esc(c.n)}</small>` : '';
        return `<th class="${c.t === 'num' ? 'num' : ''}" data-o="${i}" title="${esc(c.d || 'Clique para ordenar')}">${esc(c.r || c.n)}${seta}${tecnico}</th>`;
      }).join('') + '</tr>';
      const pedaco = L.slice(st.pag * porPagina, (st.pag + 1) * porPagina);
      tbody.innerHTML = pedaco.length
        ? pedaco.map((l) => '<tr>' + cols.map((c, i) => celula(l, c, i)).join('') + '</tr>').join('')
        : `<tr><td colspan="${cols.length}" class="vazio-cel" style="text-align:center;padding:20px">Nenhuma linha com esse filtro.</td></tr>`;
      conta.textContent = total === linhas.length ? plural(total, 'linha', 'linhas') : `${fmtInt.format(total)} de ${plural(linhas.length, 'linha', 'linhas')}`;
      pags.innerHTML = nPag > 1
        ? `<span>Página ${st.pag + 1} de ${fmtInt.format(nPag)}</span><button type="button" data-p="-1" ${st.pag === 0 ? 'disabled' : ''}>‹ Anterior</button><button type="button" data-p="1" ${st.pag >= nPag - 1 ? 'disabled' : ''}>Próxima ›</button>`
        : '';
      pags.hidden = nPag <= 1;
    }
    const mudou = () => { cache = null; st.pag = 0; desenhar(); };
    $('input', alvo).addEventListener('input', debounce((e) => { st.q = e.target.value; mudou(); }, 180));
    $$('select', alvo).forEach((s) => s.addEventListener('change', () => { st.filtros[s.dataset.f] = s.value; mudou(); }));
    thead.addEventListener('click', (e) => {
      const th = e.target.closest('th');
      if (!th) return;
      const i = +th.dataset.o;
      if (st.ordem === i) { if (st.dir === 1) st.dir = -1; else { st.ordem = null; st.dir = 1; } } else { st.ordem = i; st.dir = cols[i].t === 'num' ? -1 : 1; }
      cache = null;
      desenhar();
    });
    pags.addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b) { st.pag += +b.dataset.p; desenhar(); $('.ti-rolo', alvo).scrollTop = 0; } });
    $('[data-baixar]', alvo).addEventListener('click', () => {
      const L = filtradas();
      const campo = (v) => { if (v == null) return ''; const s = String(v); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const texto = [cols.map((c) => campo(c.n)).join(',')].concat(L.map((l) => l.map(campo).join(','))).join('\n');
      const blob = new Blob(['\ufeff' + texto], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (cfg.nomeArquivo || 'dados') + '.csv';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    });
    desenhar();
  }

  // ------------------------------------------------------------ gráfico de linha (página da cidade)
  function graficoLinha(el, pontos, nomeY, fonte) {
    pontos = pontos.filter((p) => p[1] != null && !isNaN(p[1]) && p[0] != null);
    el.innerHTML = '';
    if (pontos.length < 2) return;
    const grande = Math.max(...pontos.map((p) => Math.abs(p[1]))) >= 1e6;
    const caixa = el.appendChild(document.createElement('div'));
    Graficos.montar(caixa, { id: norm(nomeY).replace(/ /g, '_') || 'grafico', tipo: 'linhas', titulo: nomeY, x: pontos.map((p) => p[0]), linhas: [{ nome: nomeY, v: pontos.map((p) => p[1]) }], formato: grande ? { curto: true } : {}, fonte }, {});
  }

  // ------------------------------------------------------------ páginas
  function paginaInicio() {
    titulo('');
    const nLinhas = S.bases.reduce((s, b) => s + (b.linhas || 0), 0);
    const estrela = TODOS_GRAFICOS.find(({ g }) => vivo(g) && g.spec.calc === 'renda') || TODOS_GRAFICOS.find(({ g }) => vivo(g));
    const fatos = S.analises.filter((a) => a.destaque).slice(0, 12);
    main.innerHTML = `
      <section class="heroi">
        <div class="heroi-texto">
          <h1>A realidade em números, não em impressão</h1>
          <p class="lead">${plural(S.analises.length, 'pesquisa', 'pesquisas')} sobre o Brasil e o mundo, com a resposta curta primeiro e a fonte de cada número. Busque um assunto, uma cidade ou um dado.</p>
          ${caixaBusca('busca-inicio', true, 'O que você quer saber?')}
          <div class="experimente">${exemplosDeBusca().map((p) => `<button type="button" class="chip" data-ex="${esc(p)}">${esc(p)}</button>`).join('')}</div>
        </div>
        ${estrela ? `<div class="heroi-vivo"><div id="estrela"></div><a class="seguir" href="#/analise/${encodeURIComponent(estrela.a.slug)}">Ler a pesquisa completa</a></div>` : ''}
      </section>
      ${fatos.length ? `<div class="secao-cab"><h2>Números que mudam a ideia que se tem</h2></div>
      <div class="fatos-grade">${fatos.map((a) => `<a class="fato-cartao" href="#/analise/${encodeURIComponent(a.slug)}"><b>${esc(a.destaque.numero)}</b><span>${esc(a.destaque.texto)}</span></a>`).join('')}</div>` : ''}
      <div class="secao-cab"><h2>Pesquisas</h2><a href="#/analises">Ver todas as ${S.analises.length}</a></div>
      <div class="chips" id="filtro-tema"><button type="button" class="chip ativo" data-t="">Mais recentes</button>${S.temas.filter((t) => S.analises.some((a) => a.temas.includes(t.id))).map((t) => `<button type="button" class="chip" data-t="${t.id}">${esc(t.nome)}</button>`).join('')}</div>
      <div class="grade-analises" id="lista-inicio"></div>
      <div class="secao-cab"><h2>Para consultar você mesmo</h2></div>
      <div class="portas">
        ${CID ? `<a class="porta" href="#/cidades">${ic('cidades')}<b>Sua cidade</b><span>População, PIB, renda e mortes de cada uma das ${fmtInt.format(CID.linhas.length)} cidades, ano a ano.</span></a>` : ''}
        <a class="porta" href="#/graficos">${ic('grafico')}<b>Todos os gráficos</b><span>${TODOS_GRAFICOS.length} gráficos para tocar, ampliar, ver em tabela e baixar.</span></a>
        <a class="porta" href="#/bases">${ic('base')}<b>Bases de dados</b><span>${S.bases.length} bases com ${fmtQtd(nLinhas)}${nLinhas >= 1e6 ? ' de' : ''} linhas, para filtrar e baixar.</span></a>
        <a class="porta" href="#/fontes">${ic('fonte')}<b>De onde vêm os números</b><span>${S.fontes.length} fontes mapeadas, com o endereço de cada uma.</span></a>
      </div>`;
    const caixa = $('#busca-inicio');
    ligarBusca(caixa);
    $$('[data-ex]').forEach((b) => b.addEventListener('click', () => { const i = $('input', caixa); i.value = b.dataset.ex; i.focus(); i.dispatchEvent(new Event('input')); }));
    if (estrela) Graficos.montar($('#estrela'), estrela.g.spec, {});
    const lista = (t) => { $('#lista-inicio').innerHTML = S.analises.filter((a) => (t ? a.temas.includes(t) : a.status !== 'andamento')).slice(0, 9).map(cartaoAnalise).join(''); };
    $('#filtro-tema').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; $$('#filtro-tema .chip').forEach((x) => x.classList.toggle('ativo', x === b)); lista(b.dataset.t); });
    lista('');
  }

  function chipsTemas(ativo, base) {
    return `<div class="chips"><a class="chip ${!ativo ? 'ativo' : ''}" href="${base}">Todos</a>${S.temas.map((t) => `<a class="chip ${ativo === t.id ? 'ativo' : ''}" href="${base}?tema=${t.id}">${ic(t.id)} ${esc(t.nome)}</a>`).join('')}</div>`;
  }

  function paginaAnalises(params) {
    titulo('Pesquisas');
    const tema = params.get('tema') || '';
    main.innerHTML = `<h1>Pesquisas</h1>
      <p class="lead">Cada uma responde uma pergunta: a resposta curta vem primeiro, depois os gráficos, a explicação e as fontes.</p>
      ${chipsTemas(tema, '#/analises')}
      <div class="filtros"><input class="filtro-texto" type="search" placeholder="Filtrar análises por palavra…" aria-label="Filtrar análises"></div>
      <div class="grade-analises" id="lista"></div>`;
    const desenhar = (q) => {
      const toks = tokens(q);
      const L = S.analises.filter((a) => (!tema || a.temas.includes(tema)) && toks.every((t) => norm(a.titulo + ' ' + a.texto + ' ' + a.slug).includes(t)));
      $('#lista').innerHTML = L.length ? L.map(cartaoAnalise).join('') : '<div class="vazio">Nenhuma análise com esse filtro.</div>';
    };
    $('.filtro-texto').addEventListener('input', debounce((e) => desenhar(e.target.value), 120));
    desenhar('');
  }

  function paginaAnalise(slug) {
    const a = analisePor[slug];
    if (!a) return pagina404();
    titulo(a.titulo);
    const ordem = ordemGraficos(a);
    const itens = ordem.map((i) => itemLightbox({ a, g: a.graficos[i] }));
    const vivos = a.graficos.some(vivo);
    const figura = (i) => {
      const gr = a.graficos[i];
      if (vivo(gr)) return `<div class="vivo" data-vivo="${i}"></div>`;
      const src = caminho(a, gr.arq);
      return gr.tipo === 'html'
        ? `<figure class="figura" id="g-${i}"><iframe loading="lazy" src="${src}" title="${esc(gr.titulo)}"></iframe><figcaption><b>${esc(gr.titulo)}</b><a href="${src}" target="_blank" rel="noopener">Abrir em tela cheia</a></figcaption></figure>`
        : `<figure class="figura" id="g-${i}"><button type="button" data-g="${i}" aria-label="Ampliar ${esc(gr.titulo)}"><img loading="lazy" src="${src}" alt="${esc(gr.titulo)}"${gr.w ? ` width="${gr.w}" height="${gr.h}"` : ''}></button><figcaption><b>${esc(gr.titulo)}</b></figcaption></figure>`;
    };
    let corpo = '';
    if (a.resposta_html) corpo += `<section id="s-resposta" class="resposta"><h2>Resposta curta</h2>${a.resposta_html}</section>`;
    else if (a.status === 'andamento') corpo += '<div class="aviso">Esta pesquisa ainda está em andamento: tem a pergunta, mas ainda não tem conclusão.</div>';
    const soltos = vivos ? a.soltos : ordem;
    if (soltos.length) corpo += `<section>${soltos.map(figura).join('')}</section>`;
    if (a.conclusao_html) corpo += `<section class="texto" id="s-texto">${a.conclusao_html}</section>`;
    (a.notas || []).forEach((n) => { corpo += `<section class="texto"><h2>${esc(n.titulo)}</h2>${n.html}</section>`; });
    let dados = '';
    a.tabelas.forEach((t, i) => {
      dados += `<details class="dobra" id="t-${i}"><summary>${esc(t.titulo)}</summary><div class="dobra-corpo">
        ${t.linhas ? `<div data-tabela="${i}"></div>` : `<p><a class="botao" href="${caminho(a, t.arq)}" download>Baixar ${esc(t.arq)}</a> <span class="cinza pequeno">(arquivo grande, não cabe na página)</span></p>`}</div></details>`;
    });
    if (a.pergunta_html) dados += `<details class="dobra"><summary>A pergunta que deu origem à pesquisa</summary><div class="dobra-corpo texto">${a.pergunta_html}</div></details>`;
    a.consultas.forEach((c) => { dados += `<details class="dobra"><summary>Consulta usada (${esc(c.arq)})</summary><div class="dobra-corpo"><pre><code>${esc(c.sql)}</code></pre></div></details>`; });
    const arquivos = [];
    if (a.pagina) arquivos.push(`<li><a class="botao" href="${caminho(a, a.pagina)}" target="_blank" rel="noopener">Página original</a></li>`);
    a.arquivos.forEach((f) => arquivos.push(`<li><a class="botao" href="${caminho(a, f.arq)}" target="_blank" rel="noopener">${esc(f.titulo)}</a></li>`));
    if (arquivos.length) dados += `<ul class="lista-arquivos">${arquivos.join('')}</ul>`;
    if (dados) corpo += `<section id="s-dados"><h2>Números e método</h2>${dados}</section>`;
    const bases = a.bases.map((n) => basePor[n]).filter(Boolean);
    if (bases.length) corpo += `<section id="s-bases"><h2>Bases usadas</h2><ul class="lista-bases">${bases.map((b) => `<li><a href="#/base/${b.nome}">${esc(b.titulo)}</a><span>${esc(b.org)}${b.data_dado ? '. Dado: ' + esc(dataCurta(b.data_dado)) : ''}</span></li>`).join('')}</ul></section>`;
    const irmas = S.analises.filter((x) => x !== a && x.status !== 'andamento' && x.temas.some((t) => a.temas.includes(t))).slice(0, 3);
    main.innerHTML = `<p class="migalhas"><a href="#/analises">Pesquisas</a>${a.temas.map((t) => ` / <a href="#/tema/${t}">${esc((temaPor[t] || {}).nome || '')}</a>`).join('')}</p>
      <header class="pagina-cab"><h1>${esc(a.titulo)}</h1><div class="meta-linha">${a.data ? `<span>${fmtData(a.data)}</span>` : ''}${etiquetaStatus(a)}</div></header>
      <div class="leitura"><article>${corpo}</article><aside class="indice"><nav aria-label="Nesta página"><b>Nesta página</b></nav></aside></div>
      ${irmas.length ? `<div class="secao-cab"><h2>No mesmo tema</h2></div><div class="grade-analises">${irmas.map(cartaoAnalise).join('')}</div>` : ''}`;
    $$('article [data-vivo]').forEach((el) => {
      const i = +el.dataset.vivo;
      el.id = 'g-' + i;
      Graficos.montar(el, a.graficos[i].spec, { ampliar: () => abrirLightbox(itens, ordem.indexOf(i)) });
    });
    const indiceEl = $('.indice nav');
    $$('article > section > h2, article .texto > h2, article .texto > h3').forEach((h, k) => {
      const alvo = h.closest('section[id]');
      if (!h.id) h.id = 'h-' + k;
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = h.textContent;
      b.addEventListener('click', () => (alvo && alvo.querySelector('h2') === h && alvo.id !== 's-texto' ? alvo : h).scrollIntoView({ behavior: 'smooth', block: 'start' }));
      indiceEl.appendChild(b);
    });
    $$('details.dobra', main).forEach((d) => d.addEventListener('toggle', () => {
      const el = $('[data-tabela]', d);
      if (!d.open || !el || el.dataset.feito) return;
      el.dataset.feito = '1';
      const t = a.tabelas[+el.dataset.tabela];
      tabelaInterativa(el, { colunas: t.colunas, linhas: t.linhas, nomeArquivo: t.arq.replace(/\.csv$/i, ''), porPagina: 20 });
    }));
    $$('[data-g]').forEach((b) => b.addEventListener('click', () => abrirLightbox(itens, ordem.indexOf(+b.dataset.g))));
  }

  function ligarSaltos() {
    $$('[data-salto]').forEach((b) => b.addEventListener('click', () => { const el = document.getElementById(b.dataset.salto); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  }

  function paginaGraficos(params) {
    titulo('Gráficos');
    const tema = params.get('tema') || '';
    main.innerHTML = `<h1>Gráficos</h1>
      <p class="lead">Os ${TODOS_GRAFICOS.length} gráficos das pesquisas. Abra um para tocar nos valores, ver a tabela ou baixar, e use as setas para passar ao próximo.</p>
      ${chipsTemas(tema, '#/graficos')}
      <div class="filtros"><input class="filtro-texto" type="search" placeholder="Filtrar gráficos por palavra…" aria-label="Filtrar gráficos"></div>
      <div id="galerias"></div>`;
    let visiveis = [];
    const desenhar = (q) => {
      const toks = tokens(q);
      visiveis = TODOS_GRAFICOS.filter(({ a, g }) => (!tema || a.temas.includes(tema)) && toks.every((t) => norm(`${g.titulo} ${g.grupo || ''} ${a.titulo}`).includes(t)));
      let html = '', atual = null, k = 0;
      visiveis.forEach((it) => {
        if (it.a !== atual) {
          if (atual) html += '</div>';
          atual = it.a;
          html += `<div class="galeria-cab"><h2>${esc(it.a.titulo)}</h2><span class="cinza pequeno">${fmtData(it.a.data)}</span><a href="#/analise/${encodeURIComponent(it.a.slug)}">ler a pesquisa</a></div><div class="galeria">`;
        }
        html += miniaturaHtml(it, k++);
      });
      if (atual) html += '</div>';
      $('#galerias').innerHTML = html || '<div class="vazio">Nenhum gráfico com esse filtro.</div>';
    };
    $('#galerias').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) abrirLightbox(visiveis.map(itemLightbox), +b.dataset.k); });
    $('.filtro-texto').addEventListener('input', debounce((e) => desenhar(e.target.value), 120));
    desenhar('');
  }

  function paginaBases(params) {
    titulo('Bases de dados');
    const tema = params.get('tema') || '';
    const total = S.bases.reduce((s, b) => s + (b.linhas || 0), 0);
    main.innerHTML = `<h1>Bases de dados</h1>
      <p class="lead">${plural(S.bases.length, 'base', 'bases')} com ${fmtQtd(total)}${total >= 1e6 ? ' de' : ''} linhas. Cada uma tem o que é, de onde veio, a data do dado, as colunas e os dados para consultar e baixar.</p>
      ${chipsTemas(tema, '#/bases')}
      <div class="filtros"><input class="filtro-texto" type="search" placeholder="Filtrar bases por palavra…" aria-label="Filtrar bases"></div>
      <div id="lista"></div>
      ${S.chaves_html || S.relacoes_html ? `<h2 id="ligacoes">Como as bases se ligam</h2>
        <p class="cinza">As bases conversam entre si por colunas iguais (as chaves). É assim que dá para cruzar, por exemplo, população com PIB de cada cidade.</p>
        ${S.relacoes_html ? `<details class="dobra" open><summary>O que cruza com o quê</summary><div class="dobra-corpo texto">${S.relacoes_html}</div></details>` : ''}
        ${S.chaves_html ? `<details class="dobra"><summary>Chaves de ligação (formato de cada uma)</summary><div class="dobra-corpo texto">${S.chaves_html}</div></details>` : ''}` : ''}`;
    const desenhar = (q) => {
      const toks = tokens(q);
      const L = S.bases.filter((b) => (!tema || b.temas.includes(tema)) && toks.every((t) => norm(`${b.nome} ${b.titulo} ${b.descricao} ${b.org} ${b.fonte} ${b.colunas.map((c) => c.n + ' ' + c.r).join(' ')}`).includes(t)));
      const orgs = new Map();
      L.forEach((b) => { if (!orgs.has(b.org)) orgs.set(b.org, []); orgs.get(b.org).push(b); });
      let html = '';
      Array.from(orgs.keys()).sort((x, y) => orgs.get(y).length - orgs.get(x).length).forEach((org) => {
        html += `<h2>${esc(org)} <span class="cinza pequeno">${plural(orgs.get(org).length, 'base', 'bases')}</span></h2><div class="grade-bases">${orgs.get(org).map(cartaoBase).join('')}</div>`;
      });
      $('#lista').innerHTML = html || '<div class="vazio">Nenhuma base com esse filtro.</div>';
    };
    $('.filtro-texto').addEventListener('input', debounce((e) => desenhar(e.target.value), 120));
    desenhar('');
  }

  function faixaColuna(c) {
    if (c.valores && c.valores.length) {
      return `<div class="valores">${c.valores.slice(0, 12).map(([v, n]) => `<span title="${fmtInt.format(n)} linhas">${esc(fmtNum(v, c.n))}</span>`).join('')}${c.distintos > 12 ? '<span>…</span>' : ''}</div>`;
    }
    if (c.min != null && c.max != null) {
      const f = (v) => { const n = c.tipo === 'número' ? Number(v) : NaN; return isNaN(n) ? String(v) : fmtNum(n, c.n); };
      return c.min === c.max ? esc(f(c.min)) : `de ${esc(f(c.min))} a ${esc(f(c.max))}`;
    }
    return '';
  }

  function paginaBase(nome) {
    const b = basePor[nome];
    if (!b) return pagina404();
    titulo(b.titulo);
    const saltos = [];
    let html = `<p class="migalhas"><a href="#/bases">Bases de dados</a> › ${esc(b.org)}</p>
      <header class="pagina-cab"><h1>${esc(b.titulo)}</h1>
      <div class="meta-linha"><span class="mono">${esc(b.nome)}</span>${b.status === 'preparo' ? '<span class="etiqueta etiqueta-preparo">Em preparação</span>' : ''}${b.temas.map((t) => etiquetaTema(t, true)).join('')}</div></header>
      ${b.descricao ? `<p class="lead" style="margin-top:12px">${esc(b.descricao)}</p>` : ''}
      <div class="fatos">
        <div class="fato"><small>Linhas</small><div class="grande">${b.linhas != null ? fmtInt.format(b.linhas) : '-'}</div></div>
        <div class="fato"><small>Data do dado</small><div>${esc(b.data_dado || '-')}</div></div>
        <div class="fato"><small>Fonte</small><div>${esc(b.fonte || b.org)}</div></div>
        <div class="fato"><small>Liga com outras bases por</small><div>${esc(b.chaves || '-')}</div></div>
        ${b.atualizacao ? `<div class="fato"><small>Atualização</small><div>${esc(b.atualizacao)}</div></div>` : ''}
      </div>`;
    if (b.status === 'preparo') html += '<div class="aviso">Esta base ainda está sendo montada: já tem ficha, mas ainda não entrou no banco. Os dados aparecem aqui quando ficar pronta.</div>';
    let corpo = '';
    if (b.colunas.length) {
      saltos.push(['s-colunas', `Colunas (${b.colunas.length})`]);
      corpo += `<section id="s-colunas"><h2>Colunas</h2><div class="rolo-x"><table class="tabela-simples colunas-lista"><thead><tr><th>Coluna</th><th>Tipo</th><th>O que é</th><th>Valores</th><th>Vazios</th></tr></thead><tbody>${b.colunas.map((c) => `
        <tr id="c-${esc(c.n)}"><td><b>${esc(c.r)}</b><br><span class="mono">${esc(c.n)}</span></td><td>${esc(c.tipo)}</td><td>${esc(c.desc || '')}</td><td>${faixaColuna(c)}</td><td>${c.nulos ? fmtDec1.format(c.nulos) + '%' : '-'}</td></tr>`).join('')}</tbody></table></div></section>`;
    }
    if (b.explorar) {
      saltos.push(['s-dados', 'Ver os dados']);
      corpo += `<section id="s-dados"><h2>Ver os dados</h2>
        ${b.explorar.completa
          ? `<p class="cinza">A base inteira está aqui (${plural(b.linhas, 'linha', 'linhas')}). Filtre, ordene clicando no título da coluna e baixe o resultado.</p>`
          : `<div class="aviso">Esta base tem ${fmtInt.format(b.linhas)} linhas, grande demais para o site. Aqui aparece uma amostra de ${fmtInt.format(b.explorar.linhas)} linhas, para conhecer o formato.${b.colunas.some((c) => c.n === 'cod_municipio_ibge') && CID ? ' Os números completos de cada cidade estão na <a href="#/cidades">página da cidade</a>.' : ' Para perguntas sobre a base inteira, peça uma análise.'}</div>`}
        ${b.fixas.length ? `<p class="cinza pequeno">Igual em todas as linhas: ${b.fixas.map((f) => `${esc(f.r)} = <b>${esc(f.valor)}</b>`).join(' · ')}</p>` : ''}
        <div id="explorador"><p class="carregando">Carregando os dados…</p></div></section>`;
    }
    if (b.ficha_html) {
      saltos.push(['s-ficha', 'Ficha completa']);
      corpo += `<section id="s-ficha"><h2>Ficha completa</h2><div class="texto">${b.ficha_html}</div></section>`;
    }
    if (b.relacoes.length) {
      saltos.push(['s-liga', 'Liga com']);
      corpo += `<section id="s-liga"><h2>Liga com</h2><ul class="relacoes">${b.relacoes.map((r) => {
        const outra = r.a.includes(b.nome) ? r.b : r.a;
        return `<li><b>${ligarNomes(outra)}</b> pela chave <span class="mono">${esc(r.chave)}</span>${r.obs ? `<div class="cinza pequeno">${esc(r.obs)}</div>` : ''}</li>`;
      }).join('')}</ul></section>`;
    }
    const analises = (b.analises || []).map((s) => analisePor[s]).filter(Boolean);
    if (analises.length) {
      saltos.push(['s-analises', `Análises (${analises.length})`]);
      corpo += `<section id="s-analises"><h2>Análises que usam esta base</h2><div class="grade-analises">${analises.map(cartaoAnalise).join('')}</div></section>`;
    }
    if (saltos.length > 2) html += `<nav class="saltos" aria-label="Partes da base">${saltos.map(([id, r]) => `<button type="button" class="chip" data-salto="${id}">${esc(r)}</button>`).join('')}</nav>`;
    main.innerHTML = html + corpo;
    ligarSaltos();
    if (b.explorar) {
      const rotaPedida = location.hash;
      carregar(b.explorar.arquivo).then((obj) => {
        const el = $('#explorador');
        if (!el || !location.hash.startsWith(rotaPedida.split('/c/')[0])) return;
        const cols = obj.colunas.map((c) => Object.assign({}, c, { d: c.d }));
        const links = {};
        const iCod = cols.findIndex((c) => c.n === 'cod_municipio_ibge');
        const iNome = cols.findIndex((c) => c.n === 'nome_municipio');
        if (CID && iCod >= 0) { const alvo = iNome >= 0 ? iNome : iCod; links[alvo] = (l) => '#/cidade/' + l[iCod]; }
        tabelaInterativa(el, { colunas: cols, linhas: linhasDe(obj), nomeArquivo: b.nome + (obj.completa ? '' : '_amostra'), links });
      }).catch(() => { const el = $('#explorador'); if (el) el.innerHTML = '<div class="aviso">Não consegui carregar os dados desta base.</div>'; });
    }
  }
  function ligarNomes(txt) {
    let h = esc(txt);
    S.bases.forEach((b) => { h = h.replace(new RegExp(`(^|[^\\w])(${b.nome})(?![\\w])`, 'g'), `$1<a class="ref-base" href="#/base/${b.nome}">$2</a>`); });
    return h;
  }

  function paginaCidades(params) {
    titulo('Cidades');
    if (!CID) { main.innerHTML = '<h1>Cidades</h1><div class="vazio">Ainda não há base de municípios.</div>'; return; }
    const uf = (params.get('uf') || '').toUpperCase();
    const porUf = {};
    CID.linhas.forEach((l) => { porUf[l[2]] = (porUf[l[2]] || 0) + 1; });
    const tabelas = (CID.tabelas || []).map((t) => basePor[t]).filter(Boolean);
    main.innerHTML = `<h1>${uf ? esc(NOMES_UF[uf] || uf) : 'Cidades'}</h1>
      <p class="lead">${uf ? `${plural(porUf[uf] || 0, 'cidade', 'cidades')}. Clique numa cidade para ver os números dela.` : `As ${fmtInt.format(CID.linhas.length)} cidades do Brasil. Cada uma tem uma página com o que as bases trazem sobre ela${tabelas.length ? ': ' + tabelas.map((b) => `<a href="#/base/${b.nome}">${esc(b.titulo)}</a>`).join(', ') : ''}.`}</p>
      <div class="filtros"><input class="filtro-texto" id="filtro-cidade" type="search" placeholder="Digite o nome da cidade…" aria-label="Buscar cidade"></div>
      <div id="achadas"></div>
      <h2>${uf ? 'Outros estados' : 'Estados'}</h2>
      <div class="lista-ufs">${Object.keys(porUf).sort((x, y) => String(NOMES_UF[x] || x).localeCompare(NOMES_UF[y] || y, 'pt-BR')).map((u) => `<a class="${u === uf ? 'ativo' : ''}" href="#/cidades?uf=${u}">${esc(NOMES_UF[u] || u)} <span>${porUf[u]}</span></a>`).join('')}</div>
      <h2 id="lista-titulo"></h2><div id="lista-cidades"></div>`;
    const cols = [{ n: 'nome_municipio', r: 'Cidade', t: 'txt' }, { n: 'uf', r: 'UF', t: 'txt' }, { n: 'regiao', r: 'Região', t: 'txt' }, { n: 'populacao', r: `População${CID.pop_ano ? ' (' + CID.pop_ano + ')' : ''}`, t: 'num' }];
    let linhas = CID.linhas.filter((l) => !uf || l[2] === uf).map((l) => [l[1], l[2], l[3], l[4], l[0]]);
    linhas.sort((a, b) => (b[3] || 0) - (a[3] || 0));
    $('#lista-titulo').textContent = uf ? `Cidades de ${NOMES_UF[uf] || uf}` : 'Todas as cidades, das maiores para as menores';
    tabelaInterativa($('#lista-cidades'), { colunas: cols, linhas, nomeArquivo: 'cidades' + (uf ? '_' + uf : ''), links: { 0: (l) => '#/cidade/' + l[4] }, porPagina: 30 });
    $('#filtro-cidade').addEventListener('input', debounce((e) => {
      const q = e.target.value.trim();
      const res = q ? buscar(q).filter((x) => x.tipo === 'cidade').slice(0, 12) : [];
      $('#achadas').innerHTML = res.length ? `<ul class="resultados">${res.map((x) => `<li class="resultado"><a href="${x.url}">${iconeItem(x)}<span><b>${realce(x.titulo, tokens(q))}</b><span class="sug-sub">${esc(x.sub)}</span></span></a></li>`).join('')}</ul>` : (q ? '<div class="vazio">Nenhuma cidade com esse nome.</div>' : '');
    }, 100));
  }

  function paginaCidade(cod) {
    const c = cidadePor.get(cod);
    if (!c) return pagina404();
    const [, nome, uf, regiao, pop] = c;
    titulo(`${nome} (${uf})`);
    const rotaPedida = location.hash;
    main.innerHTML = `<p class="migalhas"><a href="#/cidades">Cidades</a> › <a href="#/cidades?uf=${uf}">${esc(NOMES_UF[uf] || uf)}</a></p>
      <header class="pagina-cab cidade-cab"><h1>${esc(nome)} <span class="cinza">(${uf})</span></h1>
      <div class="meta-linha" id="cidade-meta"><span>${esc(regiao || '')}</span>${pop ? `<span>${fmtInt.format(pop)} habitantes em ${CID.pop_ano}</span>` : ''}</div></header>
      <div id="cidade-corpo"><p class="carregando">Carregando os números da cidade…</p></div>`;
    carregar('municipios/' + uf).then((d) => {
      if (location.hash !== rotaPedida) return;
      const info = d.info && d.info[cod];
      if (info) {
        const pega = (n) => { const i = d.info_colunas.findIndex((x) => x.n === n); return i >= 0 ? info[i] : null; };
        const partes = [pega('regiao'), pega('regiao_intermediaria') && 'Região intermediária de ' + pega('regiao_intermediaria'), pega('regiao_imediata') && 'Região imediata de ' + pega('regiao_imediata'), 'Código IBGE ' + cod];
        $('#cidade-meta').innerHTML = partes.filter(Boolean).map((p) => `<span>${esc(p)}</span>`).join('') + (pop ? `<span>${fmtInt.format(pop)} habitantes em ${CID.pop_ano}</span>` : '');
      }
      let html = '';
      const blocos = [];
      Object.keys(d.tabelas || {}).forEach((t) => {
        const tab = d.tabelas[t];
        const rows = tab.dados[cod];
        if (!rows || !rows.length) return;
        const b = basePor[t] || { titulo: t, nome: t, descricao: '', data_dado: '' };
        const iAno = tab.colunas.findIndex((x) => x.n === 'ano');
        const nums = tab.colunas.map((x, i) => i).filter((i) => tab.colunas[i].t === 'num' && i !== iAno && !COL_SEM_MILHAR.test(tab.colunas[i].n));
        const ultima = rows[rows.length - 1];
        const k = blocos.length;
        blocos.push({ tab, rows, iAno, nums, b });
        html += `<section class="cidade-bloco"><h2><a href="#/base/${b.nome}">${esc(b.titulo)}</a></h2>
          <p class="cinza pequeno" style="margin:0">${esc(b.descricao)}${b.data_dado ? ` · Dado: ${esc(b.data_dado)}` : ''}</p>
          ${nums.length ? `<h3 style="margin:16px 0 0;font-size:1rem">${iAno >= 0 ? 'Números de ' + ultima[iAno] : 'Números'}</h3>
          <div class="cidade-numeros">${nums.map((i) => {
            let linha = ultima;
            for (let r = rows.length - 1; r >= 0; r--) { if (rows[r][i] != null) { linha = rows[r]; break; } }
            const v = linha[i];
            const outroAno = iAno >= 0 && v != null && linha[iAno] !== ultima[iAno] ? `<small>em ${linha[iAno]}</small>` : '';
            const texto = v == null ? '-' : (Math.abs(v) >= 1e9 ? fmtCurto(v) : fmtNum(v, tab.colunas[i].n));
            return `<div title="${esc((tab.colunas[i].d || tab.colunas[i].n) + (v != null ? ': ' + fmtNum(v, tab.colunas[i].n) : ''))}"><small>${esc(tab.colunas[i].r)}</small><b>${texto}</b>${outroAno}</div>`;
          }).join('')}</div>` : ''}
          ${iAno >= 0 && rows.length > 1 && nums.length ? `<div class="chips" data-bloco="${k}">${nums.map((i, j) => `<button type="button" class="chip ${j === 0 ? 'ativo' : ''}" data-col="${i}">${esc(tab.colunas[i].r)}</button>`).join('')}</div><div id="graf-${k}"></div>` : ''}
          <details class="dobra"><summary>Ver a tabela completa (${plural(rows.length, 'linha', 'linhas')})</summary><div class="dobra-corpo" id="tab-${k}"></div></details>
        </section>`;
      });
      $('#cidade-corpo').innerHTML = html || '<div class="vazio">Ainda não há números desta cidade nas bases.</div>';
      blocos.forEach(({ tab, rows, iAno, nums }, k) => {
        const desenharGraf = (i) => { const el = $('#graf-' + k); if (el) graficoLinha(el, rows.map((r) => [r[iAno], r[i]]), tab.colunas[i].r, blocos[k].b.fonte || blocos[k].b.titulo); };
        if (iAno >= 0 && rows.length > 1 && nums.length) {
          desenharGraf(nums[0]);
          $(`[data-bloco="${k}"]`).addEventListener('click', (e) => {
            const b = e.target.closest('[data-col]');
            if (!b) return;
            $$(`[data-bloco="${k}"] .chip`).forEach((x) => x.classList.toggle('ativo', x === b));
            desenharGraf(+b.dataset.col);
          });
        }
        const det = $('#tab-' + k).parentElement;
        det.addEventListener('toggle', () => {
          if (det.open && !det.dataset.feito) {
            det.dataset.feito = '1';
            tabelaInterativa($('#tab-' + k), { colunas: tab.colunas, linhas: rows.slice().reverse(), nomeArquivo: `${nome}_${blocos[k].b.nome}`, porPagina: 30 });
          }
        });
      });
    }).catch(() => { $('#cidade-corpo').innerHTML = '<div class="aviso">Não consegui carregar os números desta cidade.</div>'; });
  }

  function paginaFontes() {
    titulo('Fontes de dados');
    const conta = { usada: 0, baixada: 0, conferir: 0 };
    S.fontes.forEach((f) => { conta[f.tipo] = (conta[f.tipo] || 0) + 1; });
    const ROT = { usada: 'Já usada', baixada: 'Baixada, sem tabela', conferir: 'A conferir' };
    main.innerHTML = `<h1>Fontes de dados</h1>
      <p class="lead">De onde vêm (ou podem vir) os dados. ${S.fontes.length} fontes gratuitas mapeadas: ${conta.usada} já usadas, ${conta.baixada || 0} baixadas e ${conta.conferir} ainda a conferir.</p>
      <div class="filtros"><input class="filtro-texto" type="search" placeholder="Filtrar fontes por palavra…" aria-label="Filtrar fontes">
        <span class="chips" style="margin:0"><span class="etiqueta etiqueta-usada">Já usada</span><span class="etiqueta etiqueta-baixada">Baixada</span><span class="etiqueta etiqueta-conferir">A conferir</span></span></div>
      <div id="lista"></div>
      ${S.fontes_pagas_html ? `<h2>Fontes pagas</h2><div class="texto">${S.fontes_pagas_html}</div>` : ''}`;
    const desenhar = (q) => {
      const toks = tokens(q);
      let html = '', secao = null;
      S.fontes.forEach((f, i) => {
        if (toks.length && !toks.every((t) => norm(`${f.detalhe} ${f.oque} ${f.formato} ${f.status} ${f.secao}`).includes(t))) return;
        if (f.secao !== secao) { secao = f.secao; html += `<h2 class="fontes-secao">${esc(secao)}</h2>`; }
        html += `<div class="fonte-item" id="f-${i}">
          <div><b>${f.link ? `<a href="${esc(f.link)}" target="_blank" rel="noopener">${esc(f.nome)}</a>` : esc(f.nome)}</b><span class="cinza">${esc(f.formato)}</span></div>
          <p>${esc(f.oque)}</p>
          <div class="fonte-status"><span class="etiqueta etiqueta-${f.tipo}">${ROT[f.tipo]}</span>${f.bases.map((n) => `<a class="ref-base" href="#/base/${n}">${n}</a>`).join(' ')}${statusExtra(f) ? `<span class="cinza pequeno">${esc(f.status)}</span>` : ''}</div>
        </div>`;
      });
      $('#lista').innerHTML = html || '<div class="vazio">Nenhuma fonte com esse filtro.</div>';
    };
    $('.filtro-texto').addEventListener('input', debounce((e) => desenhar(e.target.value), 120));
    desenhar('');
  }

  function statusExtra(f) {
    let r = norm(f.status);
    f.bases.forEach((n) => { r = r.replace(norm(n), ' '); });
    r = r.replace(/\b(a conferir|usado|usada|baixado|baixada)\b/g, ' ').trim();
    return /[a-z]/.test(r);
  }

  function paginaTema(id) {
    const t = temaPor[id];
    if (!t) return pagina404();
    titulo(t.nome);
    const analises = S.analises.filter((a) => a.temas.includes(id));
    const bases = S.bases.filter((b) => b.temas.includes(id));
    const graficos = TODOS_GRAFICOS.filter(({ a }) => a.temas.includes(id));
    main.innerHTML = `<p class="migalhas"><a href="#/">Início</a> › Temas</p>
      <h1>${ic(t.id)} ${esc(t.nome)}</h1><p class="lead">${esc(t.descricao || '')}</p>
      <div class="chips">${S.temas.filter((x) => x.id !== id).map((x) => `<a class="chip" href="#/tema/${x.id}">${ic(x.id)} ${esc(x.nome)}</a>`).join('')}</div>
      <h2>Análises <span class="cinza pequeno">${analises.length}</span></h2>
      ${analises.length ? `<div class="grade-analises">${analises.map(cartaoAnalise).join('')}</div>` : '<div class="vazio">Nenhuma análise neste tema ainda.</div>'}
      ${graficos.length ? `<h2>Gráficos <span class="cinza pequeno">${graficos.length}</span></h2><div class="galeria" id="gal">${graficos.map(miniaturaHtml).join('')}</div>` : ''}
      <h2>Bases de dados <span class="cinza pequeno">${bases.length}</span></h2>
      ${bases.length ? `<div class="grade-bases">${bases.map(cartaoBase).join('')}</div>` : '<div class="vazio">Nenhuma base neste tema ainda.</div>'}`;
    const gal = $('#gal');
    if (gal) gal.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) abrirLightbox(graficos.map(itemLightbox), +b.dataset.k); });
  }

  function paginaBusca(params) {
    const q = params.get('q') || '';
    const tipo = params.get('tipo') || '';
    titulo(q ? `Busca: ${q}` : 'Busca');
    const res = buscar(q);
    const grupos = agrupar(res);
    const toks = tokens(q);
    const lista = tipo ? (grupos.get(tipo) || []) : res;
    const qq = encodeURIComponent(q);
    main.innerHTML = `<h1>${q ? `Resultados para “${esc(q)}”` : 'Busca'}</h1>
      ${caixaBusca('busca-pagina', true, 'Buscar de novo…')}
      ${res.length ? `<div class="chips" style="margin-top:18px"><a class="chip ${!tipo ? 'ativo' : ''}" href="#/busca?q=${qq}">Tudo <span class="n">${res.length}</span></a>${GRUPOS.filter(([t]) => grupos.has(t)).map(([t, r]) => `<a class="chip ${tipo === t ? 'ativo' : ''}" href="#/busca?q=${qq}&tipo=${t}">${r} <span class="n">${grupos.get(t).length}</span></a>`).join('')}</div>` : ''}
      ${q && !res.length ? `<div class="vazio" style="margin-top:20px">Nada encontrado para “${esc(q)}”. Tente uma palavra mais curta ou escolha um tema:<div class="chips" style="justify-content:center">${S.temas.map((t) => `<a class="chip" href="#/tema/${t.id}">${ic(t.id)} ${esc(t.nome)}</a>`).join('')}</div></div>` : ''}
      ${tipo ? listaResultados(lista.slice(0, 300), toks) + (lista.length > 300 ? `<p class="cinza">Mostrando 300 de ${fmtInt.format(lista.length)}. Use uma palavra a mais para afinar.</p>` : '')
        : Array.from(grupos.entries()).map(([t, itens]) => `<div class="secao-cab"><h2>${rotuloGrupo[t]} <span class="cinza pequeno">${itens.length}</span></h2>${itens.length > 6 ? `<a href="#/busca?q=${qq}&tipo=${t}">Ver os ${itens.length}</a>` : ''}</div>${listaResultados(itens.slice(0, 6), toks)}`).join('')}`;
    const caixa = $('#busca-pagina');
    $('input', caixa).value = q;
    ligarBusca(caixa);
  }

  function listaResultados(itens, toks) {
    return `<ul class="resultados">${itens.map((e) => {
      const tr = (e.tipo === 'analise' || e.tipo === 'base') && e.corpo && !toks.every((t) => e.nt.includes(t)) ? trecho(e.corpo, toks) : '';
      return `<li class="resultado"><a href="${e.url}">${iconeItem(e)}<span><b>${realce(e.titulo, toks)}</b><span class="sug-sub">${esc(e.sub || '')}</span>${tr ? `<div class="trecho">${tr}</div>` : ''}</span></a></li>`;
    }).join('')}</ul>`;
  }

  function pagina404() {
    titulo('Não encontrado');
    main.innerHTML = '<h1>Página não encontrada</h1><p class="lead">Esse endereço não existe (ou o item mudou de nome).</p><p><a class="botao botao-forte" href="#/">Voltar ao início</a></p>';
  }

  // ------------------------------------------------------------ rotas
  const SECAO_MENU = { '': '', analises: 'analises', analise: 'analises', graficos: 'graficos', cidades: 'cidades', cidade: 'cidades', bases: 'bases', base: 'bases', fontes: 'fontes' };
  let chaveAtual = null;
  function lerRota() {
    const h = location.hash.replace(/^#\/?/, '');
    const i = h.indexOf('?');
    const cam = i >= 0 ? h.slice(0, i) : h;
    const qs = i >= 0 ? h.slice(i + 1) : '';
    let partes = cam.split('/').filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch (e) { return p; } });
    let sub = null;
    if (partes.length >= 3 && ['g', 't', 'c', 'f'].includes(partes[partes.length - 2])) { sub = partes.slice(-2); partes = partes.slice(0, -2); }
    if (partes.length === 3 && partes[1] === 'f') { sub = partes.slice(1); partes = partes.slice(0, 1); }
    return { partes, params: new URLSearchParams(qs), sub };
  }
  function render() {
    const { partes, params, sub } = lerRota();
    fecharSugestoes();
    fecharLightbox(true);
    const p0 = partes[0] || '';
    document.body.classList.toggle('na-inicio', p0 === '');
    $$('.menu a').forEach((a) => a.classList.toggle('ativo', a.dataset.secao === SECAO_MENU[p0] && (p0 !== '' || partes.length === 0)));
    const chave = partes.join('/') + '?' + params.toString();
    if (chave !== chaveAtual) {
      chaveAtual = chave;
      try {
        switch (p0) {
          case '': paginaInicio(); break;
          case 'analises': paginaAnalises(params); break;
          case 'analise': paginaAnalise(partes[1]); break;
          case 'graficos': paginaGraficos(params); break;
          case 'bases': paginaBases(params); break;
          case 'base': paginaBase(partes[1]); break;
          case 'cidades': paginaCidades(params); break;
          case 'cidade': paginaCidade(partes[1]); break;
          case 'fontes': paginaFontes(); break;
          case 'tema': paginaTema(partes[1]); break;
          case 'busca': paginaBusca(params); break;
          default: pagina404();
        }
      } catch (e) {
        console.error(e);
        main.innerHTML = '<h1>Algo deu errado</h1><p class="lead">Esta página não abriu. Tente voltar ao início.</p><p><a class="botao" href="#/">Início</a></p>';
      }
      if (!sub) window.scrollTo(0, 0);
      const topo = $('#busca-topo input');
      if (topo && p0 !== 'busca') topo.value = '';
    }
    if (sub) setTimeout(() => irParaSub(partes, sub), 30);
  }
  function destacar(el) {
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('destaque');
    setTimeout(() => el.classList.remove('destaque'), 2600);
  }
  function irParaSub(partes, sub) {
    const [tipo, val] = sub;
    const voltar = () => history.replaceState(null, '', '#/' + partes.map(encodeURIComponent).join('/'));
    if (partes[0] === 'analise' && tipo === 'g') {
      const a = analisePor[partes[1]];
      if (!a) return;
      if (vivo(a.graficos[+val])) { destacar(document.getElementById('g-' + val)); voltar(); return; }
      const ordem = ordemGraficos(a);
      const fig = document.getElementById('g-' + val);
      if (fig) fig.scrollIntoView({ block: 'center' });
      abrirLightbox(ordem.map((i) => itemLightbox({ a, g: a.graficos[i] })), ordem.indexOf(+val), voltar);
    } else if (partes[0] === 'analise' && tipo === 't') {
      const dobra = document.getElementById('t-' + val);
      if (dobra) dobra.open = true;
      destacar(dobra);
      voltar();
    } else if (partes[0] === 'base' && tipo === 'c') {
      destacar(document.getElementById('c-' + val));
      voltar();
    } else if (partes[0] === 'fontes' && tipo === 'f') {
      destacar(document.getElementById('f-' + val));
      voltar();
    }
  }

  // ------------------------------------------------------------ início
  const g = S.gerado ? S.gerado.split('T') : null;
  document.getElementById('rodape').innerHTML = `<div class="rodape-dentro">
    <span>Atualizado em ${g ? fmtData(g[0]) + ' às ' + g[1] : '-'}. Todo número traz a base de onde veio e a data do dado.</span>
    <nav>${S.temas.map((t) => `<a href="#/tema/${t.id}">${esc(t.nome)}</a>`).join('')}</nav></div>`;
  if (!CID) { const l = $('.menu a[data-secao="cidades"]'); if (l) l.remove(); }
  ligarBusca($('#busca-topo'));
  window.addEventListener('hashchange', render);
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/input|textarea|select/i.test((document.activeElement || {}).tagName || '')) {
      e.preventDefault();
      const alvo = document.body.classList.contains('na-inicio') ? $('#busca-inicio input') : $('#busca-topo input');
      if (alvo) alvo.focus();
    }
  });
  render();
})();
