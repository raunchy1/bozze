/* Negozio dell'usato DEB — vitrina, borsa e ordine. Dati su Supabase (tabelle deb_*). */
(function () {
'use strict';
var CFG = {
  url: 'https://ntcofaxoxjvzovkqgypy.supabase.co',
  key: 'sb_publishable_tCgLTY5zUUG2M1wsUi0iSw_ErBATyaM',
  wa: '393890434162'
};
var PAGINA = document.body.getAttribute('data-pagina');
var app = document.getElementById('app');
var NB = ' ';

/* ---------- utilità ---------- */
var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); };
var euro = function (v) { v = Number(v || 0); return (v % 1 ? v.toFixed(2).replace('.', ',') : String(v)) + NB + '€'; };
var param = function (k) { return new URLSearchParams(location.search).get(k); };
var foto = function (u) { u = String(u || ''); return u.replace(/^\/deb\//, '/'); };
var toast = function (t) {
  document.querySelectorAll('.toast').forEach(function (x) { x.remove(); });
  var d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = t;
  document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2800);
};
var api = function (path, opz) {
  opz = opz || {};
  return fetch(CFG.url + '/rest/v1/' + path, {
    method: opz.method || 'GET',
    headers: {apikey: CFG.key, Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json'},
    body: opz.body ? JSON.stringify(opz.body) : undefined,
    cache: 'no-store'
  }).then(function (r) {
    return r.text().then(function (t) {
      var j = t ? JSON.parse(t) : null;
      if (!r.ok) { var e = new Error((j && (j.message || j.hint)) || ('Errore ' + r.status)); e.dati = j; throw e; }
      return j;
    });
  });
};
var IMPOSTAZIONI = {spedizione_costo: 7, soglia_gratis: 50, mappa_zoom: 15, regalo_costo: 1, ferie: 0};
var TESTI = {indirizzo: 'Via Roma 12, Anela (SS)', mappa: 'Via Roma 12, Anela (SS)', orari: '', instagram: 'deb_anela', ferie_messaggio: ''};
var applicaTesti = function () {
  var ind = TESTI.indirizzo || 'Via Roma 12, Anela (SS)';
  document.querySelectorAll('[data-indirizzo]').forEach(function (el) { el.textContent = ind; });
  var ig = String(TESTI.instagram || '').trim().replace(/^@+/, '');
  document.querySelectorAll('[data-ig]').forEach(function (a) {
    if (!ig) { a.hidden = true; if (a.nextSibling && a.nextSibling.nodeName === 'BR') a.nextSibling.remove(); return; }
    a.href = 'https://www.instagram.com/' + encodeURIComponent(ig) + '/'; a.textContent = 'Instagram: @' + ig;
  });
  var q = TESTI.mappa || ind;
  var link = document.getElementById('link-indicazioni');
  if (link) link.href = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(q);
  var orari = document.getElementById('dove-orari');
  if (orari) { orari.textContent = TESTI.orari || ''; orari.hidden = !TESTI.orari; }
  var box = document.getElementById('dove-mappa');
  if (box) {
    if (!q) { box.hidden = true; box.innerHTML = ''; }
    else {
      box.hidden = false;
      box.innerHTML = '<iframe title="Mappa: ' + esc(ind) + '" src="https://www.google.com/maps?q=' + encodeURIComponent(q) + '&z=' + (IMPOSTAZIONI.mappa_zoom || 15) + '&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>';
    }
  }
};
var impostazioni = function () {
  return api('deb_settings?select=key,value').then(function (r) {
    (r || []).forEach(function (x) {
      if (x.key === 'whatsapp') { CFG.wa = x.value.replace(/\D/g, ''); return; }
      if (x.key in IMPOSTAZIONI) { IMPOSTAZIONI[x.key] = Number(x.value); return; }
      if (x.key in TESTI) TESTI[x.key] = x.value;
    });
    applicaTesti();
  }).catch(function () { applicaTesti(); });
};
var categorie = function () { return api('deb_categories?select=id,nome,slug,ordine,parent_id&attivo=eq.true&order=ordine.asc'); };
var radici = function (cats) { return cats.filter(function (c) { return !c.parent_id; }); };
var figli = function (cats, id) { return cats.filter(function (c) { return c.parent_id === id; }); };
var famiglia = function (cats, id) {
  var out = [id];
  var giro = function (pid) { cats.forEach(function (c) { if (c.parent_id === pid && out.indexOf(c.id) < 0) { out.push(c.id); giro(c.id); } }); };
  giro(id); return out;
};
var padreDi = function (cats, c) { return c && c.parent_id ? cats.filter(function (x) { return x.id === c.parent_id; })[0] : null; };
var CAMPI = 'id,titolo,descrizione,prezzo,condizione,dettaglio,foto,quantita,riassortimento,stato,categoria_id,ordine,created_at,privato';
var articoli = function (filtro) { return api('deb_products?select=' + CAMPI + (filtro || '') + '&order=stato.asc,created_at.desc,ordine.asc'); };
var stockEff = function (a) { return a.quantita > 0 ? a.quantita : (a.riassortimento > 0 ? a.riassortimento : 0); };
var disponibile = function (a) { return a.stato === 'disponibile' && stockEff(a) > 0; };
var pezziTxt = function (a) { var n = stockEff(a); return n > 1 ? n + ' pezzi disponibili' : (n === 1 ? '1 pezzo disponibile' : ''); };
var sfondo = function (f) { return f ? ' style="--f:url(\'' + esc(foto(f)).replace(/'/g, '%27') + '\')"' : ''; };

/* ---------- borsa (sul telefono del cliente) ---------- */
var CHIAVE = 'deb-borsa-v1';
var borsa = function () { try { return JSON.parse(localStorage.getItem(CHIAVE)) || []; } catch (e) { return []; } };
var salvaBorsa = function (b) { localStorage.setItem(CHIAVE, JSON.stringify(b)); aggiornaContatore(); };
var aggiungi = function (id, qty) {
  var b = borsa(); var r = b.filter(function (x) { return x.id === id; })[0];
  if (r) r.qty = Math.min(20, r.qty + (qty || 1)); else b.push({id: id, qty: qty || 1});
  salvaBorsa(b);
};
var aggiornaContatore = function () {
  var n = borsa().reduce(function (s, x) { return s + x.qty; }, 0);
  document.querySelectorAll('[data-contatore]').forEach(function (el) { el.textContent = n; el.classList.toggle('pieno', n > 0); });
};
var spedizione = function (sub, consegna) {
  if (consegna === 'ritiro') return 0;
  return sub >= IMPOSTAZIONI.soglia_gratis ? 0 : IMPOSTAZIONI.spedizione_costo;
};

/* ---------- pezzi di pagina ---------- */
var scheda = function (a) {
  var esaurito = !disponibile(a);
  var f = (a.foto && a.foto[0]) || '';
  return '<a class="art' + (esaurito ? ' esaurito' : '') + '" href="articolo.html?id=' + a.id + '">' +
    '<div class="ph"' + sfondo(f) + '>' + (f ? '<img src="' + esc(foto(f)) + '" alt="' + esc(a.titolo) + '" loading="lazy" decoding="async" width="600" height="750">' : '') +
    (esaurito ? '<span class="venduto">Venduto</span>' : '') + '</div>' +
    '<div class="t">' + esc(a.titolo) + '</div><div class="p num">' + euro(a.prezzo) + '</div><div class="c">' + esc(a.condizione) + '</div>' +
    (!esaurito && stockEff(a) > 1 ? '<div><span class="pezzi">' + stockEff(a) + ' pezzi disponibili</span></div>' : '') +
    '<div class="chi ' + (a.privato ? 'privato' : 'negozio') + '">' + (a.privato ? 'Venduto da un privato' : 'Venduto da DEB') + '</div></a>';
};
var errore = function (msg) { app.innerHTML = '<div class="w"><p class="caricamento">' + esc(msg) + '</p></div>'; };
var errRete = 'Non riusciamo a caricare gli articoli. Controllate la connessione e ricaricate la pagina.';

/* ---------- pagine ---------- */
var home = function () {
  Promise.all([categorie(), articoli(), impostazioni()]).then(function (r) {
    var cats = r[0], arts = r[1];
    var disp = arts.filter(disponibile);
    var COL = ['#E6197E', '#1E8FE0', '#2EA043', '#F47B00', '#7B3FE4', '#13A89E', '#E53935', '#C2185B'];
    var fila = document.getElementById('cat-fila');
    fila.className = 'cat-pillole';
    fila.innerHTML = cats.filter(function (c) { return !c.parent_id; }).map(function (c, k) {
      return '<a style="--cc:' + COL[k % COL.length] + '" href="catalogo.html?c=' + encodeURIComponent(c.slug) + '">' + esc(c.nome) + '</a>';
    }).join('');
    document.getElementById('fatti').innerHTML =
      '<div><b class="num">' + euro(IMPOSTAZIONI.spedizione_costo) + '</b><span>Spedizione</span></div>' +
      '<div><b>Spedizione gratis</b><span>se superi i ' + euro(IMPOSTAZIONI.soglia_gratis) + ' di spesa</span></div>' +
      '<div><b class="num">3–4 giorni</b><span>Consegna in Italia</span></div>' +
      '<div><b>Anela</b><span>Ritiro in negozio</span></div>';
    document.getElementById('arrivi').innerHTML = disp.slice(0, 4).map(scheda).join('');
    pubblicita();
    document.getElementById('n-articoli').textContent = disp.length + ' articoli disponibili';
  }).catch(function () { document.getElementById('arrivi').innerHTML = '<p class="vuoto">' + errRete + '</p>'; });
};

/* ---------- pubblicità (spazi a pagamento gestiti dal pannello) ---------- */
var linkSicuro = function (u) { u = String(u || '').trim(); return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; };
var pubblicita = function () {
  var box = document.getElementById('pubb'); if (!box) return;
  api('deb_ads?select=id,nome,testo,foto,link,telefono&order=ordine.asc,id.asc').then(function (r) {
    r = (r || []).filter(function (x) { return x.nome; });
    if (!r.length) return;
    box.innerHTML = r.map(function (x) {
      var link = linkSicuro(x.link), tel = String(x.telefono || '').replace(/[^\d+]/g, '');
      var f = linkSicuro(x.foto);
      var dom = link ? link.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '') : '';
      return '<article class="pubb-card">' +
        (f ? '<div class="pubb-foto"><img src="' + esc(f) + '" alt="' + esc(x.nome) + '" loading="lazy"></div>' : '') +
        '<div class="pubb-testo"><b>' + esc(x.nome) + '</b>' + (x.testo ? '<p>' + esc(x.testo) + '</p>' : '') +
        '<div class="pubb-az">' + (link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener sponsored">' + esc(/instagram\.com/i.test(link) ? 'Instagram' : /facebook\.com/i.test(link) ? 'Facebook' : (dom.length > 28 ? 'Visita il sito' : dom)) + '</a>' : '') +
        (tel ? '<a href="tel:' + esc(tel) + '">Chiama ' + esc(x.telefono) + '</a>' : '') + '</div></div></article>';
    }).join('');
    document.getElementById('pubblicita').hidden = false;
  }).catch(function () {});
};

/* ---------- ricerca ---------- */
var senzaAccenti = function (s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
};
var cercaIn = function (dati, testo) {
  var t = senzaAccenti(testo);
  if (!t) return {cats: [], arts: []};
  var parole = t.split(' ').filter(Boolean);
  var punti = function (a, catNome) {
    var s = senzaAccenti([a.titolo, a.descrizione, a.condizione, a.dettaglio, catNome].join(' '));
    var p = 0;
    parole.forEach(function (w) { if (s.indexOf(w) !== -1) p++; });
    return p;
  };
  var nomeDi = function (id) { var c = dati.cats.filter(function (x) { return x.id === id; })[0]; return c ? c.nome : ''; };
  var arts = dati.arts.filter(disponibile).map(function (a) { return {a: a, p: punti(a, nomeDi(a.categoria_id))}; })
    .filter(function (x) { return x.p > 0; })
    .sort(function (x, y) { return y.p - x.p || Number(x.a.prezzo) - Number(y.a.prezzo); })
    .map(function (x) { return x.a; });
  var cats = dati.cats.filter(function (c) {
    var s = senzaAccenti(c.nome);
    return parole.every(function (w) { return s.indexOf(w) !== -1; });
  });
  return {cats: cats, arts: arts};
};
var INDICE = null;
var caricaIndice = function () {
  if (INDICE) return Promise.resolve(INDICE);
  return Promise.all([categorie(), articoli()]).then(function (r) { INDICE = {cats: r[0], arts: r[1]}; return INDICE; });
};
var avviaCerca = function () {
  var form = document.getElementById('f-cerca');
  var input = document.getElementById('q');
  var box = document.getElementById('sug');
  if (!form || !input || !box) return;
  var timer = null;
  var nascondi = function () { box.hidden = true; box.innerHTML = ''; };
  var mostra = function (testo) {
    if (!testo || testo.length < 2) return nascondi();
    caricaIndice().then(function (dati) {
      var r = cercaIn(dati, testo);
      if (!r.arts.length && !r.cats.length) {
        box.innerHTML = '<div class="vuoto-sug">Nessun risultato per «' + esc(testo) + '».</div>';
        box.hidden = false; return;
      }
      var html = '';
      if (r.cats.length) {
        html += '<div class="tipo">Categorie</div>' + r.cats.slice(0, 3).map(function (c) {
          return '<a href="catalogo.html?c=' + encodeURIComponent(c.slug) + '">' + esc(c.nome) + '</a>';
        }).join('');
      }
      if (r.arts.length) {
        html += '<div class="tipo">Articoli</div>' + r.arts.slice(0, 5).map(function (a) {
          var f = (a.foto && a.foto[0]) || '';
          return '<a href="articolo.html?id=' + a.id + '">' + (f ? '<img src="' + esc(foto(f)) + '" alt="">' : '') +
            '<span>' + esc(a.titolo) + '<br><b class="num">' + euro(a.prezzo) + '</b></span></a>';
        }).join('');
      }
      box.innerHTML = html;
      box.hidden = false;
    }).catch(function () { nascondi(); });
  };
  input.addEventListener('input', function () {
    clearTimeout(timer);
    var v = input.value.trim();
    timer = setTimeout(function () { mostra(v); }, 160);
  });
  input.addEventListener('focus', function () { if (input.value.trim().length >= 2) mostra(input.value.trim()); });
  input.addEventListener('keydown', function (e) { if (e.key === 'Escape') nascondi(); });
  document.addEventListener('click', function (e) { if (!form.contains(e.target)) nascondi(); });
  form.addEventListener('submit', function () { nascondi(); });
};

/* ---------- contatore visite (una volta per sessione al giorno) ---------- */
var contaVisita = function () {
  try {
    var k = 'deb-visita-' + new Date().toISOString().slice(0, 10);
    if (sessionStorage.getItem(k)) return;
    sessionStorage.setItem(k, '1');
    api('rpc/deb_visita', {method: 'POST', body: {}}).catch(function () {});
  } catch (e) {}
};

/* ---------- nome nel header ---------- */
var segnaCliente = function () {
  try {
    var c = JSON.parse(localStorage.getItem('deb-cliente') || 'null');
    var l = document.getElementById('link-conto');
    if (c && c.nome && l) { l.textContent = String(c.nome).split(' ')[0]; l.setAttribute('aria-label', 'Il mio conto'); }
  } catch (e) {}
};

var catalogo = function () {
  var slug = param('c');
  var q = (param('q') || '').trim();
  Promise.all([categorie(), articoli()]).then(function (r) {
    var cats = r[0], arts = r[1];
    var cat = cats.filter(function (c) { return c.slug === slug; })[0];
    var ids = cat ? famiglia(cats, cat.id) : null;
    var tutti = !cat && !q;
    var lista = (cat ? arts.filter(function (a) { return ids.indexOf(a.categoria_id) !== -1; }) : arts).filter(disponibile);
    var nTutti = arts.filter(disponibile).length;
    var titolo = cat ? cat.nome : 'Ultimi 10 articoli';
    var padre = padreDi(cats, cat);
    var catTrovate = [];
    if (q) {
      var res = cercaIn({cats: cats, arts: arts}, q);
      lista = res.arts;
      catTrovate = res.cats;
      cat = null; padre = null;
      titolo = 'Risultati per «' + q + '»';
    }
    if (tutti) { lista = lista.slice(0, 10); }
    document.title = titolo + ' · Negozio dell’usato DEB';
    var conArticoli = function (c) { var f = famiglia(cats, c.id); return arts.some(function (a) { return disponibile(a) && f.indexOf(a.categoria_id) !== -1; }); };
    var top = radici(cats);
    var sotto = cat ? figli(cats, (padre || cat).id) : [];
    var nCat = function (c) { var f = famiglia(cats, c.id); return arts.filter(function (a) { return disponibile(a) && f.indexOf(a.categoria_id) !== -1; }); };
    /* pagina Compra: sotto gli ultimi 10, tutte le categorie una sotto l'altra (anche quelle ancora vuote) */
    var COLORI = ['#E6197E', '#1E8FE0', '#2EA043', '#F47B00', '#7B3FE4', '#13A89E', '#E53935', '#C2185B'];
    var piene = top.filter(function (c) { return nCat(c).length; });
    var vuote = top.filter(function (c) { return !nCat(c).length; });
    var blocchi = tutti ? '<section class="tutte-cat" aria-labelledby="h-tutte"><h2 id="h-tutte">Tutte le categorie</h2>' + piene.map(function (c, k) {
      var l = nCat(c), col = COLORI[k % COLORI.length];
      return '<div class="cat-blocco" style="--cc:' + col + '"><div class="cat-testa"><a href="catalogo.html?c=' + encodeURIComponent(c.slug) + '"><b>' + esc(c.nome) + '</b></a>' +
        '<span class="cat-n num">' + (l.length === 1 ? '1 articolo' : l.length + ' articoli') + '</span>' +
        '<a class="cat-tutti" href="catalogo.html?c=' + encodeURIComponent(c.slug) + '">Vedi tutti →</a></div>' +
        '<div class="cat-striscia">' + l.slice(0, 5).map(scheda).join('') +
        (l.length < 5 ? '<a class="cat-promo" style="--span:' + (5 - Math.min(l.length, 5)) + '" href="' + (l.length < 3 ? 'account.html#vendi' : 'catalogo.html?c=' + encodeURIComponent(c.slug)) + '">' +
          (l.length < 3 ? '<b>Hai qualcosa da vendere in ' + esc(c.nome) + '?</b><span>Mettilo in vendita da noi e ricevi il 70% del prezzo →</span>' : '<b>Vedi tutto in ' + esc(c.nome) + '</b><span>Nuovi articoli ogni settimana →</span>') + '</a>' : '') +
        '</div></div>';
    }).join('') +
      (vuote.length ? '<h2 class="tit-arrivo">In arrivo nel negozio</h2><p class="mut" style="margin:-2px 0 12px">Stiamo caricando i nuovi articoli: torna a trovarci presto.</p><div class="cat-tessere">' + vuote.map(function (c, k) {
        return '<a class="cat-tessera" style="--cc:' + COLORI[(k + piene.length) % COLORI.length] + '" href="catalogo.html?c=' + encodeURIComponent(c.slug) + '"><b>' + esc(c.nome) + '</b><span>Nuovi articoli in arrivo</span></a>';
      }).join('') + '</div>' : '') + '</section>' : '';
    var briciole = '<a href="./">Home</a> › ' + (padre ? '<a href="catalogo.html?c=' + encodeURIComponent(padre.slug) + '">' + esc(padre.nome) + '</a> › ' : '') + (q ? 'Cerca' : esc(titolo));
    var nDisp = lista.filter(disponibile).length;
    app.innerHTML = '<div class="w"><div class="briciole">' + briciole + '</div>' +
      '<h1 class="tit-pag">' + esc(titolo) + '</h1>' +
      (q ? '<p class="mut" style="margin-top:-6px">' + nDisp + (nDisp === 1 ? ' articolo trovato' : ' articoli trovati') +
        ' · <a href="catalogo.html">vedi tutti gli articoli</a></p>' : '') +
      (catTrovate.length ? '<div class="sottofiltri" aria-label="Categorie che corrispondono">' + catTrovate.slice(0, 4).map(function (c) {
        return '<a href="catalogo.html?c=' + encodeURIComponent(c.slug) + '">' + esc(c.nome) + '</a>';
      }).join('') + '</div>' : '') +
      '<div class="filtri"><nav aria-label="Reparti"><a href="catalogo.html"' + (!cat && !q ? ' aria-current="page"' : '') + '>Ultimi 10</a>' +
      top.map(function (c) {
        var attivo = cat && famiglia(cats, c.id).indexOf(cat.id) !== -1;
        return '<a href="catalogo.html?c=' + encodeURIComponent(c.slug) + '"' + (attivo ? ' aria-current="page"' : '') + '>' + esc(c.nome) + '</a>';
      }).join('') +
      '</nav><span class="mut num" style="font-size:14px;white-space:nowrap">' + (tutti ? nTutti : nDisp) + ' disponibili</span></div>' +
      (sotto.length ? '<div class="sottofiltri" aria-label="Sottocategorie">' + sotto.map(function (c) {
        var attivo = cat.id === c.id;
        return '<a href="catalogo.html?c=' + encodeURIComponent(c.slug) + '"' + (attivo ? ' aria-current="page"' : '') + '>' + esc(c.nome) + '</a>';
      }).join('') + '</div>' : '') +
      (lista.length ? '<div class="griglia">' + lista.map(scheda).join('') + '</div>' :
        (q ? '<p class="vuoto">Nessun articolo per «' + esc(q) + '». Prova con una parola più semplice, oppure <a href="catalogo.html">guarda tutti gli articoli</a>.</p>' :
          '<p class="vuoto">In questo reparto per ora non ci sono articoli. Torna a trovarci presto.</p>')) + blocchi + '</div>';
  }).catch(function () { errore(errRete); });
};

var articolo = function () {
  var id = Number(param('id'));
  Promise.all([api('deb_products?select=' + CAMPI + '&id=eq.' + id), categorie(), impostazioni()]).then(function (r) {
    var a = r[0] && r[0][0];
    if (!a) return errore('Questo articolo non c’è più. Forse è stato venduto: guarda gli altri nel negozio.');
    var cats = r[1];
    var cat = cats.filter(function (c) { return c.id === a.categoria_id; })[0];
    var padre = padreDi(cats, cat);
    document.title = a.titolo + ' · Negozio dell’usato DEB';
    var md = document.querySelector('meta[name=description]'); if (md) md.content = a.descrizione.slice(0, 155);
    var disp = disponibile(a);
    var fotos = (a.foto || []).filter(Boolean);
    app.innerHTML = '<div class="w"><div class="scheda"><div class="galleria">' +
      '<div class="grande" id="grande"' + sfondo(fotos[0]) + '>' + (fotos[0] ? '<img id="foto-grande" src="' + esc(foto(fotos[0])) + '" alt="' + esc(a.titolo) + '" width="900" height="1125">' : '') + '</div>' +
      (fotos.length > 1 ? '<div class="miniature">' + fotos.map(function (f, i) {
        return '<button type="button" data-foto="' + esc(foto(f)) + '" aria-pressed="' + (i === 0) + '" aria-label="Foto ' + (i + 1) + '"><img src="' + esc(foto(f)) + '" alt="" width="136" height="136"></button>';
      }).join('') + '</div>' : '') + '</div>' +
      '<div class="info"><div class="mut" style="font-size:14px">' + (padre ? '<a href="catalogo.html?c=' + encodeURIComponent(padre.slug) + '">' + esc(padre.nome) + '</a> › ' : '') + (cat ? '<a href="catalogo.html?c=' + encodeURIComponent(cat.slug) + '">' + esc(cat.nome) + '</a>' : '') + '</div>' +
      '<h1>' + esc(a.titolo) + '</h1><div class="prezzo num">' + euro(a.prezzo) + '</div>' +
      '<p class="desc">' + esc(a.descrizione) + '</p>' +
      '<div class="righe"><div><span>Venduto da</span><span>' + (a.privato ? '<b>Un privato</b> · spedisce entro 1 giorno lavorativo dal pagamento' : '<b>Negozio DEB</b>') + '</span></div>' +
      '<div><span>Condizione</span><span>' + esc(a.condizione) + '</span></div>' +
      (disp ? '<div><span>Disponibilità</span><span><b>' + pezziTxt(a) + '</b></span></div>' : '') +
      (a.dettaglio ? '<div><span>Dettagli</span><span>' + esc(a.dettaglio) + '</span></div>' : '') +
      '<div><span>Spedizione</span><span class="num">' + euro(IMPOSTAZIONI.spedizione_costo) + ', gratis se superi i ' + euro(IMPOSTAZIONI.soglia_gratis) + ' · 3–4 giorni lavorativi</span></div>' +
      '<div><span>Ritiro</span><span>In negozio ad Anela</span></div></div>' +
      (a.privato ? '<p class="avviso" style="margin-top:14px;font-size:14px">Acquisto protetto da DEB: paghi al negozio e il venditore riceve i soldi solo dopo che hai ricevuto l’articolo e confermato che va tutto bene.</p>' : '') +
      (disp && stockEff(a) > 1 ? '<div class="qta"><span style="font-weight:600">Quantità</span><span class="step"><button type="button" id="q-meno" aria-label="Meno">−</button><input id="qta" type="number" inputmode="numeric" min="1" max="' + stockEff(a) + '" value="1" aria-label="Quantità"><button type="button" id="q-piu" aria-label="Più">+</button></span><small>puoi acquistarne fino a ' + stockEff(a) + ' pezzi · totale <b class="num" id="q-tot">' + euro(a.prezzo) + '</b></small></div>' : '') +
      '<div class="azioni-art">' + (disp ? '<button type="button" class="b1" id="aggiungi">Aggiungi al carrello</button>' : '<button type="button" class="b1" disabled>Venduto</button>') +
      '<a class="b2" target="_blank" rel="noopener" href="https://wa.me/' + CFG.wa + '?text=' + encodeURIComponent('Ciao! Mi interessa: ' + a.titolo + ' (' + euro(a.prezzo) + ') — ' + location.href) + '">Chiedi su WhatsApp</a></div>' +
      '<div id="msg"></div></div></div>' +
      '<section class="sez" id="simili"></section></div>';
    document.querySelectorAll('.miniature button').forEach(function (b) {
      b.addEventListener('click', function () {
        document.getElementById('foto-grande').src = b.getAttribute('data-foto');
        document.getElementById('grande').style.setProperty('--f', "url('" + b.getAttribute('data-foto') + "')");
        document.querySelectorAll('.miniature button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
      });
    });
    var qIn = document.getElementById('qta');
    var qVal = function () { var v = qIn ? Math.floor(Number(qIn.value) || 1) : 1; v = Math.max(1, Math.min(stockEff(a), v)); if (qIn) qIn.value = v; var t = document.getElementById('q-tot'); if (t) t.textContent = euro(Number(a.prezzo) * v); return v; };
    if (qIn) { qIn.addEventListener('change', qVal); document.getElementById('q-meno').addEventListener('click', function () { qIn.value = qVal() - 1; qVal(); }); document.getElementById('q-piu').addEventListener('click', function () { qIn.value = qVal() + 1; qVal(); }); }
    var bt = document.getElementById('aggiungi');
    if (bt) bt.addEventListener('click', function () {
      var gia = borsa().filter(function (x) { return x.id === a.id; })[0];
      var vuoi = qVal();
      if (gia && gia.qty >= stockEff(a)) {
        document.getElementById('msg').innerHTML = '<p class="avviso">Hai già nel carrello tutti i ' + stockEff(a) + ' pezzi disponibili. <a href="carrello.html">Vai al carrello</a></p>'; return;
      }
      aggiungi(a.id, Math.min(vuoi, stockEff(a) - (gia ? gia.qty : 0)));
      document.getElementById('msg').innerHTML = '<p class="avviso ok">Aggiunto al carrello. <a href="carrello.html">Vai al carrello</a></p>';
    });
    articoli('&categoria_id=in.(' + famiglia(cats, a.categoria_id).join(',') + ')&id=neq.' + a.id + '&stato=eq.disponibile&limit=4').then(function (s) {
      if (!s.length) return;
      document.getElementById('simili').innerHTML = '<div class="testa-sez"><h2>Dallo stesso reparto</h2></div><div class="griglia">' + s.map(scheda).join('') + '</div>';
    }).catch(function () {});
  }).catch(function () { errore(errRete); });
};

var caricaBorsa = function () {
  var b = borsa();
  if (!b.length) return Promise.resolve([]);
  return api('deb_products?select=' + CAMPI + '&id=in.(' + b.map(function (x) { return x.id; }).join(',') + ')').then(function (arts) {
    var righe = [];
    b.forEach(function (x) {
      var a = arts.filter(function (y) { return y.id === x.id; })[0];
      if (a) righe.push({a: a, qty: Math.min(x.qty, Math.max(1, stockEff(a)))});
    });
    return righe;
  });
};
var riepilogo = function (righe, consegna, regalo) {
  var ok = righe.filter(function (r) { return disponibile(r.a); });
  var sub = ok.reduce(function (s, r) { return s + Number(r.a.prezzo) * r.qty; }, 0);
  var sped = spedizione(sub, consegna);
  var reg = regalo ? IMPOSTAZIONI.regalo_costo : 0;
  var manca = Math.max(0, IMPOSTAZIONI.soglia_gratis - sub);
  var pct = Math.min(100, Math.round(sub / IMPOSTAZIONI.soglia_gratis * 100));
  return {sub: sub, sped: sped, reg: reg, tot: sub + sped + reg, html:
    (consegna === 'ritiro' ? '' : '<div class="barra-sped"><div style="font-weight:600">' + (manca > 0 ? 'Ti mancano ' + euro(manca) + ' per la spedizione gratuita' : 'Spedizione gratuita sbloccata') + '</div>' +
    '<div class="tr"><div style="width:' + pct + '%"></div></div><div class="mut" style="font-size:14px">Sopra i ' + euro(IMPOSTAZIONI.soglia_gratis) + ' la spedizione in Italia è gratis.</div></div>') +
    '<div class="tot"><div><span class="mut">Articoli</span><span class="num">' + euro(sub) + '</span></div>' +
    '<div><span class="mut">' + (consegna === 'ritiro' ? 'Ritiro ad Anela' : 'Spedizione') + '</span><span class="num">' + (sped ? euro(sped) : 'Gratis') + '</span></div>' +
    (regalo ? '<div><span class="mut">Confezione regalo</span><span class="num">' + euro(reg) + '</span></div>' : '') +
    '<div class="grande"><span>Totale</span><span class="num">' + euro(sub + sped + reg) + '</span></div></div>'};
};

var paginaBorsa = function () {
  Promise.all([caricaBorsa(), impostazioni()]).then(function (r) {
    var righe = r[0];
    if (!righe.length) {
      app.innerHTML = '<div class="w"><h1 class="tit-pag" style="padding-top:22px">Il tuo carrello</h1><p class="vuoto">Il carrello è vuoto.</p><a class="b1" href="catalogo.html">Sfoglia gli articoli</a></div>';
      return;
    }
    var rs = riepilogo(righe, 'spedizione');
    var nonDisp = righe.filter(function (x) { return !disponibile(x.a); });
    app.innerHTML = '<div class="w"><h1 class="tit-pag" style="padding-top:22px">Il tuo carrello</h1><div class="colonne" style="margin-top:12px"><div style="border-top:1px solid var(--line)">' +
      righe.map(function (x) {
        var a = x.a, f = (a.foto && a.foto[0]) || '';
        return '<div class="riga-borsa"><a class="ph" href="articolo.html?id=' + a.id + '">' + (f ? '<img src="' + esc(foto(f)) + '" alt="" width="168" height="168">' : '') + '</a>' +
          '<div><a class="t" href="articolo.html?id=' + a.id + '">' + esc(a.titolo) + '</a><div class="mut" style="font-size:14px;margin-top:4px">' +
          (disponibile(a) ? esc(a.condizione) + ' · ' + pezziTxt(a) : '<span style="color:var(--err)">Non più disponibile</span>') + '</div>' +
          (disponibile(a) && stockEff(a) > 1 ? '<div class="qta"><span class="step"><button type="button" data-qmeno="' + a.id + '" aria-label="Meno">−</button><input type="number" inputmode="numeric" min="1" max="' + stockEff(a) + '" value="' + x.qty + '" data-qta="' + a.id + '" aria-label="Quantità"><button type="button" data-qpiu="' + a.id + '" aria-label="Più">+</button></span><small>max ' + stockEff(a) + ' pezzi</small></div>' : '') +
          '<div class="unit num">' + euro(a.prezzo) + ' a pezzo' + (x.qty > 1 ? ' × ' + x.qty + ' pezzi' : '') + '</div>' +
          '<button type="button" class="link-btn" data-togli="' + a.id + '">Rimuovi</button></div><div class="num" style="font-weight:700">' + euro(Number(a.prezzo) * x.qty) + '</div></div>';
      }).join('') + '</div>' +
      '<div class="riepilogo">' + (nonDisp.length ? '<p class="avviso err">Qualcuno ha appena acquistato ' + (nonDisp.length > 1 ? 'alcuni articoli' : 'un articolo') + ' del tuo carrello: rimuovilo per continuare.</p>' : '') +
      rs.html + '<div style="display:grid;gap:10px;margin-top:8px"><a class="b1' + (nonDisp.length ? '" aria-disabled="true" style="opacity:.55;pointer-events:none' : '') + '" href="ordine.html">Procedi all’ordine</a><a class="b2" href="catalogo.html">Continua a guardare</a></div>' +
      '<div class="fid"><div><span>Pagamento</span><span class="mut">Carta, Postepay, PayPal</span></div><div><span>Diritto di recesso</span><span class="mut">14 giorni</span></div><div><span>Domande?</span><a class="mut" href="https://wa.me/' + CFG.wa + '">WhatsApp 389 043 4162</a></div></div></div></div></div>';
    var cambiaQta = function (id, v) { salvaBorsa(borsa().map(function (x) { return x.id === id ? {id: id, qty: Math.max(1, v)} : x; })); paginaBorsa(); };
    document.querySelectorAll('[data-qmeno]').forEach(function (b) { b.addEventListener('click', function () { var id = Number(b.getAttribute('data-qmeno')); var r = righe.filter(function (x) { return x.a.id === id; })[0]; cambiaQta(id, r.qty - 1); }); });
    document.querySelectorAll('[data-qpiu]').forEach(function (b) { b.addEventListener('click', function () { var id = Number(b.getAttribute('data-qpiu')); var r = righe.filter(function (x) { return x.a.id === id; })[0]; cambiaQta(id, Math.min(stockEff(r.a), r.qty + 1)); }); });
    document.querySelectorAll('[data-qta]').forEach(function (inp) { inp.addEventListener('change', function () { var id = Number(inp.getAttribute('data-qta')); var r = righe.filter(function (x) { return x.a.id === id; })[0]; cambiaQta(id, Math.min(stockEff(r.a), Math.floor(Number(inp.value) || 1))); }); });
    document.querySelectorAll('[data-togli]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = Number(b.getAttribute('data-togli'));
        salvaBorsa(borsa().filter(function (x) { return x.id !== id; })); paginaBorsa();
      });
    });
  }).catch(function () { errore(errRete); });
};

var paginaOrdine = function () {
  Promise.all([caricaBorsa(), impostazioni()]).then(function (r) {
    var righe = r[0].filter(function (x) { return disponibile(x.a); });
    if (!righe.length) { location.href = 'carrello.html'; return; }
    var form = document.getElementById('f-ordine');
    var box = document.getElementById('riep');
    var aggiorna = function () {
      var cons = form.consegna.value;
      document.getElementById('indirizzo').hidden = cons !== 'spedizione';
      ['indirizzo', 'cap', 'citta', 'provincia'].forEach(function (k) { form[k].required = cons === 'spedizione'; });
      var rs = riepilogo(righe, cons, form.regalo.checked);
      document.querySelectorAll('[data-regalo-costo]').forEach(function (x) { x.textContent = String(IMPOSTAZIONI.regalo_costo).replace('.', ','); });
      box.innerHTML = '<h2 style="font-size:22px;margin-bottom:10px">Il tuo ordine</h2>' + righe.map(function (x) {
        return '<div style="display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--line);font-size:15px"><span>' + esc(x.a.titolo) + ' × ' + x.qty + (x.qty > 1 ? ' pezzi' : ' pezzo') + '</span><span class="num">' + euro(Number(x.a.prezzo) * x.qty) + '</span></div>';
      }).join('') + rs.html;
      document.getElementById('b-invia').textContent = (form.pagamento.value === 'whatsapp' ? 'Conferma ordine · ' : 'Continua e paga · ') + euro(rs.tot);
    };
    form.addEventListener('change', aggiorna); aggiorna();
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = document.getElementById('msg-ordine'); msg.innerHTML = '';
      if (!form.checkValidity()) { form.reportValidity(); return; }
      var b = document.getElementById('b-invia'); b.disabled = true; var testo = b.textContent; b.textContent = 'Invio dell’ordine…';
      var dati = {
        nome: form.nome.value, telefono: form.telefono.value, email: form.email.value,
        consegna: form.consegna.value, indirizzo: form.indirizzo.value, cap: form.cap.value, citta: form.citta.value, provincia: form.provincia.value,
        note: form.note.value, pagamento: form.pagamento.value, regalo: form.regalo.checked,
        articoli: righe.map(function (x) { return {id: x.a.id, qty: x.qty}; })
      };
      api('rpc/deb_crea_ordine', {method: 'POST', body: {p: dati}}).then(function (o) {
        sessionStorage.setItem('deb-ultimo-ordine', JSON.stringify(Object.assign({}, o, {pagamento: dati.pagamento, nome: dati.nome,
          consegna: dati.consegna, indirizzo: dati.indirizzo, cap: dati.cap, citta: dati.citta, provincia: dati.provincia, telefono: dati.telefono})));
        salvaBorsa([]);
        location.href = 'grazie.html?c=' + encodeURIComponent(o.codice);
      }).catch(function (err) {
        b.disabled = false; b.textContent = testo;
        var m = err.message || '';
        var t = /non_disponibile:(.*)/.test(m) ? '“' + m.split('non_disponibile:')[1] + '” è appena stato venduto. Torna al carrello e rimuovilo.' :
          /indirizzo/.test(m) ? 'Controlla indirizzo, CAP (5 cifre) e città.' :
          /dati mancanti/.test(m) ? 'Controlla nome e numero di telefono.' :
          /Failed to fetch|NetworkError/.test(m) ? 'Connessione assente: riprova tra poco.' : 'L’ordine non è partito: riprova o scrivici su WhatsApp.';
        msg.innerHTML = '<p class="avviso err" role="alert">' + esc(t) + '</p>';
      });
    });
  }).catch(function () { errore(errRete); });
};

