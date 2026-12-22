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

  function ordemGraficos(a) {
    const ordem = [];
    (a.grupos || []).forEach((g) => g.itens.forEach((i) => ordem.push(i)));
    a.graficos.forEach((g, i) => { if (!ordem.includes(i)) ordem.push(i); });
    return ordem;
  }
  const TODOS_GRAFICOS = [];
  S.analises.forEach((a) => ordemGraficos(a).forEach((i) => TODOS_GRAFICOS.push({ a, g: a.graficos[i], i })));
  const miniDe = (a, g) => (g && g.tipo === 'img' ? caminho(a, g.mini || g.arq) : null);
  function capa(a) {
    for (const i of ordemGraficos(a)) { const m = miniDe(a, a.graficos[i]); if (m) return m; }
    return null;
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
    const dentro = `${t.icone} ${esc(t.nome)}`;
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
    const c = capa(a);
    const t = temaPor[a.temas[0]];
    return `<a class="analise-cartao" href="#/analise/${encodeURIComponent(a.slug)}">
      <div class="analise-capa">${c ? `<img loading="lazy" src="${c}" alt="">` : `<span class="sem-capa">${t ? t.icone : '📄'}</span>`}</div>
      <div class="analise-corpo">
        <div class="analise-meta"><span>${fmtData(a.data)}</span>${etiquetaStatus(a)}${a.temas.map((x) => etiquetaTema(x, false)).join('')}</div>
        <h3>${esc(a.titulo)}</h3>
        <p>${esc(a.resumo)}</p>
        <div class="analise-conta">${contagemAnalise(a)}</div>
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
    const m = miniDe(a, g);
    return `<figure class="miniatura">
      <button type="button" data-k="${k}" aria-label="Ampliar ${esc(g.titulo)}">${m ? `<img loading="lazy" src="${m}" alt="${esc(g.titulo)}">` : '<span class="html-icone">📈</span>'}</button>
      <figcaption><b>${esc(g.titulo)}</b><a href="#/analise/${encodeURIComponent(a.slug)}">${esc(a.titulo)}</a></figcaption>
    </figure>`;
  }
  const itemLightbox = ({ a, g }) => ({
    src: caminho(a, g.arq), tipo: g.tipo, titulo: g.titulo, sub: a.titulo, link: '#/analise/' + encodeURIComponent(a.slug),
  });

  // ------------------------------------------------------------ busca
  let INDICE = null;
  const PESO = { tema: 1.25, analise: 1.3, grafico: 1, resultado: 0.85, cidade: 1, base: 1.15, coluna: 0.7, fonte: 0.8 };
  const GRUPOS = [
    ['tema', 'Temas'], ['analise', 'Análises'], ['grafico', 'Gráficos'], ['resultado', 'Tabelas de resultado'],
    ['cidade', 'Cidades e estados'], ['base', 'Bases de dados'], ['coluna', 'Dentro das bases'], ['fonte', 'Fontes de dados'],
  ];
  const LIMITE_GRUPO = { cidade: 5, coluna: 3 };
  function indice() {
    if (INDICE) return INDICE;
    const L = [];
    const add = (o) => { o.nt = norm(o.titulo); o.nk = norm(o.chave || ''); o.nc = o.corpo ? norm(o.corpo) : ''; L.push(o); };
    S.temas.forEach((t) => add({ tipo: 'tema', titulo: t.nome, sub: t.descricao, url: '#/tema/' + t.id, chave: (t.palavras || []).join(' '), icone: t.icone }));
    S.analises.forEach((a) => {
      const nomesTemas = a.temas.map((t) => (temaPor[t] || {}).nome || '').join(' ');
      add({ tipo: 'analise', titulo: a.titulo, sub: `${fmtData(a.data)} · ${a.resumo}`, url: '#/analise/' + encodeURIComponent(a.slug),
        chave: a.slug.replace(/[_-]/g, ' ') + ' ' + nomesTemas, corpo: a.texto, mini: capa(a), icone: '📊' });
      a.graficos.forEach((g, i) => add({ tipo: 'grafico', titulo: g.titulo, sub: a.titulo, url: `#/analise/${encodeURIComponent(a.slug)}/g/${i}`,
        chave: (g.grupo || '') + ' ' + a.titulo + ' ' + g.arq, mini: miniDe(a, g), icone: '📈' }));
      a.tabelas.forEach((t, i) => add({ tipo: 'resultado', titulo: t.titulo, sub: `${t.arq} · ${a.titulo}`, url: `#/analise/${encodeURIComponent(a.slug)}/t/${i}`,
        chave: (t.colunas || []).map((c) => c.r + ' ' + c.n).join(' ') + ' ' + a.titulo, icone: '📋' }));
    });
    S.bases.forEach((b) => {
      add({ tipo: 'base', titulo: b.titulo, sub: b.descricao, url: '#/base/' + b.nome, chave: `${b.nome.replace(/_/g, ' ')} ${b.org} ${b.fonte}`, corpo: b.texto, icone: '🗄️' });
      b.colunas.forEach((c) => add({ tipo: 'coluna', titulo: c.r, sub: `${c.desc || c.n} · ${b.titulo}`, url: `#/base/${b.nome}/c/${c.n}`,
        chave: c.n.replace(/_/g, ' ') + ' ' + (c.desc || ''), icone: '🔤' }));
    });
    S.fontes.forEach((f, i) => add({ tipo: 'fonte', titulo: f.nome, sub: f.oque, url: '#/fontes/f/' + i, chave: `${f.detalhe} ${f.oque} ${f.secao} ${f.status}`, icone: '🔗' }));
    if (CID) {
      const porUf = {};
      CID.linhas.forEach((l) => { const u = porUf[l[2]] || (porUf[l[2]] = { n: 0, pop: 0 }); u.n++; u.pop += l[4] || 0; });
      Object.keys(porUf).sort().forEach((uf) => {
        const nome = NOMES_UF[uf] || uf;
        add({ tipo: 'cidade', titulo: `${nome} (estado)`, sub: `${uf} · ${plural(porUf[uf].n, 'cidade', 'cidades')}`, url: '#/cidades?uf=' + uf, chave: uf, peso: porUf[uf].pop * 3, icone: '🗺️' });
      });
      CID.linhas.forEach(([cod, nome, uf, regiao, pop]) => add({
        tipo: 'cidade', titulo: `${nome} (${uf})`, sub: `${NOMES_UF[uf] || uf} · ${regiao || ''}${pop ? ' · ' + fmtInt.format(pop) + ' habitantes' : ''}`,
        url: '#/cidade/' + cod, chave: `${NOMES_UF[uf] || ''} ${cod}`, peso: pop || 0, icone: '📍',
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
        <div class="sug-chips">${S.temas.map((t) => `<a class="chip" href="#/tema/${t.id}">${t.icone} ${esc(t.nome)}</a>`).join('')}</div>`;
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
    const palavras = ['patrimônio', 'empresas', 'PIB', 'renda', 'população', 'remédios', 'inteligência', 'sono'];
    palavras.forEach((p) => { if (ex.length < 6 && buscar(p).length) ex.push(p); });
    return ex;
  }
  function sugestoesVazias() {
    const recentes = S.analises.slice(0, 3);
    return `<div class="sug-grupo"><div class="sug-cab"><span>Temas</span></div><div class="sug-chips">${S.temas.map((t) => `<a class="chip" href="#/tema/${t.id}">${t.icone} ${esc(t.nome)}</a>`).join('')}</div></div>
      <div class="sug-grupo"><div class="sug-cab"><span>Análises mais recentes</span></div>${recentes.map((a) => `<a class="sug-item" href="#/analise/${encodeURIComponent(a.slug)}">${iconeItem({ mini: capa(a), icone: '📊' })}<span class="sug-texto"><span class="sug-titulo">${esc(a.titulo)}</span><span class="sug-sub">${fmtData(a.data)} · ${esc(a.resumo)}</span></span></a>`).join('')}</div>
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
        <a class="lb-botao" href="${it.src}" target="_blank" rel="noopener">Abrir original</a>
        <button type="button" class="lb-botao" data-lb="fechar">✕ Fechar</button>
      </div>
      <div class="lb-palco">${it.tipo === 'html' ? `<iframe src="${it.src}" title="${esc(it.titulo)}"></iframe>` : `<img src="${it.src}" alt="${esc(it.titulo)}" title="Clique para ampliar">`}</div>
      ${varios ? '<button type="button" class="lb-seta lb-ant" data-lb="ant" aria-label="Anterior">‹</button><button type="button" class="lb-seta lb-prox" data-lb="prox" aria-label="Próximo">›</button>' : ''}`;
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
    if (toqueX == null || $('.lb-palco.zoom', lb)) return;
    const dx = e.changedTouches[0].clientX - toqueX;
    if (Math.abs(dx) > 60) passo(dx < 0 ? 1 : -1);
    toqueX = null;
  });
  document.addEventListener('keydown', (e) => {
    if (lb.hidden) return;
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
        <span class="ti-conta"></span><button type="button" class="botao" data-baixar>⬇ Baixar CSV</button></div>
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
  function graficoLinha(pontos, nomeY) {
    pontos = pontos.filter((p) => p[1] != null && !isNaN(p[1]) && p[0] != null);
    if (pontos.length < 2) return '';
    const W = 760, H = 270, m = { e: 70, d: 18, t: 16, b: 30 };
    const xs = pontos.map((p) => p[0]), ys = pontos.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    let y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (y0 > 0) y0 = 0;
    if (y1 === y0) y1 = y0 + 1;
    const passoY = Math.pow(10, Math.floor(Math.log10((y1 - y0) / 4)));
    const opcoes = [1, 2, 2.5, 5, 10].map((k) => k * passoY);
    const tick = opcoes.find((k) => (y1 - y0) / k <= 5) || opcoes[opcoes.length - 1];
    y0 = Math.floor(y0 / tick) * tick;
    y1 = Math.ceil(y1 / tick) * tick;
    const px = (x) => m.e + (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0)) * (W - m.e - m.d);
    const py = (y) => H - m.b - ((y - y0) / (y1 - y0)) * (H - m.t - m.b);
    let g = '';
    for (let y = y0; y <= y1 + tick / 2; y += tick) {
      g += `<line class="grade" x1="${m.e}" x2="${W - m.d}" y1="${py(y)}" y2="${py(y)}"/><text x="${m.e - 8}" y="${py(y) + 4}" text-anchor="end">${fmtCurto(y)}</text>`;
    }
    const passoX = Math.max(1, Math.ceil(xs.length / 9));
    xs.forEach((x, k) => { if (k % passoX === 0 || k === xs.length - 1) g += `<text x="${px(x)}" y="${H - 10}" text-anchor="middle">${x}</text>`; });
    const caminhoL = pontos.map((p, k) => `${k ? 'L' : 'M'}${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`).join('');
    const area = `${caminhoL}L${px(pontos[pontos.length - 1][0]).toFixed(1)},${py(y0)}L${px(pontos[0][0]).toFixed(1)},${py(y0)}Z`;
    const bolas = pontos.map((p) => `<circle cx="${px(p[0]).toFixed(1)}" cy="${py(p[1]).toFixed(1)}" r="3.5"><title>${p[0]}: ${fmtNum(p[1])}</title></circle>`).join('');
    return `<svg class="grafico-linha" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(nomeY)} por ano">${g}<line class="eixo" x1="${m.e}" x2="${W - m.d}" y1="${py(y0)}" y2="${py(y0)}"/><path class="area" d="${area}"/><path class="linha" d="${caminhoL}"/>${bolas}</svg>`;
  }

  // ------------------------------------------------------------ páginas
  function paginaInicio() {
    titulo('');
    const nGraf = TODOS_GRAFICOS.length;
    const nLinhas = S.bases.reduce((s, b) => s + (b.linhas || 0), 0);
    const contaTema = (id) => ({ a: S.analises.filter((a) => a.temas.includes(id)).length, b: S.bases.filter((b) => b.temas.includes(id)).length });
    main.innerHTML = `
      <section class="heroi">
        <h1>Tudo o que já foi pesquisado, num lugar só</h1>
        <p class="lead">${plural(S.analises.length, 'análise', 'análises')}, ${plural(nGraf, 'gráfico', 'gráficos')} e ${plural(S.bases.length, 'base', 'bases')} de dados com ${fmtQtd(nLinhas)}${nLinhas >= 1e6 ? ' de' : ''} linhas${CID ? `, sobre ${fmtInt.format(CID.linhas.length)} cidades` : ''}. Digite um assunto, uma cidade ou o nome de um dado.</p>
        ${caixaBusca('busca-inicio', true, 'O que você quer encontrar? Ex.: patrimônio, Campinas, empresas…')}
        <div class="experimente"><span>Experimente:</span>${exemplosDeBusca().map((p) => `<button type="button" class="chip" data-ex="${esc(p)}">${esc(p)}</button>`).join('')}</div>
      </section>
      <div class="numeros">
        <a class="numero" href="#/analises"><b>${S.analises.length}</b><span>análises</span></a>
        <a class="numero" href="#/graficos"><b>${nGraf}</b><span>gráficos</span></a>
        <a class="numero" href="#/bases"><b>${S.bases.length}</b><span>bases de dados</span></a>
        ${CID ? `<a class="numero" href="#/cidades"><b>${fmtInt.format(CID.linhas.length)}</b><span>cidades</span></a>` : ''}
        <a class="numero" href="#/fontes"><b>${S.fontes.length}</b><span>fontes mapeadas</span></a>
      </div>
      <div class="secao-cab"><h2>Temas</h2></div>
      <div class="temas-grade">${S.temas.map((t) => { const c = contaTema(t.id); return `<a class="tema-cartao" style="--cor:${t.cor}" href="#/tema/${t.id}"><span class="ic">${t.icone}</span><b>${esc(t.nome)}</b><span>${[c.a ? plural(c.a, 'análise', 'análises') : '', c.b ? plural(c.b, 'base', 'bases') : ''].filter(Boolean).join(' · ')}</span></a>`; }).join('')}</div>
      <div class="secao-cab"><h2>Análises mais recentes</h2><a href="#/analises">Ver todas →</a></div>
      <div class="grade-analises">${S.analises.slice(0, 6).map(cartaoAnalise).join('')}</div>
      ${nGraf ? `<div class="secao-cab"><h2>Gráficos</h2><a href="#/graficos">Ver todos os ${nGraf} →</a></div>
      <div class="faixa-graficos" id="faixa">${TODOS_GRAFICOS.slice(0, 12).map(miniaturaHtml).join('')}</div>` : ''}
      <div class="secao-cab"><h2>Bases de dados</h2><a href="#/bases">Ver todas →</a></div>
      <div class="grade-bases">${S.bases.slice().sort((a, b) => (b.linhas || 0) - (a.linhas || 0)).slice(0, 6).map(cartaoBase).join('')}</div>`;
    const caixa = $('#busca-inicio');
    ligarBusca(caixa);
    $$('[data-ex]').forEach((b) => b.addEventListener('click', () => { const i = $('input', caixa); i.value = b.dataset.ex; i.focus(); i.dispatchEvent(new Event('input')); }));
    const faixa = $('#faixa');
    if (faixa) faixa.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) abrirLightbox(TODOS_GRAFICOS.slice(0, 12).map(itemLightbox), +b.dataset.k); });
  }

  function chipsTemas(ativo, base) {
    return `<div class="chips"><a class="chip ${!ativo ? 'ativo' : ''}" href="${base}">Todos</a>${S.temas.map((t) => `<a class="chip ${ativo === t.id ? 'ativo' : ''}" href="${base}?tema=${t.id}">${t.icone} ${esc(t.nome)}</a>`).join('')}</div>`;
  }

  function paginaAnalises(params) {
    titulo('Análises');
    const tema = params.get('tema') || '';
    main.innerHTML = `<h1>Análises</h1>
      <p class="lead">Cada análise responde uma pergunta: tem a resposta curta, os gráficos, a conclusão e as tabelas com os números.</p>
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
    const saltos = [];
    let html = `<p class="migalhas"><a href="#/analises">Análises</a> › ${fmtData(a.data)}</p>
      <header class="pagina-cab"><h1>${esc(a.titulo)}</h1>
      <div class="meta-linha">${a.data ? `<span>Feita em ${fmtData(a.data)}</span>` : ''}${etiquetaStatus(a)}${a.temas.map((t) => etiquetaTema(t, true)).join('')}</div></header>`;
    let corpo = '';
    if (a.resposta_html) {
      saltos.push(['s-resposta', 'Resposta']);
      corpo += `<section id="s-resposta"><div class="resposta"><div class="resposta-rotulo">Resposta curta</div>${a.resposta_html}</div></section>`;
    } else if (a.status === 'andamento') {
      corpo += '<div class="aviso">Esta análise ainda está em andamento: tem a pergunta, mas ainda não tem conclusão.</div>';
    }
    if (a.graficos.length) {
      saltos.push(['s-graficos', `Gráficos (${a.graficos.length})`]);
      corpo += `<section id="s-graficos"><h2>Gráficos</h2>`;
      (a.grupos || []).forEach((g) => {
        corpo += `<div class="grupo-graficos">${g.titulo ? `<h3>${esc(g.titulo)}</h3>` : ''}<div class="figuras uma">`;
        g.itens.forEach((i) => {
          const gr = a.graficos[i];
          const src = caminho(a, gr.arq);
          corpo += gr.tipo === 'html'
            ? `<figure class="figura" id="g-${i}"><iframe loading="lazy" src="${src}" title="${esc(gr.titulo)}"></iframe><figcaption><b>${esc(gr.titulo)}</b><a href="${src}" target="_blank" rel="noopener">Abrir em tela cheia</a></figcaption></figure>`
            : `<figure class="figura" id="g-${i}"><button type="button" data-g="${i}" aria-label="Ampliar ${esc(gr.titulo)}"><img loading="lazy" src="${src}" alt="${esc(gr.titulo)}"${gr.w ? ` width="${gr.w}" height="${gr.h}"` : ''}></button><figcaption><b>${esc(gr.titulo)}</b><a href="${src}" target="_blank" rel="noopener">Abrir original</a></figcaption></figure>`;
        });
        corpo += '</div></div>';
      });
      corpo += '</section>';
    }
    if (a.conclusao_html) {
      saltos.push(['s-conclusao', 'Conclusão']);
      corpo += `<section id="s-conclusao"><h2>Conclusão</h2><div class="texto">${a.conclusao_html}</div></section>`;
    }
    (a.notas || []).forEach((n, k) => {
      saltos.push(['s-nota-' + k, n.titulo]);
      corpo += `<section id="s-nota-${k}"><h2>${esc(n.titulo)}</h2><div class="texto">${n.html}</div></section>`;
    });
    if (a.tabelas.length) {
      saltos.push(['s-tabelas', `Tabelas (${a.tabelas.length})`]);
      corpo += `<section id="s-tabelas"><h2>Tabelas de resultado</h2>`;
      a.tabelas.forEach((t, i) => {
        corpo += `<h3 id="t-${i}">${esc(t.titulo)} <span class="mono">${esc(t.arq)}</span></h3>
          ${t.linhas ? `<div data-tabela="${i}"></div>` : `<p><a class="botao" href="${caminho(a, t.arq)}" download>⬇ Baixar ${esc(t.arq)}</a> <span class="cinza pequeno">(arquivo grande, não cabe na página)</span></p>`}`;
      });
      corpo += '</section>';
    }
    let metodo = '';
    if (a.pergunta_html) metodo += `<h3>A pergunta</h3><div class="texto">${a.pergunta_html}</div>`;
    a.consultas.forEach((c) => { metodo += `<details class="dobra"><summary>Consulta SQL: ${esc(c.arq)}</summary><div class="dobra-corpo"><pre><code>${esc(c.sql)}</code></pre></div></details>`; });
    const arquivos = [];
    if (a.pagina) arquivos.push(`<li><a class="botao" href="${caminho(a, a.pagina)}" target="_blank" rel="noopener">📄 Página original da análise</a></li>`);
    a.tabelas.forEach((t) => arquivos.push(`<li><a class="botao" href="${caminho(a, t.arq)}" download>⬇ ${esc(t.arq)}</a></li>`));
    a.arquivos.forEach((f) => arquivos.push(`<li><a class="botao" href="${caminho(a, f.arq)}" target="_blank" rel="noopener">📎 ${esc(f.titulo)}</a></li>`));
    if (arquivos.length) metodo += `<h3>Arquivos</h3><ul class="lista-arquivos">${arquivos.join('')}</ul>`;
    if (metodo) {
      saltos.push(['s-metodo', 'Pergunta e método']);
      corpo += `<section id="s-metodo"><h2>Pergunta e método</h2>${metodo}</section>`;
    }
    const bases = a.bases.map((n) => basePor[n]).filter(Boolean);
    if (bases.length) {
      saltos.push(['s-bases', `Bases usadas (${bases.length})`]);
      corpo += `<section id="s-bases"><h2>Bases usadas</h2><div class="grade-bases">${bases.map(cartaoBase).join('')}</div></section>`;
    }
    if (saltos.length > 2) html += `<nav class="saltos" aria-label="Partes da análise">${saltos.map(([id, r]) => `<button type="button" class="chip" data-salto="${id}">${esc(r)}</button>`).join('')}</nav>`;
    main.innerHTML = html + corpo;
    $$('[data-tabela]').forEach((el) => {
      const t = a.tabelas[+el.dataset.tabela];
      tabelaInterativa(el, { colunas: t.colunas, linhas: t.linhas, nomeArquivo: t.arq.replace(/\.csv$/i, ''), porPagina: 20 });
    });
    const itens = ordem.map((i) => itemLightbox({ a, g: a.graficos[i] }));
    $$('[data-g]').forEach((b) => b.addEventListener('click', () => abrirLightbox(itens, ordem.indexOf(+b.dataset.g))));
    ligarSaltos();
  }
  function ligarSaltos() {
    $$('[data-salto]').forEach((b) => b.addEventListener('click', () => { const el = document.getElementById(b.dataset.salto); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  }

  function paginaGraficos(params) {
    titulo('Gráficos');
    const tema = params.get('tema') || '';
    main.innerHTML = `<h1>Gráficos</h1>
      <p class="lead">Todos os ${TODOS_GRAFICOS.length} gráficos das análises, num lugar só. Clique para ampliar e use as setas (ou arraste no celular) para passar de um para o outro.</p>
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
          html += `<div class="galeria-cab"><h2>${esc(it.a.titulo)}</h2><span class="cinza pequeno">${fmtData(it.a.data)}</span><a href="#/analise/${encodeURIComponent(it.a.slug)}">abrir a análise →</a></div><div class="galeria">`;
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
        const desenharGraf = (i) => { const el = $('#graf-' + k); if (el) el.innerHTML = graficoLinha(rows.map((r) => [r[iAno], r[i]]), tab.colunas[i].r); };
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
      <h1>${t.icone} ${esc(t.nome)}</h1><p class="lead">${esc(t.descricao || '')}</p>
      <div class="chips">${S.temas.filter((x) => x.id !== id).map((x) => `<a class="chip" href="#/tema/${x.id}">${x.icone} ${esc(x.nome)}</a>`).join('')}</div>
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
      ${q && !res.length ? `<div class="vazio" style="margin-top:20px">Nada encontrado para “${esc(q)}”. Tente uma palavra mais curta ou escolha um tema:<div class="chips" style="justify-content:center">${S.temas.map((t) => `<a class="chip" href="#/tema/${t.id}">${t.icone} ${esc(t.nome)}</a>`).join('')}</div></div>` : ''}
      ${tipo ? listaResultados(lista.slice(0, 300), toks) + (lista.length > 300 ? `<p class="cinza">Mostrando 300 de ${fmtInt.format(lista.length)}. Use uma palavra a mais para afinar.</p>` : '')
        : Array.from(grupos.entries()).map(([t, itens]) => `<div class="secao-cab"><h2>${rotuloGrupo[t]} <span class="cinza pequeno">${itens.length}</span></h2>${itens.length > 6 ? `<a href="#/busca?q=${qq}&tipo=${t}">Ver os ${itens.length} →</a>` : ''}</div>${listaResultados(itens.slice(0, 6), toks)}`).join('')}`;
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
      const ordem = ordemGraficos(a);
      const fig = document.getElementById('g-' + val);
      if (fig) fig.scrollIntoView({ block: 'center' });
      abrirLightbox(ordem.map((i) => itemLightbox({ a, g: a.graficos[i] })), ordem.indexOf(+val), voltar);
    } else if (partes[0] === 'analise' && tipo === 't') {
      destacar(document.getElementById('t-' + val));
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
    <span>Atualizado em ${g ? fmtData(g[0]) + ' às ' + g[1] : '-'}. O site se monta sozinho a partir das análises e bases do analista.</span>
    <span>Todo número traz a base de onde veio e a data do dado.</span></div>`;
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
