/* Motor de gráficos do site: desenha em SVG, no navegador, a partir do graficos.json de cada análise.
   Tipos: barras, halteres, empilhadas, linhas, pontos, mapa, blocos e calculadora. Edite aqui, não em site/. */
(function () {
  'use strict';
  const COR = { azul: '#257de0', laranja: '#f47230', verde: '#00a07f', roxo: '#8a5cd6', rosa: '#c2417c', cinza: '#aab2bd', escuro: '#12408a', claro: '#9dc8f7' };
  const FILA = ['azul', 'laranja', 'verde', 'roxo', 'rosa'];
  const TINTA = '#14213a', SUB = '#5a6679', GRADE = '#e6eaf0', FONTE = "'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif";
  const cor = (c, i) => COR[c] || c || COR[FILA[(i || 0) % FILA.length]];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n1 = (v) => Math.round(v * 10) / 10;

  // ------------------------------------------------------------ números e textos
  function num(v, casas) { return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(v); }
  function fmt(v, f) {
    f = f || {};
    if (v == null || isNaN(v)) return 'sem dado';
    const a = Math.abs(v), sinal = v < 0 ? '−' : (f.sinal && v > 0 ? '+' : '');
    let corpo;
    if (f.curto && a >= 1e4) {
      const [d, um, varios] = a >= 1e12 ? [1e12, 'trilhão', 'trilhões'] : a >= 1e9 ? [1e9, 'bilhão', 'bilhões'] : a >= 1e6 ? [1e6, 'milhão', 'milhões'] : [1e3, 'mil', 'mil'];
      corpo = num(a / d, a / d < 100 && d > 1e3 ? 1 : 0).replace(/,0$/, '') + ' ' + (a / d < 2 ? um : varios);
    } else {
      const casas = f.casas != null ? f.casas : (Number.isInteger(v) ? 0 : 1);
      if (casas === 0 && a > 0 && a < 0.5) return 'menos de ' + (f.pre || '') + '1' + (f.pos || '');
      corpo = num(a, casas);
    }
    return sinal + (f.pre || '') + corpo + (f.pos || '');
  }
  const tela = document.createElement('canvas').getContext('2d');
  function largura(t, tam, peso) { tela.font = `${peso || 400} ${tam}px ${FONTE}`; return tela.measureText(String(t)).width; }
  function quebrar(t, larg, tam, peso) {
    const saida = [];
    String(t).split('\n').forEach((parte) => {
      let linha = '';
      parte.split(' ').forEach((p) => {
        const nova = linha ? linha + ' ' + p : p;
        if (linha && largura(nova, tam, peso) > larg) { saida.push(linha); linha = p; } else linha = nova;
      });
      saida.push(linha);
    });
    return saida;
  }
  function txt(x, y, t, o) {
    o = o || {};
    return `<text x="${n1(x)}" y="${n1(y)}" font-size="${o.tam || 13}" font-weight="${o.peso || 400}" fill="${o.cor || TINTA}" text-anchor="${o.anc || 'start'}"${o.halo ? ' stroke="#fff" stroke-width="4" paint-order="stroke" stroke-linejoin="round"' : ''}>${esc(t)}</text>`;
  }
  const multi = (x, y, linhas, o) => linhas.map((l, i) => txt(x, y + i * (((o || {}).tam || 13) * 1.25), l, o)).join('');
  function barraDir(x0, x1, y, h, c, extra) { // ponta arredondada no lado do valor
    const r = Math.min(4, Math.abs(x1 - x0), h / 2), s = x1 >= x0 ? 1 : -1;
    return `<path fill="${c}" ${extra || ''} d="M${n1(x0)},${n1(y)}H${n1(x1 - s * r)}q${s * r},0 ${s * r},${r}V${n1(y + h - r)}q0,${r} ${-s * r},${r}H${n1(x0)}Z"/>`;
  }
  function passos(a, b, n) {
    const bruto = (b - a) / Math.max(1, n), p = Math.pow(10, Math.floor(Math.log10(bruto)));
    const k = [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= bruto) || 10 * p;
    const L = [];
    for (let v = Math.ceil(a / k - 1e-9) * k; v <= b + k * 1e-6; v += k) L.push(Math.abs(v) < k * 1e-9 ? 0 : +v.toPrecision(12));
    return L;
  }
  const dica = (titulo, linhas) => `<b>${esc(titulo)}</b>` + linhas.map(([c, nome, v]) => `<span>${c ? `<i style="background:${c}"></i>` : ''}${nome ? esc(nome) + ' ' : ''}<strong>${esc(v)}</strong></span>`).join('');
  const valores = (it) => (Array.isArray(it.v) ? it.v : [it.v]);
  const nomesSeries = (s) => (s.series || []).map((x, i) => (typeof x === 'string' ? { nome: x, cor: (s.cores || [])[i] } : x));

  // ------------------------------------------------------------ rótulo à esquerda ou em cima
  function colunaRotulos(itens, W, tam) {
    const estreito = W < 560;
    if (estreito) return { estreito, larg: 0, linhas: itens.map((it) => quebrar(it.r, W - 8, tam, it.forte ? 700 : 400)) };
    const max = Math.min(W * 0.36, Math.max(...itens.map((it) => largura(it.r, tam, it.forte ? 700 : 400))) + 4);
    return { estreito, larg: max + 14, linhas: itens.map((it) => quebrar(it.r, max, tam, it.forte ? 700 : 400)) };
  }
  function rotulo(it, L, i, y, alt, tam) {
    const o = { tam, peso: it.forte ? 700 : 400 };
    if (L.estreito) return multi(0, y + tam, L.linhas[i], o);
    const n = L.linhas[i].length;
    return multi(L.larg - 14, y + alt / 2 + tam * 0.36 - (n - 1) * tam * 0.625, L.linhas[i], Object.assign(o, { anc: 'end' }));
  }

  // ------------------------------------------------------------ barras deitadas
  function barras(s, W, est) {
    const S = nomesSeries(s), usa = S.length ? S.map((_, i) => i).filter((i) => !est.fora.has(i)) : [0];
    const itens = s.itens, tam = W < 560 ? 14 : 14, L = colunaRotulos(itens, W, tam), f = s.formato;
    const todos = itens.flatMap((it) => usa.map((k) => valores(it)[k])).filter((v) => v != null);
    let mx = Math.max(0, ...todos, s.max || 0), mn = Math.min(0, ...todos);
    if (s.ref) mx = Math.max(mx, s.ref.v);
    const folgaD = Math.max(...todos.filter((v) => v >= 0).map((v) => largura(fmt(v, f), 13, 700)), 10) + 10;
    const folgaE = mn < 0 ? Math.max(...todos.filter((v) => v < 0).map((v) => largura(fmt(v, f), 13, 700))) + 10 : 0;
    const x0 = L.larg + folgaE, x1 = W - folgaD, px = (v) => x0 + ((v - mn) / ((mx - mn) || 1)) * (x1 - x0);
    const hb = usa.length > 1 ? 17 : 24;
    let y = s.ref ? 24 : 4, g = '', dicas = [], topoRef = y - 4;
    itens.forEach((it, i) => {
      if (it.grupo) { y += i ? 12 : 0; g += txt(0, y + 13, it.grupo, { tam: 13, peso: 700, cor: SUB }); y += 24; }
      const acima = L.estreito ? L.linhas[i].length * tam * 1.25 + 5 : 0, alt = usa.length * hb + (usa.length - 1) * 2;
      const altTotal = Math.max(alt, L.estreito ? 0 : L.linhas[i].length * tam * 1.25);
      g += rotulo(it, L, i, y, altTotal, tam);
      let yb = y + acima + (altTotal - alt) / 2;
      usa.forEach((k) => {
        const v = valores(it)[k], c = cor(it.cor && !S.length ? it.cor : (S[k] || {}).cor || (S.length ? null : s.cor), k);
        if (v == null) g += txt(px(0) + 6, yb + hb / 2 + 4.5, 'sem dado', { tam: 12, cor: SUB });
        else {
          if (Math.abs(px(v) - px(0)) > 0.4) g += barraDir(px(0), px(v), yb, hb, c);
          g += txt(px(v) + (v < 0 ? -6 : 6), yb + hb / 2 + 4.7, fmt(v, f), { tam: 13, peso: 700, anc: v < 0 ? 'end' : 'start', halo: true });
        }
        yb += hb + 2;
      });
      const fim = y + acima + altTotal;
      dicas.push(dica(it.r.replace(/\n/g, ' '), usa.map((k) => [cor(it.cor && !S.length ? it.cor : (S[k] || {}).cor || (S.length ? null : s.cor), k), (S[k] || {}).nome || '', fmt(valores(it)[k], f)]).concat(it.info ? [['', it.info, '']] : [])));
      g += `<rect data-d="${i}" x="0" y="${n1(y - 5)}" width="${W}" height="${n1(fim - y + 10)}" fill="transparent"/>`;
      y = fim + (L.estreito ? 14 : usa.length > 1 ? 15 : 10);
    });
    const H = y;
    let frente = '';
    if (mn < 0) frente += `<line x1="${n1(px(0))}" x2="${n1(px(0))}" y1="${topoRef}" y2="${H - 6}" stroke="${COR.cinza}"/>`;
    if (s.ref) {
      const xr = px(s.ref.v), lw = largura(s.ref.texto, 12) / 2;
      frente += `<line x1="${n1(xr)}" x2="${n1(xr)}" y1="18" y2="${H - 6}" stroke="${SUB}" stroke-dasharray="4 4"/>` + txt(Math.min(Math.max(xr, lw), W - lw), 12, s.ref.texto, { tam: 12, cor: SUB, anc: 'middle' });
    }
    return { svg: g.replace(/(<rect data-d)/, frente + '$1'), H, dicas };
  }

  // ------------------------------------------------------------ dois pontos por linha
  function halteres(s, W) {
    const S = nomesSeries(s), itens = s.itens, tam = 14, L = colunaRotulos(itens, W, tam), f = s.formato;
    const todos = itens.flatMap((it) => it.v), a = Math.min(...todos), b = Math.max(...todos), folga = Math.max(largura(fmt(a, f), 13, 700), largura(fmt(b, f), 13, 700)) + 18;
    const px = (v) => L.larg + folga + ((v - a) / ((b - a) || 1)) * (W - L.larg - 2 * folga);
    let y = 4, g = '', dicas = [];
    itens.forEach((it, i) => {
      const acima = L.estreito ? L.linhas[i].length * tam * 1.25 + 4 : 0, alt = Math.max(22, L.estreito ? 0 : L.linhas[i].length * tam * 1.25), yc = y + acima + alt / 2;
      g += rotulo(it, L, i, y, alt, tam);
      const [va, vb] = it.v, c0 = cor((S[0] || {}).cor, 0), c1 = cor((S[1] || {}).cor, 1), esq = va <= vb;
      g += `<line x1="${n1(px(va))}" x2="${n1(px(vb))}" y1="${n1(yc)}" y2="${n1(yc)}" stroke="#cfd6df" stroke-width="3"/>`;
      g += `<circle cx="${n1(px(vb))}" cy="${n1(yc)}" r="7" fill="${c1}" stroke="#fff" stroke-width="2"/><circle cx="${n1(px(va))}" cy="${n1(yc)}" r="7" fill="${c0}" stroke="#fff" stroke-width="2"/>`;
      g += txt(px(va) + (esq ? -12 : 12), yc + 4.6, fmt(va, f), { tam: 13, peso: 700, anc: esq ? 'end' : 'start' }) + txt(px(vb) + (esq ? 12 : -12), yc + 4.6, fmt(vb, f), { tam: 13, peso: 700, cor: SUB, anc: esq ? 'start' : 'end' });
      dicas.push(dica(it.r.replace(/\n/g, ' '), [[c0, S[0].nome, fmt(va, f)], [c1, S[1].nome, fmt(vb, f)]].concat(it.info ? [['', it.info, '']] : [])));
      g += `<rect data-d="${i}" x="0" y="${n1(y - 4)}" width="${W}" height="${n1(acima + alt + 8)}" fill="transparent"/>`;
      y += acima + alt + (L.estreito ? 12 : 9);
    });
    return { svg: g, H: y, dicas };
  }

  // ------------------------------------------------------------ partes de um todo
  function empilhadas(s, W, est) {
    const S = nomesSeries(s), usa = S.map((_, i) => i).filter((i) => !est.fora.has(i)), itens = s.itens, tam = 14, L = colunaRotulos(itens, W, tam), f = s.formato;
    const soma = (it) => usa.reduce((t, k) => t + (it.v[k] || 0), 0), mx = s.cheia ? 0 : Math.max(...itens.map(soma));
    let y = 4, g = '', dicas = [];
    itens.forEach((it, i) => {
      const acima = L.estreito ? L.linhas[i].length * tam * 1.25 + 5 : 0, alt = Math.max(30, L.estreito ? 0 : L.linhas[i].length * tam * 1.25), total = s.cheia ? soma(it) : mx;
      g += rotulo(it, L, i, y, alt, tam);
      let x = L.larg;
      usa.forEach((k) => {
        const v = it.v[k] || 0, w = (v / (total || 1)) * (W - L.larg), c = cor(S[k].cor, k);
        if (w > 0.5) {
          g += `<rect x="${n1(x)}" y="${n1(y + acima + (alt - 30) / 2)}" width="${n1(Math.max(1, w - 2))}" height="30" rx="2" fill="${c}"/>`;
          const t = fmt(v, f);
          if (w > largura(t, 13, 700) + 8) g += txt(x + (w - 2) / 2, y + acima + (alt - 30) / 2 + 20, t, { tam: 13, peso: 700, anc: 'middle', cor: ['cinza', 'claro'].includes(S[k].cor) || k === 1 && !S[k].cor ? TINTA : '#fff' });
        }
        x += w;
      });
      dicas.push(dica(it.r.replace(/\n/g, ' '), usa.map((k) => [cor(S[k].cor, k), S[k].nome, fmt(it.v[k], f)])));
      g += `<rect data-d="${i}" x="0" y="${n1(y - 4)}" width="${W}" height="${n1(acima + alt + 8)}" fill="transparent"/>`;
      y += acima + alt + 14;
    });
    return { svg: g, H: y, dicas };
  }

  // ------------------------------------------------------------ linhas no tempo
  const rotX = (s, i) => (s.xr ? s.xr[i] : String(s.x[i]));
  function linhas(s, W, est, op) {
    const f = s.formato, usa = s.linhas.map((_, i) => i).filter((i) => !est.fora.has(i));
    const [i0, i1] = est.janela || [0, s.x.length - 1], xs = s.x, dentro = (i) => i >= i0 && i <= i1;
    const vs = usa.flatMap((k) => s.linhas[k].v.filter((v, i) => v != null && dentro(i)));
    if (!vs.length) return { svg: txt(8, 24, 'Ligue uma linha na legenda para ver o gráfico.', { cor: SUB }), H: 40, dicas: [] };
    let a = Math.min(...vs), b = Math.max(...vs);
    (s.refs || []).forEach((r) => { a = Math.min(a, r.v); b = Math.max(b, r.v); });
    if (!s.semZero && a > 0) a = 0;
    if (s.max != null && !est.janela) b = Math.max(b, s.max);
    const H = op.alto ? Math.max(320, op.alto) : W < 560 ? 320 : 390, marks = passos(a, b, 5);
    if (marks[marks.length - 1] < b) marks.push(marks[marks.length - 1] + (marks[1] - marks[0]));
    if (marks[0] > a) marks.unshift(marks[0] - (marks[1] - marks[0]));
    a = marks[0]; b = marks[marks.length - 1];
    const fe = Object.assign({}, f, { casas: marks.every(Number.isInteger) ? 0 : 1 });
    const rot = marks.map((v) => fmt(v, fe)), esq = Math.max(...rot.map((t) => largura(t, 12))) + 10;
    const fimNomes = W >= 640 && s.linhas.length > 1 && usa.length <= 6, dir = fimNomes ? Math.min(W * 0.26, Math.max(...usa.map((k) => largura(s.linhas[k].nome, 13, 700))) + 16) : 18;
    const topo = 22, base = H - 30, px = (x) => esq + ((x - xs[i0]) / ((xs[i1] - xs[i0]) || 1)) * (W - esq - dir), py = (v) => base - ((v - a) / ((b - a) || 1)) * (base - topo);
    let g = '';
    marks.forEach((v, i) => { g += `<line x1="${n1(esq)}" x2="${n1(W - dir)}" y1="${n1(py(v))}" y2="${n1(py(v))}" stroke="${v === 0 ? '#b9c1cc' : GRADE}"/>` + txt(esq - 8, py(v) + 4, rot[i], { tam: 12, cor: SUB, anc: 'end' }); });
    if (s.projetado) {
      const xp = px(Math.max(s.projetado, xs[i0]));
      if (s.projetado < xs[i1]) g += `<rect x="${n1(xp)}" y="${topo}" width="${n1(Math.max(0, W - dir - xp))}" height="${base - topo}" fill="#f3f5f9"/>` + txt(Math.min(xp + 6, W - dir - 60), topo + 14, 'projeção', { tam: 12, cor: SUB });
    }
    const anos = passos(xs[i0], xs[i1], Math.max(2, Math.floor((W - esq - dir) / 70))).filter((x) => Number.isInteger(x));
    (anos.length >= 2 ? anos : [xs[i0], xs[i1]]).forEach((x) => { g += txt(px(x), H - 10, s.xr && !Number.isInteger(x) ? rotX(s, xs.indexOf(x)) : Math.floor(x), { tam: 12, cor: SUB, anc: 'middle' }); });
    (s.refs || []).forEach((r) => { g += `<line x1="${n1(esq)}" x2="${n1(W - dir)}" y1="${n1(py(r.v))}" y2="${n1(py(r.v))}" stroke="${SUB}" stroke-dasharray="4 4"/>` + txt(W - dir - 4, py(r.v) - 6, r.texto, { tam: 12, cor: SUB, anc: 'end', halo: true }); });
    (s.verticais || []).filter((r) => r.x >= xs[i0] && r.x <= xs[i1]).forEach((r) => { const lado = px(r.x) > W * 0.55; g += `<line x1="${n1(px(r.x))}" x2="${n1(px(r.x))}" y1="${topo}" y2="${base}" stroke="${SUB}" stroke-dasharray="4 4"/>` + multi(px(r.x) + (lado ? -6 : 6), topo + 12, quebrar(r.texto, 130, 12), { tam: 12, cor: SUB, anc: lado ? 'end' : 'start', halo: true }); });
    const fins = [];
    usa.forEach((k) => {
      const l = s.linhas[k], c = cor(l.cor, k);
      let d = '', solto = true, ult = null;
      l.v.forEach((v, i) => { if (v == null || !dentro(i)) { if (v == null && !l.ligar) solto = true; return; } d += `${solto ? 'M' : 'L'}${n1(px(xs[i]))},${n1(py(v))}`; solto = false; ult = i; });
      g += `<path d="${d}" fill="none" stroke="${c}" stroke-width="${l.fina ? 1.8 : 2.6}" stroke-linejoin="round" stroke-linecap="round"${l.tracejado ? ' stroke-dasharray="6 5"' : ''}/>`;
      if (l.v.filter((v) => v != null).length <= 14) l.v.forEach((v, i) => { if (v != null && dentro(i)) g += `<circle cx="${n1(px(xs[i]))}" cy="${n1(py(v))}" r="3.5" fill="${c}" stroke="#fff" stroke-width="1.2"/>`; });
      if (ult != null) fins.push({ k, c, y: py(l.v[ult]), x: px(xs[ult]) });
    });
    if (fimNomes) {
      fins.sort((p, q) => p.y - q.y);
      fins.forEach((p, i) => { p.yt = i ? Math.max(p.y, fins[i - 1].yt + 17) : p.y; });
      for (let i = fins.length - 1, lim = base; i >= 0; i--) { fins[i].yt = Math.min(fins[i].yt, lim); lim = fins[i].yt - 17; }
      fins.forEach((p) => { g += `<circle cx="${n1(p.x)}" cy="${n1(p.y)}" r="4" fill="${p.c}" stroke="#fff" stroke-width="1.5"/>` + multi(W - dir + 10, p.yt + 4.5, [s.linhas[p.k].nome], { tam: 13, peso: 700 }); });
    }
    (s.marcas || []).forEach((m) => {
      const i = xs.indexOf(m.x), l = s.linhas[m.serie || 0];
      if (i < 0 || !dentro(i) || est.fora.has(m.serie || 0) || l.v[i] == null) return;
      const X = px(xs[i]), Y = py(l.v[i]), t = m.texto || `${rotX(s, i)}: ${fmt(l.v[i], f)}`, lw = largura(t, 13, 700) / 2;
      g += `<circle cx="${n1(X)}" cy="${n1(Y)}" r="5" fill="${cor(l.cor, m.serie || 0)}" stroke="#fff" stroke-width="2"/>` + txt(Math.min(Math.max(X, lw + 2), W - lw - 2), Y + (m.baixo ? 22 : -12), t, { tam: 13, peso: 700, anc: 'middle', halo: true });
    });
    const dicas = xs.map((x, i) => dica(rotX(s, i), usa.filter((k) => s.linhas[k].v[i] != null).map((k) => [cor(s.linhas[k].cor, k), s.linhas.length > 1 ? s.linhas[k].nome : '', fmt(s.linhas[k].v[i], f)])));
    g += `<g class="mira" style="display:none"><line y1="${topo}" y2="${base}" stroke="${TINTA}" stroke-opacity=".35"/>${usa.map((k) => `<circle data-k="${k}" r="4.5" fill="${cor(s.linhas[k].cor, k)}" stroke="#fff" stroke-width="2"/>`).join('')}</g><rect data-mira x="${n1(esq)}" y="0" width="${n1(W - esq - dir)}" height="${H}" fill="transparent"/>`;
    return {
      svg: g, H, dicas,
      perto(x) { let m = -1, d = 1e9; for (let i = i0; i <= i1; i++) { if (!usa.some((k) => s.linhas[k].v[i] != null)) continue; const q = Math.abs(px(xs[i]) - x); if (q < d) { d = q; m = i; } } return m; },
      mirar(svg, i) {
        const m = svg.querySelector('.mira'); m.style.display = '';
        const X = px(xs[i]), li = m.querySelector('line'); li.setAttribute('x1', X); li.setAttribute('x2', X);
        m.querySelectorAll('circle').forEach((c) => { const v = s.linhas[+c.dataset.k].v[i]; c.style.display = v == null ? 'none' : ''; if (v != null) { c.setAttribute('cx', X); c.setAttribute('cy', py(v)); } });
      },
    };
  }

  // ------------------------------------------------------------ nuvem de pontos
  function pontos(s, W, est, op) {
    const H = op.alto ? Math.max(360, op.alto) : W < 560 ? 380 : 470, ex = s.eixoX, ey = s.eixoY, lx = (v) => (ex.log ? Math.log10(v) : v);
    const X = s.pontos.map((p) => lx(p.x)), Y = s.pontos.map((p) => p.y);
    let a = ex.min != null ? lx(ex.min) : Math.min(...X), b = ex.max != null ? lx(ex.max) : Math.max(...X), c = ey.min != null ? ey.min : Math.min(...Y), d = ey.max != null ? ey.max : Math.max(...Y);
    const marks = passos(c, d, 5), esq = Math.max(...marks.map((v) => largura(fmt(v, ey.formato), 12))) + 10, topo = 34, base = H - 48;
    const px = (v) => esq + ((lx(v) - a) / (b - a)) * (W - esq - 16), py = (v) => base - ((v - c) / (d - c)) * (base - topo);
    let g = txt(0, 14, ey.titulo, { tam: 12.5, cor: SUB }) + txt(W - 4, H - 6, ex.titulo + (ex.log && largura(ex.titulo, 12.5) + 160 < W ? ' (cada traço multiplica)' : '') + ' →', { tam: 12.5, cor: SUB, anc: 'end' });
    marks.forEach((v) => { g += `<line x1="${n1(esq)}" x2="${W - 8}" y1="${n1(py(v))}" y2="${n1(py(v))}" stroke="${GRADE}"/>` + txt(esq - 8, py(v) + 4, fmt(v, ey.formato), { tam: 12, cor: SUB, anc: 'end' }); });
    (ex.marcas || passos(a, b, 5)).forEach((v) => { if (lx(v) >= a - 1e-9 && lx(v) <= b + 1e-9) g += txt(px(v), base + 18, fmt(v, ex.formato), { tam: 12, cor: SUB, anc: 'middle' }); });
    if (s.tendencia) { const [m, k] = s.tendencia, y0 = m * a + k, y1 = m * b + k; g += `<line x1="${n1(esq)}" x2="${W - 16}" y1="${n1(py(y0))}" y2="${n1(py(y1))}" stroke="${COR.cinza}" stroke-width="2" stroke-dasharray="6 5"/>`; }
    const ordem = s.pontos.map((p, i) => i).sort((p, q) => (s.pontos[p].nome ? 1 : 0) - (s.pontos[q].nome ? 1 : 0));
    const usados = [];
    ordem.forEach((i) => { const p = s.pontos[i]; g += `<circle data-d="${i}" cx="${n1(px(p.x))}" cy="${n1(py(p.y))}" r="${p.nome ? 7 : 5}" fill="${cor(p.cor || (p.nome ? 'azul' : 'cinza'))}" fill-opacity="${p.nome ? 1 : 0.75}" stroke="#fff" stroke-width="1.5"/>`; });
    ordem.filter((i) => s.pontos[i].nome).sort((p, q) => (s.pontos[q].cor ? 1 : 0) - (s.pontos[p].cor ? 1 : 0)).forEach((i) => {
      const p = s.pontos[i], t = p.r, lw = largura(t, 12.5, 700), X0 = px(p.x), Y0 = py(p.y), dirt = X0 + 11 + lw < W;
      const cx = dirt ? X0 + 11 : X0 - 11 - lw;
      if (usados.some((u) => Math.abs(u.y - Y0) < 14 && cx < u.x + u.w + 4 && cx + lw + 4 > u.x)) return;
      usados.push({ x: cx, y: Y0, w: lw });
      g += txt(cx, Y0 + 4.5, t, { tam: 12.5, peso: 700, halo: true });
    });
    return { svg: g, H, dicas: s.pontos.map((p) => dica(p.r, [['', ey.nome || ey.titulo, fmt(p.y, ey.formato)], ['', ex.nome || ex.titulo, fmt(p.x, ex.formato)]])), solto: true };
  }

  // ------------------------------------------------------------ mapa dos estados
  const TONS = ['#dbeafc', '#b6d5f8', '#84b9f3', '#4a97e8', '#2370cd', '#175099', '#0e3566'];
  const NOMES_UF = { AC: 'Acre', AL: 'Alagoas', AM: 'Amazonas', AP: 'Amapá', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MG: 'Minas Gerais', MS: 'Mato Grosso do Sul', MT: 'Mato Grosso', PA: 'Pará', PB: 'Paraíba', PE: 'Pernambuco', PI: 'Piauí', PR: 'Paraná', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RO: 'Rondônia', RR: 'Roraima', RS: 'Rio Grande do Sul', SC: 'Santa Catarina', SE: 'Sergipe', SP: 'São Paulo', TO: 'Tocantins' };
  function mapa(s, W, est) {
    const M = window.MAPA_UF, q = s.quadros[est.quadro == null ? s.quadros.length - 1 : est.quadro], f = s.formato, lim = s.cortes;
    const tom = (v) => TONS[lim.filter((k) => v >= k).length];
    const larg = Math.min(W, 620), k = larg / M.l, H = M.a * k + 44, off = (W - larg) / 2, siglas = Object.keys(M.p);
    let g = `<g transform="translate(${n1(off)},0) scale(${k.toFixed(4)})">`;
    siglas.forEach((u, i) => { g += `<path data-d="${i}" d="${M.p[u]}" fill="${q.v[u] == null ? '#eef1f5' : tom(q.v[u])}" stroke="#fff" stroke-width="${n1(1.4 / k)}" stroke-linejoin="round"/>`; });
    g += '</g>';
    siglas.forEach((u) => {
      if (['DF', 'SE', 'AL', 'PB', 'RN', 'ES', 'RJ', 'PE'].includes(u)) return;
      const [x, y] = M.c[u], esc_ = lim.filter((c) => q.v[u] >= c).length;
      g += `<g pointer-events="none">${txt(off + x * k, y * k + 1, u, { tam: 11, peso: 700, anc: 'middle', cor: esc_ > 2 ? '#fff' : TINTA })}${txt(off + x * k, y * k + 14, fmt(q.v[u], f), { tam: 11, anc: 'middle', cor: esc_ > 2 ? '#fff' : TINTA })}</g>`;
    });
    const w = Math.min(64, W / (lim.length + 1.2)), xL = (W - w * (lim.length + 1)) / 2, yL = H - 34;
    for (let i = 0; i <= lim.length; i++) {
      g += `<rect x="${n1(xL + i * w)}" y="${n1(yL)}" width="${n1(w - 2)}" height="10" fill="${TONS[i]}"/>`;
      if (i < lim.length) g += txt(xL + (i + 1) * w - 1, yL + 24, fmt(lim[i], { casas: 0 }), { tam: 11.5, cor: SUB, anc: 'middle' });
    }
    const ordem = siglas.filter((u) => q.v[u] != null).sort((p, r) => q.v[r] - q.v[p]);
    return { svg: g, H, solto: true, dicas: siglas.map((u) => dica(NOMES_UF[u], s.quadros.map((z) => ['', z.nome + ':', fmt(z.v[u], f)]).concat([['', '', `${ordem.indexOf(u) + 1}º maior em ${q.nome}`]]))) };
  }

  // ------------------------------------------------------------ blocos (área proporcional), com zoom por grupo
  function encaixar(itens, x, y, w, h) { // divide o retângulo em blocos perto do quadrado
    const total = itens.reduce((t, i) => t + i.v, 0), L = itens.slice().sort((a, b) => b.v - a.v), saida = [];
    let area = (w * h) / (total || 1);
    while (L.length) {
      const deitado = w >= h, lado = deitado ? h : w;
      let linha = [], soma = 0, pior = Infinity;
      while (L.length) {
        const s = soma + L[0].v * area, esp = s / lado, novo = Math.max(...linha.concat(L[0]).map((i) => { const c = (i.v * area) / esp; return Math.max(esp / c, c / esp); }));
        if (novo > pior && linha.length) break;
        pior = novo; soma = s; linha.push(L.shift());
      }
      const esp = soma / lado;
      let p = deitado ? y : x;
      linha.forEach((i) => { const c = (i.v * area) / esp; saida.push(Object.assign({ item: i }, deitado ? { x, y: p, w: esp, h: c } : { x: p, y, w: c, h: esp })); p += c; });
      if (deitado) { x += esp; w -= esp; } else { y += esp; h -= esp; }
    }
    return saida;
  }
  function blocos(s, W, est, op) {
    const H = op.alto ? Math.max(380, op.alto) : W < 560 ? 520 : 560, f = s.formato, abre = est.grupo;
    const grupos = abre == null ? encaixar(s.grupos.map((g, i) => ({ v: g.v, g, i })), 0, 0, W, H) : [{ item: { g: s.grupos[abre], i: abre }, x: 0, y: 0, w: W, h: H }];
    let g = '', dicas = [];
    grupos.forEach((b) => {
      const gr = b.item.g, cab = b.h > 60 && b.w > 90 ? 26 : 0, tem = gr.partes && gr.partes.length;
      const di = dicas.push(dica(gr.r, [['', '', fmt(gr.v, f)]].concat(gr.info ? [['', gr.info, '']] : []))) - 1;
      const clica = tem && abre == null ? ` data-grupo="${b.item.i}" style="cursor:zoom-in"` : '';
      g += `<rect data-d="${di}"${clica} x="${n1(b.x)}" y="${n1(b.y)}" width="${n1(Math.max(1, b.w - 3))}" height="${n1(Math.max(1, b.h - 3))}" fill="${tem ? '#14213a' : cor(gr.cor, b.item.i)}"/>`;
      if (cab || (!tem && b.h > 24)) {
        let t = gr.r + (tem ? '' : ''), larg = b.w - 14;
        const linhasT = tem ? [t] : quebrar(t, larg, 14, 700).concat((gr.info || '').split('. ').flatMap((x) => quebrar(x, larg, 12)));
        if (!tem && linhasT.some((l) => largura(l, 14, 700) > b.w - 6)) { /* bloco estreito: o texto fica só na dica */ } else if (tem) { while (t.length > 3 && largura(t, 13, 700) > larg) t = t.slice(0, -2); g += `<g pointer-events="none">${txt(b.x + 8, b.y + 18, t === gr.r ? t : t.trim() + '…', { tam: 13, peso: 700, cor: '#fff' })}</g>`; } else g += `<g pointer-events="none">${linhasT.slice(0, Math.floor((b.h - 8) / 18)).map((l, i) => txt(b.x + 9, b.y + 22 + i * 18, l, { tam: i ? 12 : 14, peso: i ? 400 : 700, cor: '#fff' })).join('')}</g>`;
      }
      if (tem) {
        encaixar(gr.partes, b.x + 2, b.y + (cab || 2), b.w - 6, b.h - (cab || 2) - 4).forEach((p) => {
          const it = p.item, c = cor(it.cor), clara = ['cinza', 'claro', '#f7c3a3'].includes(it.cor);
          const dj = dicas.push(dica(it.r, [['', '', fmt(it.v, f)]].concat(it.info ? [['', it.info, '']] : []).concat([['', 'em: ' + gr.r, '']]))) - 1;
          g += `<rect data-d="${dj}"${clica} x="${n1(p.x)}" y="${n1(p.y)}" width="${n1(Math.max(0.6, p.w - 1.5))}" height="${n1(Math.max(0.6, p.h - 1.5))}" fill="${c}"/>`;
          const L = quebrar(it.r, p.w - 10, 12, 700), cabe = L.every((l) => largura(l, 12, 700) <= p.w - 8);
          if (cabe && p.h > L.length * 15 + 20) g += `<g pointer-events="none">${L.map((l, i) => txt(p.x + 6, p.y + 16 + i * 15, l, { tam: 12, peso: 700, cor: clara ? TINTA : '#fff' })).join('')}${txt(p.x + 6, p.y + 16 + L.length * 15, it.curto || fmt(it.v, f), { tam: 12, cor: clara ? TINTA : '#fff' })}</g>`;
        });
      }
    });
    return { svg: g, H, dicas, solto: true };
  }
  const TIPOS = { barras, halteres, empilhadas, linhas, pontos, mapa, blocos };

  // ------------------------------------------------------------ calculadoras
  function calculadora(el, s) {
    const lerNum = (i) => { const v = parseFloat(String(i.value).replace(/\./g, '').replace(',', '.')); return isNaN(v) ? 0 : v; };
    const campo = (id, rot, v, pre) => `<label class="calc-campo"><span>${esc(rot)}</span><span class="calc-caixa">${pre ? `<i>${pre}</i>` : ''}<input id="${id}" inputmode="decimal" value="${v}"></span></label>`;
    if (s.calc === 'renda') {
      el.innerHTML = `<div class="calc-form">${campo('c-renda', 'Renda da casa por mês, somando todos', '5.000', 'R$')}${campo('c-gente', 'Quantas pessoas vivem dela', '3', '')}</div><div class="calc-saida" aria-live="polite"></div><div class="calc-graf"></div>`;
      const r = el.querySelector('#c-renda'), g = el.querySelector('#c-gente');
      const posicao = (tab, v) => { let i = 0; while (i < tab.length && tab[i][1] <= v) i++; if (!i) return 0; if (i === tab.length) return tab[i - 1][0]; const [p0, v0] = tab[i - 1], [p1, v1] = tab[i]; return p0 + ((v - v0) / ((v1 - v0) || 1)) * (p1 - p0); };
      const fazer = () => {
        const pc = lerNum(r) / Math.max(1, lerNum(g)), br = Math.min(99.9, posicao(s.brasil, pc)), md = Math.min(99.9, posicao(s.mundo, pc / s.reais_por_dolar_dia));
        const frase = (p) => (p >= 99 ? 'mais de 99' : p < 1 ? 'menos de 1' : num(Math.floor(p), 0));
        el.querySelector('.calc-saida').innerHTML = `<div><small>Por pessoa</small><b>R$ ${num(pc, 0)}</b><span>por mês</span></div><div><small>No Brasil</small><b>${frase(br)} de cada 100</b><span>pessoas vivem com menos que isso</span></div><div><small>No mundo</small><b>${frase(md)} de cada 100</b><span>pessoas vivem com menos que isso (conta aproximada)</span></div>`;
        const G = { tipo: 'barras', itens: [{ r: 'Você no Brasil', v: Math.floor(br) }, { r: 'Você no mundo', v: Math.floor(md), cor: 'verde' }], max: 100, formato: { casas: 0 }, ref: { v: 50, texto: 'meio da fila' } };
        const W = el.clientWidth || 600, d = barras(G, W, { fora: new Set() });
        el.querySelector('.calc-graf').innerHTML = `<svg width="${W}" height="${d.H}" viewBox="0 0 ${W} ${d.H}" font-family="${FONTE.replace(/"/g, "'")}">${d.svg}</svg>`;
      };
      [r, g].forEach((i) => i.addEventListener('input', fazer)); fazer();
    } else {
      el.innerHTML = `<div class="calc-form">${campo('c-ini', 'Sua idade hoje', '25', '')}${campo('c-fim', 'Idade em que quer ter o valor', '60', '')}${campo('c-alvo', 'Quanto quer ter, em dinheiro de hoje', '842.000', 'R$')}${campo('c-taxa', 'Ganho por ano acima da inflação, em %', '3', '')}</div><div class="calc-saida" aria-live="polite"></div>`;
      const I = ['ini', 'fim', 'alvo', 'taxa'].map((x) => el.querySelector('#c-' + x));
      const fazer = () => {
        const [ini, fim, alvo, taxa] = I.map(lerNum), m = Math.max(0, Math.round((fim - ini) * 12)), i = Math.pow(1 + taxa / 100, 1 / 12) - 1;
        const pm = m ? (i ? (alvo * i) / (Math.pow(1 + i, m) - 1) : alvo / m) : 0;
        el.querySelector('.calc-saida').innerHTML = m ? `<div><small>Guardar por mês</small><b>R$ ${num(Math.round(pm / 10) * 10, 0)}</b><span>durante ${num(m / 12, 0)} anos</span></div><div><small>Sai do seu bolso</small><b>R$ ${num(pm * m, 0)}</b><span>no total</span></div><div><small>Vem dos juros</small><b>R$ ${num(Math.max(0, alvo - pm * m), 0)}</b><span>se o ganho se mantiver</span></div>` : '<div><span>A idade final precisa ser maior que a de hoje.</span></div>';
      };
      I.forEach((i) => i.addEventListener('input', fazer)); fazer();
    }
  }

  // ------------------------------------------------------------ tabela e arquivo com os números
  function tabela(s) {
    const S = nomesSeries(s), f = s.formato, c = (v) => (v == null ? '' : fmt(v, f));
    if (s.tipo === 'linhas') return { cab: ['', ...s.linhas.map((l) => l.nome)], lin: s.x.map((x, i) => [rotX(s, i), ...s.linhas.map((l) => c(l.v[i]))]).filter((l) => l.slice(1).some(Boolean)) };
    if (s.tipo === 'pontos') return { cab: ['', s.eixoX.nome || s.eixoX.titulo, s.eixoY.nome || s.eixoY.titulo], lin: s.pontos.slice().sort((a, b) => b.y - a.y).map((p) => [p.r, fmt(p.x, s.eixoX.formato), fmt(p.y, s.eixoY.formato)]) };
    if (s.tipo === 'mapa') { const q = s.quadros, u = q[q.length - 1].v; return { cab: ['Estado', ...q.map((x) => x.nome)], lin: Object.keys(u).sort((a, b) => u[b] - u[a]).map((k) => [NOMES_UF[k], ...q.map((x) => c(x.v[k]))]) }; }
    if (s.tipo === 'blocos') return { cab: ['Grupo', 'Parte', 'Tamanho', 'Detalhe'], lin: s.grupos.flatMap((g) => [[g.r, 'total', c(g.v), g.info || '']].concat((g.partes || []).map((p) => [g.r, p.r, c(p.v), p.info || '']))) };
    if (s.tipo === 'calculadora') return null;
    return { cab: ['', ...(S.length ? S.map((x) => x.nome) : ['Valor'])], lin: s.itens.map((it) => [it.r.replace(/\n/g, ' '), ...valores(it).map(c)]) };
  }
  function baixar(blob, nome) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  function baixarImagem(s, est) {
    const W = 900, d = TIPOS[s.tipo](s, W - 60, est, {}), T = quebrar(s.titulo, W - 60, 22, 700), U = quebrar(s.sub || '', W - 60, 14), F = quebrar('Fonte: ' + (s.fonte || '') + (s.nota ? '. ' + s.nota : ''), W - 60, 12);
    const S = s.linhas || nomesSeries(s), leg = S.length > 1 ? 30 : 0, y0 = 28 + T.length * 28 + U.length * 18 + 14 + leg, H = y0 + d.H + 22 + F.length * 16 + 10;
    let g = multi(30, 40, T, { tam: 22, peso: 700 }) + multi(30, 40 + T.length * 28 - 4, U, { tam: 14, cor: SUB }), x = 30;
    if (leg) S.forEach((l, i) => { g += `<rect x="${x}" y="${y0 - 26}" width="12" height="12" rx="2" fill="${cor(l.cor, i)}"/>` + txt(x + 18, y0 - 15, l.nome, { tam: 13 }); x += largura(l.nome, 13) + 40; });
    g += `<g transform="translate(30,${y0})">${d.svg}</g>` + multi(30, y0 + d.H + 24, F, { tam: 12, cor: SUB });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="${FONTE.replace(/"/g, "'")}"><rect width="100%" height="100%" fill="#fff"/>${g}</svg>`;
    const im = new Image();
    im.onload = () => { const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const x2 = c.getContext('2d'); x2.scale(2, 2); x2.drawImage(im, 0, 0); c.toBlob((b) => baixar(b, s.id + '.png'), 'image/png'); };
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  function baixarNumeros(s) {
    const t = tabela(s), q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    baixar(new Blob(['\ufeff' + [t.cab, ...t.lin].map((l) => l.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), s.id + '.csv');
  }

  // ------------------------------------------------------------ montagem na página
  let balao = null;
  function mostrarBalao(html, x, y) {
    if (!balao) { balao = document.createElement('div'); balao.className = 'gr-balao'; balao.setAttribute('role', 'status'); document.body.appendChild(balao); }
    balao.innerHTML = html; balao.style.display = 'block';
    const w = balao.offsetWidth, h = balao.offsetHeight;
    balao.style.left = Math.max(8, Math.min(x + 14, window.innerWidth - w - 8)) + 'px';
    balao.style.top = (y - h - 14 < 8 ? y + 18 : y - h - 14) + 'px';
  }
  const esconder = () => { if (balao) balao.style.display = 'none'; };
  window.addEventListener('scroll', esconder, { passive: true });
  window.addEventListener('hashchange', esconder);

  function montar(el, s, op) {
    op = op || {};
    const est = { fora: new Set(), quadro: null, grupo: null, janela: null };
    const S = s.linhas || nomesSeries(s), calc = s.tipo === 'calculadora', longa = s.tipo === 'linhas' && s.x.length > 24;
    el.classList.add('gr');
    el.innerHTML = `<div class="gr-cab"><h3>${esc(s.titulo)}</h3>${s.sub ? `<p>${esc(s.sub)}</p>` : ''}</div>
      ${S.length > 1 ? `<div class="gr-legenda">${S.map((l, i) => `<button type="button" data-serie="${i}" aria-pressed="true"><i style="background:${cor(l.cor, i)}"></i>${esc(l.nome)}</button>`).join('')}</div>` : ''}
      ${s.quadros && s.quadros.length > 1 ? `<div class="gr-quadros">${s.quadros.map((q, i) => `<button type="button" data-quadro="${i}" class="${i === s.quadros.length - 1 ? 'ativo' : ''}">${esc(q.nome)}</button>`).join('')}</div>` : ''}
      ${s.tipo === 'blocos' && s.grupos.some((g) => g.partes) ? '<div class="gr-quadros"><button type="button" data-voltar hidden>← Ver todos os grupos</button><span class="gr-dica">Toque num grupo para abrir</span></div>' : ''}
      <div class="gr-palco"></div>
      ${longa ? `<div class="gr-periodo"><span>De <output></output></span><div class="gr-trilho"><input type="range" aria-label="Início do período" min="0" max="${s.x.length - 1}" value="0"><input type="range" aria-label="Fim do período" min="0" max="${s.x.length - 1}" value="${s.x.length - 1}"></div><span>até <output></output></span></div>` : ''}
      <div class="gr-tabela" hidden></div>
      <div class="gr-pe">${s.nota ? `<p>${esc(s.nota)}</p>` : ''}${s.fonte ? `<p>Fonte: ${esc(s.fonte)}</p>` : ''}
      <div class="gr-acoes">${op.ampliar ? '<button type="button" data-a="ampliar">Ampliar</button>' : ''}${calc ? '' : '<button type="button" data-a="tabela" aria-expanded="false">Ver números</button><button type="button" data-a="imagem">Baixar imagem</button><button type="button" data-a="csv">Baixar números</button>'}</div></div>`;
    const palco = el.querySelector('.gr-palco');
    if (calc) { calculadora(palco, s); const b = el.querySelector('[data-a=ampliar]'); if (b) b.remove(); return; }
    let d = null, W = 0;
    function desenhar() {
      const w = Math.floor(palco.clientWidth);
      if (!w) return;
      W = w; d = TIPOS[s.tipo](s, W, est, op);
      palco.innerHTML = `<svg width="${W}" height="${Math.ceil(d.H)}" viewBox="0 0 ${W} ${Math.ceil(d.H)}" role="img" aria-label="${esc(s.titulo)}" font-family="${FONTE.replace(/"/g, "'")}">${d.svg}</svg>`;
    }
    const mover = (e) => {
      const svg = palco.querySelector('svg'); if (!svg || !d) return;
      if (d.perto) {
        const i = d.perto(e.clientX - svg.getBoundingClientRect().left);
        if (i >= 0) { d.mirar(svg, i); mostrarBalao(d.dicas[i], e.clientX, e.clientY); }
        return;
      }
      const a = e.target.closest('[data-d]');
      palco.querySelectorAll('.sobre').forEach((x) => x.classList.remove('sobre'));
      if (a) { a.classList.add('sobre'); mostrarBalao(d.dicas[+a.dataset.d], e.clientX, e.clientY); } else esconder();
    };
    palco.addEventListener('pointermove', mover);
    palco.addEventListener('pointerdown', mover);
    palco.addEventListener('pointerleave', () => { esconder(); const m = palco.querySelector('.mira'); if (m) m.style.display = 'none'; palco.querySelectorAll('.sobre').forEach((x) => x.classList.remove('sobre')); });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'), gr = e.target.closest('[data-grupo]');
      if (gr) { est.grupo = +gr.dataset.grupo; el.querySelector('[data-voltar]').hidden = false; el.querySelector('.gr-dica').hidden = true; esconder(); desenhar(); return; }
      if (!b) return;
      if (b.dataset.serie != null) { const i = +b.dataset.serie; if (est.fora.has(i)) est.fora.delete(i); else if (est.fora.size < S.length - 1) est.fora.add(i); b.setAttribute('aria-pressed', !est.fora.has(i)); desenhar(); }
      if (b.dataset.quadro != null) { est.quadro = +b.dataset.quadro; el.querySelectorAll('[data-quadro]').forEach((x) => x.classList.toggle('ativo', x === b)); desenhar(); }
      if (b.dataset.voltar != null) { est.grupo = null; b.hidden = true; el.querySelector('.gr-dica').hidden = false; desenhar(); }
      const a = b.dataset.a;
      if (a === 'ampliar') op.ampliar();
      if (a === 'imagem') baixarImagem(s, est);
      if (a === 'csv') baixarNumeros(s);
      if (a === 'tabela') {
        const t = el.querySelector('.gr-tabela'), abrir = t.hidden;
        if (abrir && !t.innerHTML) { const T = tabela(s); t.innerHTML = `<table><thead><tr>${T.cab.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${T.lin.map((l) => `<tr>${l.map((c, i) => (i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table>`; }
        t.hidden = !abrir; b.setAttribute('aria-expanded', abrir); b.textContent = abrir ? 'Esconder números' : 'Ver números';
      }
    });
    if (longa) {
      const [r0, r1] = el.querySelectorAll('.gr-periodo input'), [o0, o1] = el.querySelectorAll('.gr-periodo output');
      const mudar = (e) => {
        let a = +r0.value, b = +r1.value; const min = 4;
        if (b - a < min) { if (e && e.target === r0) { a = Math.max(0, b - min); r0.value = a; } else { b = Math.min(s.x.length - 1, a + min); r1.value = b; } }
        est.janela = a === 0 && b === s.x.length - 1 ? null : [a, b]; o0.textContent = rotX(s, a); o1.textContent = rotX(s, b);
        if (e) desenhar();
      };
      r0.addEventListener('input', mudar); r1.addEventListener('input', mudar); mudar();
    }
    desenhar();
    if (window.ResizeObserver) new ResizeObserver(() => { if (Math.floor(palco.clientWidth) !== W) desenhar(); }).observe(palco);
  }

  // ------------------------------------------------------------ miniatura para os cartões (só a forma, sem texto)
  function mini(s) {
    const W = 320, H = 150, m = 14; let g = '';
    const S = nomesSeries(s);
    if (s.tipo === 'linhas') {
      const vs = s.linhas.flatMap((l) => l.v.filter((v) => v != null)), a = s.semZero ? Math.min(...vs) : Math.min(0, ...vs), b = Math.max(...vs), x0 = s.x[0], x1 = s.x[s.x.length - 1];
      s.linhas.forEach((l, k) => { let d = '', solto = true; l.v.forEach((v, i) => { if (v == null) return; d += `${solto ? 'M' : 'L'}${n1(m + ((s.x[i] - x0) / (x1 - x0)) * (W - 2 * m))},${n1(H - m - ((v - a) / ((b - a) || 1)) * (H - 2 * m))}`; solto = false; }); g += `<path d="${d}" fill="none" stroke="${cor(l.cor, k)}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`; });
      g = `<line x1="${m}" x2="${W - m}" y1="${H - m}" y2="${H - m}" stroke="#cfd6df"/>` + g;
    } else if (s.tipo === 'barras' || s.tipo === 'empilhadas' || s.tipo === 'halteres') {
      const n = Math.min(s.itens.length, S.length > 1 && s.tipo === 'barras' ? 4 : 7), L = s.itens.slice(0, n), alt = (H - 2 * m) / n;
      const vs = L.flatMap(valores).filter((v) => v != null), soma = Math.max(...L.map((it) => valores(it).reduce((t, v) => t + (v || 0), 0)));
      const mx = s.tipo === 'empilhadas' ? soma : Math.max(...vs, 0), mn = s.tipo === 'halteres' ? Math.min(...vs) - (Math.max(...vs) - Math.min(...vs)) * 0.05 : Math.min(...vs, 0), px = (v) => m + ((v - mn) / ((mx - mn) || 1)) * (W - 2 * m);
      L.forEach((it, i) => {
        const y = m + i * alt, V = valores(it);
        if (s.tipo === 'halteres') g += `<line x1="${n1(px(V[0]))}" x2="${n1(px(V[1]))}" y1="${n1(y + alt / 2)}" y2="${n1(y + alt / 2)}" stroke="#cfd6df" stroke-width="3"/><circle cx="${n1(px(V[0]))}" cy="${n1(y + alt / 2)}" r="5.5" fill="${cor(S[0].cor, 0)}"/><circle cx="${n1(px(V[1]))}" cy="${n1(y + alt / 2)}" r="5.5" fill="${cor(S[1].cor, 1)}"/>`;
        else if (s.tipo === 'empilhadas') { let x = m; V.forEach((v, k) => { const w = (v / soma) * (W - 2 * m); g += `<rect x="${n1(x)}" y="${n1(y + 3)}" width="${n1(Math.max(0, w - 1.5))}" height="${n1(alt - 6)}" fill="${cor(S[k].cor, k)}"/>`; x += w; }); } else { const h = (alt - 6) / V.length; V.forEach((v, k) => { if (v != null) g += barraDir(px(0), px(v), y + 3 + k * h, Math.max(2, h - 1.5), cor(it.cor && !S.length ? it.cor : (S[k] || {}).cor || (S.length ? null : s.cor), k)); }); }
      });
    } else if (s.tipo === 'pontos') {
      const lx = (v) => (s.eixoX.log ? Math.log10(v) : v), X = s.pontos.map((p) => lx(p.x)), Y = s.pontos.map((p) => p.y), a = Math.min(...X), b = Math.max(...X), c = Math.min(...Y), d = Math.max(...Y);
      s.pontos.forEach((p) => { g += `<circle cx="${n1(m + ((lx(p.x) - a) / (b - a)) * (W - 2 * m))}" cy="${n1(H - m - ((p.y - c) / (d - c)) * (H - 2 * m))}" r="${p.nome ? 5.5 : 4}" fill="${cor(p.cor || (p.nome ? 'azul' : 'cinza'))}" fill-opacity=".85"/>`; });
    } else if (s.tipo === 'mapa') {
      const M = window.MAPA_UF, k = (H - 10) / M.a, q = s.quadros[s.quadros.length - 1].v;
      g = `<g transform="translate(${n1((W - M.l * k) / 2)},5) scale(${k.toFixed(4)})">${Object.keys(M.p).map((u) => `<path d="${M.p[u]}" fill="${TONS[s.cortes.filter((c) => q[u] >= c).length]}" stroke="#fff" stroke-width="5"/>`).join('')}</g>`;
    } else if (s.tipo === 'blocos') {
      encaixar(s.grupos.map((x, i) => ({ v: x.v, g: x, i })), m, m, W - 2 * m, H - 2 * m).forEach((b) => { (b.item.g.partes ? encaixar(b.item.g.partes, b.x, b.y, b.w - 3, b.h - 3) : [Object.assign({}, b, { w: b.w - 2, h: b.h - 2, item: { cor: b.item.g.cor || FILA[b.item.i] } })]).forEach((p) => { g += `<rect x="${n1(p.x)}" y="${n1(p.y)}" width="${n1(Math.max(0.5, p.w - 1.2))}" height="${n1(Math.max(0.5, p.h - 1.2))}" fill="${cor(p.item.cor)}"/>`; }); });
    } else {
      g = `<rect x="70" y="22" width="180" height="106" rx="12" fill="#fff" stroke="${COR.azul}" stroke-width="3"/><rect x="86" y="38" width="148" height="24" rx="5" fill="#dbeafc"/>${[0, 1, 2, 3].map((i) => `<rect x="${86 + i * 38}" y="74" width="30" height="16" rx="4" fill="${COR.azul}" fill-opacity="${0.35 + i * 0.2}"/><rect x="${86 + i * 38}" y="98" width="30" height="16" rx="4" fill="${COR.cinza}" fill-opacity="${0.35 + i * 0.15}"/>`).join('')}`;
    }
    return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true" preserveAspectRatio="xMidYMid meet">${g}</svg>`;
  }
  window.Graficos = { montar, mini, formatar: fmt };
})();