/* ---------- pagamento online: PayPal (anche carta e Postepay senza conto) ---------- */
var PAYPAL_CID = 'BAAtE0zsqObrELKiT8KxrmwkYAUKq1iq4bu0r5_m8O-QMJSzA8fbaByYUkBgQI26FPvc5gvk4zFvahQBmE';
var fnPaypal = function (corpo) {
  return fetch(CFG.url + '/functions/v1/deb-paypal', {method: 'POST', headers: {'Content-Type': 'application/json', apikey: CFG.key}, body: JSON.stringify(corpo), cache: 'no-store'})
    .then(function (r) { return r.json().then(function (j) { if (!r.ok && !j.esito) { throw new Error(j.errore || ('Errore ' + r.status)); } return j; }); });
};
var caricaPayPal = function () {
  if (window.paypal && window.paypal.Buttons) return Promise.resolve(window.paypal);
  return new Promise(function (ok, ko) {
    var s = document.createElement('script');
    s.src = 'https://www.paypal.com/sdk/js?client-id=' + encodeURIComponent(PAYPAL_CID) + '&currency=EUR&intent=capture&locale=it_IT&components=buttons&disable-funding=sepa';
    s.setAttribute('data-page-type', 'checkout');
    s.onload = function () { window.paypal ? ok(window.paypal) : ko(new Error('paypal')); };
    s.onerror = function () { ko(new Error('paypal')); };
    document.head.appendChild(s);
  });
};

var paginaGrazie = function () {
  var codice = (param('c') || '').toUpperCase();
  var o = null; try { o = JSON.parse(sessionStorage.getItem('deb-ultimo-ordine')); } catch (e) {}
  if (!o || o.codice !== codice) o = {codice: codice};
  var disegna = function (srv) {
    if (srv) ['stato', 'totale', 'spedizione', 'articoli', 'consegna', 'regalo_costo', 'pagamento'].forEach(function (k) { if (srv[k] != null) o[k] = srv[k]; });
    if (srv && srv.regalo_costo) o.regalo = true;
    var righe = (o.articoli || []).map(function (x) { return '• ' + x.titolo + (x.qty > 1 ? ' ×' + x.qty : '') + ' — ' + euro(x.prezzo * x.qty); }).join('\n');
    var indirizzo = o.consegna === 'spedizione' && o.indirizzo ? o.indirizzo + ', ' + o.cap + ' ' + o.citta + (o.provincia ? ' (' + o.provincia + ')' : '') : '';
    var pagato = o.stato === 'pagato' || o.stato === 'spedito' || o.stato === 'completato';
    var online = srv && o.stato === 'nuovo' && (o.pagamento !== 'whatsapp' || param('paga'));
    var testoWa = 'Ciao! Ho fatto l’ordine ' + o.codice + ' sul sito.' + (righe ? '\n' + righe + '\nTotale: ' + euro(o.totale) : '') + (o.regalo ? '\nCon confezione regalo.' : '') + (o.consegna === 'ritiro' ? '\nPasso a ritirarlo ad Anela.' : (indirizzo ? '\nSpedizione a: ' + indirizzo : '')) + (pagato ? '\nHo già pagato online.' : '');
    var nonCollegato = !srv && (o.pagamento === 'carta' || o.pagamento === 'paypal');
    app.innerHTML = '<div class="w conferma"><div class="mut">Ordine ricevuto</div><div class="codice">' + esc(o.codice) + '</div>' +
      '<h1 style="font-size:30px;margin-top:12px">Grazie' + (o.nome ? ', ' + esc(o.nome.split(' ')[0]) : '') + '!</h1>' +
      '<p style="margin-top:10px">Abbiamo messo da parte gli articoli per te. ' + (o.totale != null ? 'Totale: <b class="num">' + euro(o.totale) + '</b>' + (Number(o.spedizione) ? ' (spedizione inclusa)' : '') + '.' : '') + '</p>' +
      (o.regalo ? '<p style="margin-top:6px">🎁 Confezione regalo con carta regalo: la prepariamo noi.</p>' : '') +
      (indirizzo ? '<p style="margin-top:6px">Spedizione a: <b>' + esc(indirizzo) + '</b></p>' : '') +
      (pagato ? '<p class="avviso ok" style="margin-top:16px;max-width:560px"><b>Pagamento ricevuto, grazie!</b> Prepariamo il tuo ordine' + (o.consegna === 'ritiro' ? ': ti scriviamo quando puoi passare a ritirarlo.' : ' e lo spediamo al più presto.') + '</p>' : '') +
      (online ? '<section class="paga" id="paga" style="margin-top:18px;max-width:460px"><h2 style="font-size:22px">Ultimo passo: paga ' + euro(o.totale) + '</h2>' +
        '<p class="mut" style="margin:6px 0 14px;font-size:15px">Paghi in modo sicuro con PayPal, anche con carta o Postepay senza conto PayPal. I dati della carta li vede solo PayPal.</p>' +
        '<div id="pp-bottoni" style="min-height:120px"><p class="mut">Caricamento del pagamento…</p></div><div id="pp-msg" role="status"></div></section>' : '') +
      (nonCollegato ? '<p class="avviso" style="margin-top:16px">Non riusciamo a caricare il pagamento online. Completa l’ordine su WhatsApp: ti mandiamo noi il link per pagare.</p>' : '') +
      '<div style="display:grid;gap:10px;margin-top:20px;max-width:420px"><a class="' + (online ? 'b2' : 'b1') + '" target="_blank" rel="noopener" href="https://wa.me/' + CFG.wa + '?text=' + encodeURIComponent(testoWa) + '">' + (online ? 'Domande? Scrivici su WhatsApp' : 'Conferma su WhatsApp') + '</a><a class="b2" href="./">Torna al negozio</a></div>' +
      '<p class="mut" style="margin-top:18px;font-size:15px">Conserva il codice ' + esc(o.codice) + ': ti serve se ci scrivi.</p>' +
      '<p class="avviso" style="margin-top:14px;max-width:560px">Quando ricevi il pacco, provalo e se va tutto bene <a href="conferma.html?c=' + encodeURIComponent(o.codice) + '">conferma qui la consegna</a> con il codice e il tuo numero di telefono.</p></div>';
    if (online) bottoniPayPal(o, disegna);
  };
  if (!codice) { disegna(null); return; }
  fnPaypal({azione: 'info', codice: codice}).then(disegna).catch(function () { disegna(null); });
};

var bottoniPayPal = function (o, ridisegna) {
  var box = document.getElementById('pp-bottoni');
  var msg = function (t, tipo) { document.getElementById('pp-msg').innerHTML = t ? '<p class="avviso' + (tipo ? ' ' + tipo : '') + '" style="margin-top:12px">' + t + '</p>' : ''; };
  var wa = '<a href="https://wa.me/' + CFG.wa + '?text=' + encodeURIComponent('Ciao! Ho un problema a pagare l’ordine ' + o.codice + ' sul sito.') + '" target="_blank" rel="noopener">scrivici su WhatsApp</a>';
  caricaPayPal().then(function (paypal) {
    box.innerHTML = '';
    paypal.Buttons({
      style: {layout: 'vertical', shape: 'rect', label: 'pay', height: 48},
      createOrder: function () {
        msg('');
        return fnPaypal({azione: 'crea', codice: o.codice}).then(function (j) {
          if (j.id) return j.id;
          if (j.errore === 'gia_pagato') { ridisegna({stato: 'pagato'}); }
          throw new Error(j.errore || 'crea');
        });
      },
      onApprove: function (data, actions) {
        msg('Stiamo confermando il pagamento…');
        return fnPaypal({azione: 'cattura', codice: o.codice, id: data.orderID}).then(function (j) {
          if (j.esito === 'pagato') { ridisegna({stato: 'pagato'}); window.scrollTo(0, 0); return; }
          if (j.riprova) { msg('La carta è stata rifiutata: prova un’altra carta o un altro metodo.', 'err'); return actions.restart(); }
          if (j.esito === 'in_verifica') { msg('PayPal sta ancora verificando il pagamento. Ti scriviamo appena arriva la conferma.'); return; }
          msg('Il pagamento non è andato a buon fine. Riprova oppure ' + wa + '.', 'err');
        }).catch(function () { msg('Non riusciamo a confermare il pagamento. Non pagare di nuovo: ' + wa + ' con il codice ' + esc(o.codice) + '.', 'err'); });
      },
      onCancel: function () { msg('Pagamento annullato. Puoi riprovare quando vuoi.'); },
      onError: function () { msg('Il pagamento non è partito. Riprova tra poco oppure ' + wa + '.', 'err'); }
    }).render('#pp-bottoni');
  }).catch(function () { box.innerHTML = '<p class="avviso err">Non riusciamo a caricare PayPal. Ricarica la pagina oppure ' + wa + '.</p>'; });
};

aggiornaContatore();
var STATO_ORD = {nuovo: 'In attesa di pagamento', pagato: 'Pagato, in preparazione', spedito: 'Spedito', completato: 'Ricevuto e confermato', annullato: 'Annullato'};
var paginaConferma = function () {
  var cod = (param('c') || '').toUpperCase();
  var disegnaForm = function (err) {
    app.innerHTML = '<div class="w conferma" style="max-width:560px"><h1 style="font-size:30px">Hai ricevuto il tuo ordine?</h1>' +
      '<p style="margin-top:10px">Prova l’articolo: se va tutto bene conferma qui la consegna. Se c’è un problema scrivici su WhatsApp prima di confermare.</p>' +
      '<form id="f-conf" style="margin-top:16px"><div class="campo"><label for="c-cod">Codice dell’ordine</label><input id="c-cod" required value="' + esc(cod) + '" autocapitalize="characters" placeholder="Es. DEB-4F2A9"></div>' +
      '<div class="campo"><label for="c-tel">Il telefono usato nell’ordine</label><input id="c-tel" type="tel" inputmode="tel" required autocomplete="tel"></div>' +
      '<button class="b1 pieno-larghezza" type="submit" style="margin-top:16px">Vedi l’ordine</button><p class="errore-campo" role="alert">' + esc(err || '') + '</p></form></div>';
    document.getElementById('f-conf').addEventListener('submit', function (e) {
      e.preventDefault();
      cerca(document.getElementById('c-cod').value.trim(), document.getElementById('c-tel').value.trim(), false);
    });
  };
  var mostra = function (o, codice, tel) {
    var puo = o.stato === 'pagato' || o.stato === 'spedito';
    var sped = (o.spedizioni || []).filter(function (s) { return s.stato !== 'annullato'; });
    app.innerHTML = '<div class="w conferma" style="max-width:620px"><div class="mut">Ordine</div><div class="codice">' + esc(o.codice) + '</div>' +
      '<p style="margin-top:8px"><b>' + esc(STATO_ORD[o.stato] || o.stato) + '</b></p>' +
      '<div class="righe">' + (o.articoli || []).map(function (a) { return '<div><span>' + esc(a.titolo) + (a.qty > 1 ? ' ×' + a.qty : '') + '</span><span class="num">' + euro(a.prezzo * a.qty) + '</span></div>'; }).join('') +
      '<div style="font-weight:700"><span>Totale</span><span class="num">' + euro(o.totale) + '</span></div></div>' +
      (sped.length ? '<p class="mut" style="margin-top:12px;font-size:14px">' + sped.map(function (s) { return esc(s.titolo) + ': ' + (s.stato === 'spedito' ? 'spedito dal venditore' + (s.tracking ? ' (tracking ' + esc(s.tracking) + ')' : '') : s.stato === 'da_spedire' ? 'il venditore lo spedisce a breve' : 'in attesa del pagamento'); }).join('<br>') + '</p>' : '') +
      (o.stato === 'completato' ? '<p class="avviso ok" style="margin-top:18px">Grazie! Hai confermato la consegna' + (o.confermato_at ? ' il ' + new Date(o.confermato_at).toLocaleDateString('it-IT') : '') + '.</p>' :
        puo ? '<div style="display:grid;gap:10px;margin-top:20px"><button class="b1" type="button" id="b-ok">Ho ricevuto tutto, va bene</button>' +
          '<a class="b2" target="_blank" rel="noopener" href="https://wa.me/' + CFG.wa + '?text=' + encodeURIComponent('Ciao! Ho un problema con l’ordine ' + o.codice + ': ') + '">C’è un problema: scrivi a DEB</a></div>' +
          (sped.length ? '<p class="mut" style="margin-top:10px;font-size:14px">Confermando, il pagamento al venditore viene sbloccato. Fallo solo dopo aver ricevuto e provato gli articoli.</p>' : '<p class="mut" style="margin-top:10px;font-size:14px">Confermando, l’ordine risulta consegnato.</p>') :
        o.stato === 'nuovo' ? '<p class="avviso" style="margin-top:18px">L’ordine non risulta ancora pagato. <a href="grazie.html?c=' + encodeURIComponent(o.codice) + '&paga=1">Paga ora online</a> oppure, se hai già pagato, scrivici su WhatsApp.</p>' : '') +
      '<p style="margin-top:20px"><a href="./">Torna al negozio</a></p></div>';
    var b = document.getElementById('b-ok');
    if (b) b.addEventListener('click', function () {
      if (!confirm('Confermi di aver ricevuto gli articoli e che va tutto bene?')) return;
      b.disabled = true; cerca(codice, tel, true);
    });
  };
  var cerca = function (codice, tel, conferma) {
    api('rpc/deb_ordine_cliente', {method: 'POST', body: {p_codice: codice, p_tel: tel, p_conferma: conferma}})
      .then(function (o) { mostra(o, codice, tel); })
      .catch(function (e) {
        var m = String(e && e.message || '');
        disegnaForm(/non_trovato/.test(m) ? 'Non troviamo l’ordine: controlla il codice e il numero di telefono.' : /non_pagato/.test(m) ? 'L’ordine non risulta ancora pagato.' : errRete);
      });
  };
  disegnaForm('');
};

/* ---------- modalità ferie (chiusura temporanea del negozio) ---------- */
var anteprima = function () {
  try {
    if (param('anteprima') === '1') sessionStorage.setItem('deb-anteprima', '1');
    return sessionStorage.getItem('deb-anteprima') === '1';
  } catch (e) { return false; }
};
var paginaFerie = function () {
  document.body.classList.add('ferie');
  document.title = 'Siamo in ferie · Negozio dell\u2019usato DEB';
  var msg = (TESTI.ferie_messaggio || '').trim() || 'Il negozio online \u00e8 temporaneamente chiuso per ferie. Torniamo presto con tanti nuovi articoli: grazie per la pazienza!';
  app.innerHTML = '<div class="w ferie-box"><img class="ferie-logo" src="img/logo-deb-splash.png" alt="Logo DEB" width="518" height="244">' +
    '<h1>Siamo in ferie</h1><p class="ferie-msg">' + esc(msg) + '</p>' +
    '<p class="mut">Negozio dell\u2019usato DEB · ' + esc(TESTI.indirizzo || 'Via Roma 12, Anela (SS)') + '</p>' +
    '<p style="margin-top:18px"><a class="b1" target="_blank" rel="noopener" href="https://wa.me/' + CFG.wa + '?text=' + encodeURIComponent('Ciao! Vorrei informazioni sul negozio DEB.') + '">Scrivici su WhatsApp</a></p></div>';
};
var avvia = function () {
  var fn = ({home: home, catalogo: catalogo, articolo: articolo, carrello: paginaBorsa, borsa: paginaBorsa, ordine: paginaOrdine, grazie: paginaGrazie, conferma: paginaConferma}[PAGINA] || function () {});
  var bloccabile = ['home', 'catalogo', 'articolo', 'carrello', 'borsa', 'ordine'].indexOf(PAGINA) >= 0;
  if (!bloccabile) { fn(); return; }
  impostazioni().then(function () {
    if (IMPOSTAZIONI.ferie && !anteprima()) { paginaFerie(); } else { fn(); }
  });
};
avvia();
avviaCerca();
segnaCliente();
contaVisita();
document.querySelectorAll('[data-anno]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
})();
