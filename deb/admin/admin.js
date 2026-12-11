/* Pannello Negozio dell’usato DEB — ordini, articoli, categorie, spedizione. */
(function () {
'use strict';
var CFG = {
  url: 'https://ntcofaxoxjvzovkqgypy.supabase.co',
  key: 'sb_publishable_tCgLTY5zUUG2M1wsUi0iSw_ErBATyaM',
  site: 'deb',
  bucket: 'site-media'
};
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
if (!window.supabase) { $('#err-accesso').textContent = 'Il pannello non riesce a collegarsi. Controllate la connessione e ricaricate la pagina.'; return; }
var sb = window.supabase.createClient(CFG.url, CFG.key, {auth: {persistSession: true, storageKey: 'pannello-' + CFG.site}});
var NB = ' ';
var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); };
var euro = function (v) { v = Number(v || 0); return (v % 1 ? v.toFixed(2).replace('.', ',') : String(v)) + NB + '€'; };
var urlFoto = function (u) { u = String(u || ''); return /^https?:/.test(u) ? u : location.origin + u.replace(/^\/deb\//, '/'); };
var toast = function (t, err) {
  $$('.toast').forEach(function (x) { x.remove(); });
  var d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = t;
  if (err) d.style.background = 'var(--err)';
  document.body.appendChild(d); setTimeout(function () { d.remove(); }, err ? 6000 : 2800);
};
var errore = function (e) {
  var m = (e && (e.message || e.error_description)) || String(e || '');
  if (/Invalid login/i.test(m)) return 'Utente o password non corretti.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Connessione assente. Riprovate tra poco.';
  if (/row-level security|permission|non autorizzato/i.test(m)) return 'Questo account non può modificare il negozio.';
  if (/JWT|expired/i.test(m)) return 'La sessione è scaduta: uscite e rientrate.';
  if (/too large|exceeded/i.test(m)) return 'La foto è troppo grande: provate con un’altra.';
  if (e && e.nostro) return m;
  return 'Qualcosa non ha funzionato: ' + m;
};
var ok = function (r) { if (r.error) throw r.error; return r.data; };
var waNum = function (t) { var w = String(t || '').replace(/\D/g, '').replace(/^00/, ''); if (/^3\d{8,9}$/.test(w)) w = '39' + w; return w; };
var linkConferma = function (cod) { return new URL('../conferma.html?c=' + encodeURIComponent(cod), location.href).href; };
var linkPaga = function (cod) { return new URL('../grazie.html?c=' + encodeURIComponent(cod) + '&paga=1', location.href).href; };
var dataBreve = function (d) { return d ? new Date(d + 'T12:00:00').toLocaleDateString('it-IT', {weekday: 'short', day: 'numeric', month: 'short'}) : ''; };
var SPED = {attesa_pagamento: 'Aspetta il pagamento', da_spedire: 'Da spedire', spedito: 'Spedito', annullato: 'Annullato'};

/* ---------- accesso ---------- */
var entra = function () {
  $('#v-accesso').classList.add('nascosto'); $('#v-pannello').classList.remove('nascosto'); $('#b-esci').classList.remove('nascosto');
  apri('ordini');
  aggiornaRiepilogo();
  avviaNotifiche();
};

var aggiornaRiepilogo = function () {
  var oggi = new Date().toISOString().slice(0, 10);
  Promise.all([
    sb.from('deb_visits').select('giorno,visite').eq('giorno', oggi).then(ok),
    sb.from('deb_customers').select('id', {count: 'exact', head: true})
  ]).then(function (r) {
    var v = (r[0] && r[0][0] && r[0][0].visite) || 0;
    var c = r[1].count || 0;
    var box = $('#riepilogo');
    box.hidden = false;
    box.innerHTML = '<button type="button" class="riep" data-vai="clienti"><span><b class="num">' + v + '</b> visite oggi</span>' +
      '<span><b class="num">' + c + '</b> clienti registrati</span><span class="riep-freccia">Clienti ›</span></button>';
    box.querySelector('[data-vai]').addEventListener('click', function () { apri('clienti'); });
  }).catch(function () {});
};
$('#f-accesso').addEventListener('submit', function (e) {
  e.preventDefault();
  var b = $('#b-accedi'); b.disabled = true; b.textContent = 'Accesso…'; $('#err-accesso').textContent = '';
  var u = $('#email').value.trim().toLowerCase(); if (u.indexOf('@') === -1) u += '@websardegna.xyz';
  sb.auth.signInWithPassword({email: u, password: $('#password').value}).then(function (r) {
    if (r.error) throw r.error;
    return sb.from('site_editors').select('site').eq('site', CFG.site).then(ok);
  }).then(function (s) {
    if (!s || !s.length) { sb.auth.signOut(); var x = new Error('Questo account non gestisce il negozio DEB.'); x.nostro = true; throw x; }
    entra();
  }).catch(function (err) { $('#err-accesso').textContent = errore(err); })
    .then(function () { b.disabled = false; b.textContent = 'Accedi'; });
});
$('#b-esci').addEventListener('click', function () { sb.auth.signOut().then(function () { location.reload(); }); });
sb.auth.getSession().then(function (r) { if (r.data && r.data.session) entra(); });

/* ---------- notifiche dei nuovi ordini ---------- */
var NOTIF = {visti: null, timer: null, ctx: null};
var suono = function () {
  try {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    NOTIF.ctx = NOTIF.ctx || new AC();
    var ac = NOTIF.ctx, t = ac.currentTime;
    [0, 0.22].forEach(function (d) {
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = d ? 988 : 784;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.25, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.18);
      o.connect(g); g.connect(ac.destination); o.start(t + d); o.stop(t + d + 0.2);
    });
  } catch (e) {}
};
var titoloBase = 'Pannello · Negozio dell’usato DEB';
var aggiornaTitolo = function (n) { document.title = (n ? '(' + n + ') ' : '') + titoloBase; };
var avvisaOrdine = function (o, n) {
  suono();
  var testo = o ? (o.nome + ' · ' + euro(o.totale) + ' · ' + o.codice) : 'C’è un nuovo ordine da preparare.';
  toast('Nuovo ordine: ' + testo);
  try {
    if (window.Notification && Notification.permission === 'granted') {
      var nt = new Notification('Nuovo ordine su DEB', {body: testo, tag: 'deb-ordine', renotify: true});
      nt.onclick = function () { window.focus(); nt.close(); };
    }
  } catch (e) {}
  if (document.hidden) document.title = '(' + n + ') Nuovo ordine · DEB';
  if (document.querySelector('.filtro-ord')) setTimeout(function () { ordini(); }, 600);
};
var controllaNuovi = function (primo) {
  sb.from('deb_orders').select('id,codice,nome,totale,created_at', {count: 'exact'}).eq('stato', 'nuovo').order('created_at', {ascending: false}).limit(5).then(function (r) {
    if (r.error) return;
    var n = typeof r.count === 'number' ? r.count : (r.data || []).length;
    var badge = $('#n-nuovi'); if (badge) badge.textContent = n || '';
    aggiornaTitolo(n);
    if (primo || NOTIF.visti === null) { NOTIF.visti = n; return; }
    if (n > NOTIF.visti) avvisaOrdine((r.data || [])[0], n);
    NOTIF.visti = n;
  }).catch(function () {});
};
var avviaNotifiche = function () {
  controllaNuovi(true);
  if (NOTIF.timer) clearInterval(NOTIF.timer);
  NOTIF.timer = setInterval(function () { controllaNuovi(false); }, 30000);
  try {
    sb.channel('deb-ordini-nuovi').on('postgres_changes', {event: 'INSERT', schema: 'public', table: 'deb_orders'}, function () { controllaNuovi(false); }).subscribe();
  } catch (e) {}
};
document.addEventListener('visibilitychange', function () { if (!document.hidden) controllaNuovi(false); });


var CATS = [];
var caricaCat = function () { return sb.from('deb_categories').select('*').order('ordine').then(ok).then(function (c) { CATS = c; return c; }); };
var apri = function (s) {
  $$('.schede button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-scheda') === s); });
  $('#contenuto').innerHTML = '<p class="caricamento">Caricamento…</p>';
  ({ordini: ordini, vendite: vendite, clienti: clienti, articoli: articoliLista, categorie: categorie, pubblicita: pubblicita, impostazioni: impostazioni})[s]();
  aggiornaRiepilogo();
};
$$('.schede button').forEach(function (b) { b.addEventListener('click', function () { apri(b.getAttribute('data-scheda')); }); });
var contaNuovi = function () {
  sb.from('deb_orders').select('id', {count: 'exact', head: true}).eq('stato', 'nuovo').then(function (r) { $('#n-nuovi').textContent = r.count || ''; });
};

/* ---------- ordini ---------- */
var STATI = {nuovo: 'Nuovo', pagato: 'Pagato', spedito: 'Spedito', completato: 'Completato', annullato: 'Annullato'};
var PAG = {carta: 'Carta / Postepay', paypal: 'PayPal', whatsapp: 'Da concordare su WhatsApp'};
var bottoneNotifiche = function () {
  if (!('Notification' in window)) return '';
  if (Notification.permission === 'granted') return '<span class="mut" style="font-size:14px">Notifiche attive</span>';
  if (Notification.permission === 'denied') return '<span class="mut" style="font-size:14px">Notifiche bloccate dal browser</span>';
  return '<button class="b1" type="button" id="b-notif" style="min-height:40px;padding:0 16px;font-size:14px">Attiva notifiche</button>';
};
var filtroOrd = 'aperti';
var SPED_ORD = {};
var ordini = function () {
  contaNuovi();
  var q = sb.from('deb_orders').select('*').order('created_at', {ascending: false}).limit(100);
  if (filtroOrd === 'aperti') q = q.in('stato', ['nuovo', 'pagato', 'spedito']);
  q.then(ok).then(function (lista) {
    if (!lista.length) return [lista, []];
    return sb.from('deb_seller_shipments').select('*').in('order_id', lista.map(function (o) { return o.id; })).then(ok).then(function (sp) { return [lista, sp]; });
  }).then(function (rr) {
    var lista = rr[0]; SPED_ORD = {};
    rr[1].forEach(function (x) { (SPED_ORD[x.order_id] = SPED_ORD[x.order_id] || []).push(x); });
    var c = $('#contenuto');
    c.innerHTML = '<div class="testa-pan"><h1>Ordini</h1>' + bottoneNotifiche() + '</div><div class="filtro-ord">' +
      ['aperti', 'tutti'].map(function (f) { return '<button type="button" data-f="' + f + '" aria-pressed="' + (filtroOrd === f) + '">' + (f === 'aperti' ? 'Da gestire' : 'Tutti') + '</button>'; }).join('') + '</div>' +
      (lista.length ? lista.map(schedaOrdine).join('') : '<p class="vuoto">Nessun ordine ' + (filtroOrd === 'aperti' ? 'da gestire' : '') + '. Quando qualcuno compra, lo trovate qui.</p>');
    $$('[data-f]', c).forEach(function (b) { b.addEventListener('click', function () { filtroOrd = b.getAttribute('data-f'); ordini(); }); });
    var bn = $('#b-notif');
    if (bn) bn.addEventListener('click', function () {
      bn.disabled = true;
      Notification.requestPermission().then(function (p) {
        toast(p === 'granted' ? 'Notifiche attive: ti avviso a ogni nuovo ordine.' : 'Notifiche non attivate: puoi riprovare dalle impostazioni del browser.', p !== 'granted');
        ordini();
      });
    });
    $$('select[data-stato]', c).forEach(function (s) {
      s.addEventListener('change', function () {
        sb.from('deb_orders').update({stato: s.value, updated_at: new Date().toISOString()}).eq('id', s.getAttribute('data-stato')).then(ok)
          .then(function () { toast('Ordine aggiornato: ' + STATI[s.value]); ordini(); }).catch(function (e) { toast(errore(e), true); });
      });
    });
    $$('[data-annulla]', c).forEach(function (b) {
      b.addEventListener('click', function () {
        if (!confirm('Annullare l’ordine? Gli articoli tornano in vendita sul sito.')) return;
        sb.rpc('deb_annulla_ordine', {oid: b.getAttribute('data-annulla')}).then(ok)
          .then(function () { toast('Ordine annullato, articoli di nuovo in vendita'); ordini(); }).catch(function (e) { toast(errore(e), true); });
      });
    });
  }).catch(function (e) { $('#contenuto').innerHTML = '<p class="avviso err">' + esc(errore(e)) + '</p>'; });
};
var schedaOrdine = function (o) {
  var d = new Date(o.created_at);
  var tel = o.telefono.replace(/[^\d+]/g, ''), wa = tel.replace(/^\+/, ''); if (/^3\d{8,9}$/.test(wa)) wa = '39' + wa;
  var ind = o.consegna === 'spedizione' ? esc(o.indirizzo) + ', ' + esc(o.cap) + ' ' + esc(o.citta) + (o.provincia ? ' (' + esc(o.provincia) + ')' : '') : 'Ritiro in negozio ad Anela';
  return '<article class="ord ' + o.stato + '"><div class="top"><div><span class="cod">' + esc(o.codice) + '</span> <span class="stato ' + o.stato + '">' + STATI[o.stato] + '</span></div>' +
    '<span class="data">' + d.toLocaleDateString('it-IT', {day: 'numeric', month: 'short'}) + ', ' + d.toLocaleTimeString('it-IT', {hour: '2-digit', minute: '2-digit'}) + '</span></div>' +
    '<div class="righe-o">' + o.articoli.map(function (a) { return '<div><span>' + esc(a.titolo) + (a.qty > 1 ? ' ×' + a.qty : '') + '</span><span class="num">' + euro(a.prezzo * a.qty) + '</span></div>'; }).join('') +
    '<div><span class="mut">Spedizione</span><span class="num">' + (Number(o.spedizione) ? euro(o.spedizione) : (o.consegna === 'ritiro' ? 'Ritiro' : 'Gratis')) + '</span></div>' +
    (o.regalo ? '<div style="color:var(--ok);font-weight:700"><span>🎁 Confezione regalo</span><span class="num">' + euro(o.regalo_costo) + '</span></div>' : '') +
    '<div style="font-weight:700"><span>Totale</span><span class="num">' + euro(o.totale) + '</span></div></div>' +
    '<div class="cli"><b>' + esc(o.nome) + '</b> · ' + esc(o.telefono) + (o.email ? ' · ' + esc(o.email) : '') + '<br>' + ind + '<br><span class="mut">Pagamento: ' + PAG[o.pagamento] + '</span>' + (o.pagato_at ? ' · <b style="color:var(--ok)">pagato online il ' + new Date(o.pagato_at).toLocaleDateString('it-IT') + ' alle ' + new Date(o.pagato_at).toLocaleTimeString('it-IT', {hour: '2-digit', minute: '2-digit'}) + '</b>' : '') +
    (o.note ? '<br><b>Note del cliente:</b> ' + esc(o.note) : '') +
    (o.confermato_at ? '<br><b style="color:var(--ok)">Il cliente ha confermato la consegna il ' + new Date(o.confermato_at).toLocaleDateString('it-IT') + '</b>' : '') + '</div>' +
    ((SPED_ORD[o.id] || []).length ? '<div class="cli" style="margin-top:8px"><b>Articoli di privati</b> · li spedisce il venditore entro 1 giorno lavorativo dal pagamento<br>' + SPED_ORD[o.id].map(function (x) {
      var tardi = x.stato === 'da_spedire' && x.scadenza && x.scadenza < new Date().toISOString().slice(0, 10);
      return esc(x.titolo) + ': <span' + (tardi ? ' style="color:var(--err);font-weight:700"' : '') + '>' + SPED[x.stato] + (x.stato === 'da_spedire' && x.scadenza ? ' entro ' + dataBreve(x.scadenza) : '') + (tardi ? ' (in ritardo)' : '') + '</span>' + (x.tracking ? ' · tracking ' + esc(x.tracking) : '');
    }).join('<br>') + '</div>' : '') +
    '<div class="azioni-o"><a class="btn-pic" target="_blank" rel="noopener" href="https://wa.me/' + wa + '?text=' + encodeURIComponent('Ciao ' + o.nome.split(' ')[0] + ', grazie per l’ordine ' + o.codice + ' su DEB!') + '">WhatsApp</a>' +
    '<a class="btn-pic" href="tel:' + esc(tel) + '">Chiama</a>' +
    (o.stato === 'nuovo' ? '<a class="btn-pic" target="_blank" rel="noopener" href="https://wa.me/' + wa + '?text=' + encodeURIComponent('Ciao ' + o.nome.split(' ')[0] + '! Per il tuo ordine ' + o.codice + ' di DEB (' + euro(o.totale) + ') puoi pagare qui con PayPal, carta o Postepay: ' + linkPaga(o.codice)) + '">Link pagamento al cliente</a>' : '') +
    (o.stato === 'pagato' || o.stato === 'spedito' ? '<a class="btn-pic" target="_blank" rel="noopener" href="https://wa.me/' + wa + '?text=' + encodeURIComponent('Ciao ' + o.nome.split(' ')[0] + '! Quando ricevi il tuo ordine ' + o.codice + ' di DEB, provalo e se va tutto bene confermalo qui (ti chiede il codice e questo numero di telefono): ' + linkConferma(o.codice)) + '">Link conferma al cliente</a>' : '') +
    (o.stato !== 'annullato' ? '<label class="sr-only" for="st-' + o.id + '">Stato</label><select id="st-' + o.id + '" data-stato="' + o.id + '">' + ['nuovo', 'pagato', 'spedito', 'completato'].map(function (s) { return '<option value="' + s + '"' + (s === o.stato ? ' selected' : '') + '>' + STATI[s] + '</option>'; }).join('') + '</select>' +
      '<button type="button" class="btn-pic pericolo" data-annulla="' + o.id + '">Annulla ordine</button>' : '') + '</div></article>';
};

/* ---------- articoli ---------- */
var ARTS = [], cerca = '';
var articoliLista = function () {
  Promise.all([caricaCat(), sb.from('deb_products').select('*').order('created_at', {ascending: false}).order('ordine').then(ok)]).then(function (r) {
    ARTS = r[1]; disegnaArticoli();
  }).catch(function (e) { $('#contenuto').innerHTML = '<p class="avviso err">' + esc(errore(e)) + '</p>'; });
};
var nomeCat = function (id) { var c = CATS.filter(function (x) { return x.id === id; })[0]; return c ? c.nome : 'Senza categoria'; };
var STATO_ART = {in_attesa: 'In attesa (bloccato)', disponibile: 'In vendita', venduto: 'Venduto', nascosto: 'Nascosto'};
var nomeCatLungo = function (id) {
  var c = CATS.filter(function (x) { return x.id === id; })[0]; if (!c) return 'Senza categoria';
  var p = c.parent_id ? CATS.filter(function (x) { return x.id === c.parent_id; })[0] : null;
  return (p ? p.nome + ' › ' : '') + c.nome;
};
var catOrdinati = function () {
  var out = [];
  var giro = function (pid, liv) {
    CATS.filter(function (c) { return (c.parent_id || null) === pid; }).forEach(function (c) {
      out.push({c: c, liv: liv});
      if (liv < 3) giro(c.id, liv + 1);
    });
  };
  giro(null, 0);
  return out;
};
var disegnaArticoli = function () {
  var c = $('#contenuto');
  var lista = ARTS.filter(function (a) { return !cerca || (a.titolo + ' ' + nomeCatLungo(a.categoria_id)).toLowerCase().indexOf(cerca) !== -1; });
  var bloccati = ARTS.filter(function (a) { return a.stato === 'in_attesa'; }).length;
  c.innerHTML = '<div class="testa-pan"><h1>Articoli <span class="mut num" style="font-size:18px">' + ARTS.filter(function (a) { return a.stato === 'disponibile'; }).length + ' in vendita' + (bloccati ? ' · ' + bloccati + ' da sbloccare' : '') + '</span></h1><button class="b1" type="button" id="b-nuovo">+ Nuovo articolo</button></div>' +
    '<label class="sr-only" for="cerca">Cerca</label><input class="cerca" id="cerca" type="search" placeholder="Cerca un articolo" value="' + esc(cerca) + '">' +
    '<div class="lista-art">' + lista.map(function (a) {
      return '<div class="riga-wrap"><button type="button" class="riga-art" data-id="' + a.id + '"><span class="ph">' + (a.foto[0] ? '<img src="' + esc(urlFoto(a.foto[0])) + '" alt="" loading="lazy">' : '') + '</span>' +
        '<span><span class="t">' + esc(a.titolo || '(senza titolo)') + '</span><br><span class="s">' + esc(nomeCatLungo(a.categoria_id)) + ' · ' + STATO_ART[a.stato] + (a.quantita > 1 ? ' · ' + a.quantita + ' pezzi' : '') + '</span></span>' +
        '<span class="num" style="font-weight:700">' + euro(a.prezzo) + '</span></button>' +
        '<button type="button" class="btn-pic' + (a.stato === 'in_attesa' ? ' pubblica' : '') + '" data-pub="' + a.id + '">' + (a.stato === 'in_attesa' ? 'Sblocca' : (a.stato === 'disponibile' ? 'Blocca' : 'Sblocca')) + '</button></div>';
    }).join('') + '</div>';
  $('#b-nuovo').addEventListener('click', function () { modulo(null); });
  var ci = $('#cerca'); ci.addEventListener('input', function () { cerca = ci.value.trim().toLowerCase(); var p = ci.selectionStart; disegnaArticoli(); var n = $('#cerca'); n.focus(); n.setSelectionRange(p, p); });
  $$('.riga-art', c).forEach(function (b) { b.addEventListener('click', function () { modulo(ARTS.filter(function (a) { return a.id === Number(b.getAttribute('data-id')); })[0]); }); });
  $$('[data-pub]', c).forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      var id = Number(b.getAttribute('data-pub'));
      var a = ARTS.filter(function (x) { return x.id === id; })[0];
      var nuovoStato = a.stato === 'disponibile' ? 'in_attesa' : 'disponibile';
      b.disabled = true;
      sb.from('deb_products').update({stato: nuovoStato, updated_at: new Date().toISOString()}).eq('id', id).then(ok)
        .then(function () { toast(nuovoStato === 'disponibile' ? 'Articolo sbloccato: ora si vede sul sito' : 'Articolo bloccato: non si vede più sul sito'); articoliLista(); })
        .catch(function (err) { b.disabled = false; toast(errore(err), true); });
    });
  });
};
var CONDIZIONI = ['Nuovo', 'Ottimo', 'Buone condizioni', 'Da rivedere'];
var ultimaCat = function () { try { var v = Number(localStorage.getItem('deb-ultima-cat')); return CATS.some(function (x) { return x.id === v; }) ? v : null; } catch (e) { return null; } };
var modulo = function (a) {
  var nuovo = !a;
  a = a || {titolo: '', descrizione: '', prezzo: '', condizione: 'Buone condizioni', dettaglio: '', foto: [], quantita: 1, stato: 'in_attesa', categoria_id: ultimaCat() || ((CATS.filter(function (x) { return !x.parent_id; })[0] || CATS[0] || {}).id)};
  var fotos = (a.foto || []).slice();
  var c = $('#contenuto');
  c.innerHTML = '<div class="testa-pan"><button type="button" class="link-btn" id="b-indietro">← Tutti gli articoli</button></div>' +
    '<form class="modulo" id="f-art" novalidate><h1 style="font-size:26px">' + (nuovo ? 'Nuovo articolo' : 'Modifica articolo') + '</h1>' +
    '<div class="campo"><label>Foto <span class="mut" style="font-weight:400">(la prima è quella che si vede nel negozio)</span></label><div class="foto-ed" id="foto-ed"></div></div>' +
    '<div class="campo"><label for="a-titolo">Nome dell’articolo</label><input id="a-titolo" required maxlength="120" value="' + esc(a.titolo) + '" placeholder="Es. Lampada da tavolo in ottone"></div>' +
    '<div class="due"><div class="campo"><label for="a-prezzo">Prezzo (€)</label><input id="a-prezzo" required inputmode="decimal" value="' + esc(a.prezzo) + '" placeholder="15"></div>' +
    '<div class="campo"><label for="a-q">Pezzi disponibili</label><input id="a-q" type="number" min="0" max="999" value="' + esc(a.quantita) + '"></div></div>' +
    '<div class="campo"><label for="a-rias">Riassortimento automatico <span class="mut" style="font-weight:400">(facoltativo)</span></label><input id="a-rias" type="number" min="0" max="999" value="' + esc(a.riassortimento == null ? '' : a.riassortimento) + '" placeholder="Es. 20"><p class="consiglio">Per la roba che riportate sempre: quando l’articolo finisce, torna in vendita da solo con questo numero di pezzi. Lasciate vuoto per gli articoli nuovi con più di 10 pezzi (si riassortiscono da soli), mettete 0 per disattivarlo.</p></div>' +
    '<div class="campo"><label for="a-cat">Categoria</label>' + (nuovo && ultimaCat() ? '<p class="consiglio" style="margin:0 0 6px">Abbiamo lasciato la categoria dell’ultimo articolo: cambiatela se serve.</p>' : '') + '<select id="a-cat">' + catOrdinati().map(function (x) { return '<option value="' + x.c.id + '"' + (x.c.id === a.categoria_id ? ' selected' : '') + '>' + esc((x.liv ? '— ' : '') + x.c.nome) + '</option>'; }).join('') + '</select></div>' +
    '<div class="campo"><label for="a-cond">Condizione</label><select id="a-cond">' + (CONDIZIONI.indexOf(a.condizione) === -1 && a.condizione ? [a.condizione] : []).concat(CONDIZIONI).map(function (x) { return '<option' + (x === a.condizione ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></div>' +
    '<div class="campo"><label for="a-det">Taglia o dettaglio <span class="mut" style="font-weight:400">(facoltativo)</span></label><input id="a-det" maxlength="80" value="' + esc(a.dettaglio) + '" placeholder="Es. Taglia M, 30×20 cm"></div>' +
    '<div class="campo"><label for="a-desc">Descrizione</label><textarea id="a-desc" maxlength="1500" style="min-height:130px">' + esc(a.descrizione) + '</textarea><p class="consiglio">Scrivete com’è davvero: condizioni, misure, difetti. Aiuta a vendere e a evitare resi.</p></div>' +
    '<div class="campo"><label for="a-stato">Sul sito</label><select id="a-stato">' + Object.keys(STATO_ART).map(function (s) { return '<option value="' + s + '"' + (s === a.stato ? ' selected' : '') + '>' + STATO_ART[s] + '</option>'; }).join('') + '</select><p class="consiglio">Lasciatelo su “In attesa” e l’articolo resta bloccato: dall’elenco potete sbloccarlo con un tocco quando è pronto.</p></div>' +
    '<div class="salva-barra"><button class="b1" type="submit" id="b-salva">' + (nuovo ? 'Salva articolo' : 'Salva modifiche') + '</button>' +
    (nuovo ? '' : '<button class="btn-pic pericolo" type="button" id="b-elimina">Elimina</button>') + '</div></form>';
  var disegnaFoto = function () {
    $('#foto-ed').innerHTML = fotos.map(function (f, i) {
      return '<figure><img src="' + esc(urlFoto(f)) + '" alt="">' + (i === 0 ? '<span class="prima">Copertina</span>' : '') +
        '<div class="ctr">' + (i > 0 ? '<button type="button" data-prima="' + i + '" aria-label="Usa come copertina">★</button>' : '') + '<button type="button" data-togli="' + i + '" aria-label="Togli foto">✕</button></div></figure>';
    }).join('') + (fotos.length < 8 ? '<label class="aggiungi-foto">+ Aggiungi foto<input type="file" accept="image/*" multiple id="in-foto"></label>' : '');
    $$('[data-togli]').forEach(function (b) { b.addEventListener('click', function () { fotos.splice(Number(b.getAttribute('data-togli')), 1); disegnaFoto(); }); });
    $$('[data-prima]').forEach(function (b) { b.addEventListener('click', function () { var i = Number(b.getAttribute('data-prima')); fotos.unshift(fotos.splice(i, 1)[0]); disegnaFoto(); }); });
    var inp = $('#in-foto');
    if (inp) inp.addEventListener('change', function () {
      var files = Array.prototype.slice.call(inp.files).slice(0, 8 - fotos.length);
      if (!files.length) return;
      toast('Caricamento di ' + files.length + ' foto…');
      files.reduce(function (p, f) { return p.then(function () { return carica(f).then(function (u) { fotos.push(u); disegnaFoto(); }); }); }, Promise.resolve())
        .then(function () { toast('Foto caricate'); }).catch(function (e) { toast(errore(e), true); });
    });
  };
  disegnaFoto();
  $('#b-indietro').addEventListener('click', articoliLista);
  $('#f-art').addEventListener('submit', function (e) {
    e.preventDefault();
    var prezzo = Number(String($('#a-prezzo').value).replace(',', '.'));
    if (!$('#a-titolo').value.trim()) { toast('Scrivete il nome dell’articolo.', true); $('#a-titolo').focus(); return; }
    if (!(prezzo >= 0) || $('#a-prezzo').value === '') { toast('Scrivete un prezzo valido, es. 15 o 12,50.', true); $('#a-prezzo').focus(); return; }
    if (!fotos.length && !confirm('L’articolo non ha foto. Pubblicarlo lo stesso?')) return;
    var q = Math.max(0, parseInt($('#a-q').value, 10) || 0);
    var stato = $('#a-stato').value;
    if (stato === 'disponibile' && q === 0) q = 1;
    var riasRaw = $('#a-rias').value.trim();
    var rias = riasRaw === '' ? null : Math.max(0, parseInt(riasRaw, 10) || 0);
    if (rias === null && $('#a-cond').value.trim() === 'Nuovo' && q > 10) rias = q;
    if (rias === 0) rias = null;
    var dati = {titolo: $('#a-titolo').value.trim(), prezzo: prezzo, quantita: q, riassortimento: rias, categoria_id: Number($('#a-cat').value), condizione: $('#a-cond').value.trim(),
      dettaglio: $('#a-det').value.trim(), descrizione: $('#a-desc').value.trim(), stato: stato, foto: fotos, updated_at: new Date().toISOString()};
    var b = $('#b-salva'); b.disabled = true;
    if (nuovo) { try { localStorage.setItem('deb-ultima-cat', String(dati.categoria_id)); } catch (e2) {} }
    (nuovo ? sb.from('deb_products').insert(dati) : sb.from('deb_products').update(dati).eq('id', a.id)).then(ok)
      .then(function () { toast(nuovo ? (dati.stato === 'disponibile' ? 'Articolo pubblicato' : 'Articolo salvato e bloccato') : 'Modifiche salvate'); articoliLista(); })
      .catch(function (err) { b.disabled = false; toast(errore(err), true); });
  });
  var bel = $('#b-elimina');
  if (bel) bel.addEventListener('click', function () {
    if (!confirm('Eliminare “' + a.titolo + '”? Se è solo venduto, meglio impostarlo come “Venduto”.')) return;
    sb.from('deb_products').delete().eq('id', a.id).then(ok).then(function () { toast('Articolo eliminato'); articoliLista(); }).catch(function (err) { toast(errore(err), true); });
  });
};
var carica = function (file) {
  return new Promise(function (res, rej) {
    var img = new Image(), u = URL.createObjectURL(file);
    img.onload = function () {
      var max = 1600, s = Math.min(1, max / Math.max(img.width, img.height));
      var c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(function (b) { if (b) res(b); else { var e = new Error('Questa foto non si riesce a leggere: provate con un’altra.'); e.nostro = true; rej(e); } }, 'image/jpeg', 0.84);
    };
    img.onerror = function () { var e = new Error('Questa foto non si riesce a leggere: provate con un’altra.'); e.nostro = true; rej(e); };
    img.src = u;
  }).then(function (blob) {
    var path = CFG.site + '/articoli/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
    return sb.storage.from(CFG.bucket).upload(path, blob, {contentType: 'image/jpeg', cacheControl: '31536000', upsert: false}).then(function (r) {
      if (r.error) throw r.error;
      return CFG.url + '/storage/v1/object/public/' + CFG.bucket + '/' + path;
    });
  });
};

/* ---------- categorie ---------- */
var categorie = function () {
  Promise.all([caricaCat(), sb.from('deb_products').select('categoria_id').then(ok)]).then(function (r) {
    var uso = {}; r[1].forEach(function (p) { uso[p.categoria_id] = (uso[p.categoria_id] || 0) + 1; });
    var c = $('#contenuto');
    var ord = catOrdinati();
    var sib = function (x) { return CATS.filter(function (y) { return (y.parent_id || null) === (x.parent_id || null); }).sort(function (a, b) { return a.ordine - b.ordine; }); };
    c.innerHTML = '<div class="testa-pan"><h1>Categorie</h1></div><p class="mut" style="margin-bottom:10px">Sul sito si vedono solo le categorie con almeno un articolo in vendita. Le sottocategorie stanno sotto il reparto scelto.</p>' +
      ord.map(function (x) {
        var cat = x.c, fratelli = sib(cat), pos = fratelli.indexOf(cat);
        var padre = cat.parent_id ? CATS.filter(function (y) { return y.id === cat.parent_id; })[0] : null;
        return '<div class="riga-cat"><div><label class="sr-only" for="cat-' + cat.id + '">Nome</label><input type="text" id="cat-' + cat.id + '" data-nome="' + cat.id + '" value="' + esc(cat.nome) + '"' + (x.liv ? ' style="margin-left:' + (x.liv * 18) + 'px;max-width:calc(100% - ' + (x.liv * 18) + 'px)"' : '') + '><div class="consiglio"' + (x.liv ? ' style="margin-left:' + (x.liv * 18) + 'px"' : '') + '>' + (padre ? 'Sottocategoria di ' + esc(padre.nome) + ' · ' : '') + (uso[cat.id] || 0) + ' articoli</div></div>' +
          '<div class="ctr"><button type="button" data-muovi="' + cat.id + '|-1" aria-label="Sposta su"' + (pos === 0 ? ' disabled' : '') + '>↑</button><button type="button" data-muovi="' + cat.id + '|1" aria-label="Sposta giù"' + (pos === fratelli.length - 1 ? ' disabled' : '') + '>↓</button>' +
          (uso[cat.id] || CATS.some(function (y) { return y.parent_id === cat.id; }) ? '' : '<button type="button" data-del="' + cat.id + '" aria-label="Elimina categoria">✕</button>') + '</div></div>';
      }).join('') +
      '<form id="f-cat" class="riga-cat" style="border:0;margin-top:10px"><div><label class="sr-only" for="cat-nuova">Nuova categoria</label><input type="text" id="cat-nuova" placeholder="Nuova categoria, es. Arredamento" maxlength="60"><label for="cat-padre" class="consiglio" style="display:block;margin-top:8px">Dentro quale reparto?</label><select id="cat-padre" style="min-height:46px;border:1.5px solid var(--line);border-radius:var(--r);padding:0 10px;background:#fff;font:inherit"><option value="">Nessuno (reparto principale)</option>' + radiciCat().map(function (x) { return '<option value="' + x.id + '">' + esc(x.nome) + '</option>'; }).join('') + '</select></div><button class="b1" type="submit">Aggiungi</button></form>';
    $$('[data-nome]', c).forEach(function (inp) {
      inp.addEventListener('change', function () {
        var v = inp.value.trim(); if (!v) return;
        sb.from('deb_categories').update({nome: v}).eq('id', Number(inp.getAttribute('data-nome'))).then(ok).then(function () { toast('Nome salvato'); }).catch(function (e) { toast(errore(e), true); });
      });
    });
    var muovi = function (id, dir) {
      var cat = CATS.filter(function (x) { return x.id === id; })[0]; if (!cat) return;
      var fratelli = sib(cat), k = fratelli.indexOf(cat), j = k + dir;
      if (j < 0 || j >= fratelli.length) return;
      var a = fratelli[k], b = fratelli[j];
      Promise.all([sb.from('deb_categories').update({ordine: j}).eq('id', a.id), sb.from('deb_categories').update({ordine: k}).eq('id', b.id)])
        .then(function (rr) { rr.forEach(ok); categorie(); })
        .catch(function (e) { toast(errore(e), true); });
    };
    $$('[data-muovi]', c).forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-muovi').split('|');
        muovi(Number(v[0]), Number(v[1]));
      });
    });
    $$('[data-del]', c).forEach(function (b) {
      b.addEventListener('click', function () {
        if (!confirm('Eliminare questa categoria vuota?')) return;
        sb.from('deb_categories').delete().eq('id', Number(b.getAttribute('data-del'))).then(ok).then(categorie).catch(function (e) { toast(errore(e), true); });
      });
    });
    $('#f-cat').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = $('#cat-nuova').value.trim(); if (!v) return;
      var padre = $('#cat-padre').value;
      var slug = v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString(36).slice(-3);
      var ordine = CATS.filter(function (x) { return (x.parent_id || null) === (padre ? Number(padre) : null); }).length;
      sb.from('deb_categories').insert({nome: v, slug: slug, ordine: ordine, parent_id: padre ? Number(padre) : null}).then(ok).then(function () { toast('Categoria aggiunta'); categorie(); }).catch(function (e2) { toast(errore(e2), true); });
    });
  }).catch(function (e) { $('#contenuto').innerHTML = '<p class="avviso err">' + esc(errore(e)) + '</p>'; });
};
var radiciCat = function () { return CATS.filter(function (x) { return !x.parent_id; }).sort(function (a, b) { return a.ordine - b.ordine; }); };

/* ---------- pubblicità: spazi a pagamento per altre attività ---------- */
var ADS = [];
var oggiISO = function () { return new Date().toISOString().slice(0, 10); };
var statoAd = function (x) {
  if (!x.attivo) return 'Spento';
  if (x.fino_al && x.fino_al < oggiISO()) return 'Scaduto il ' + x.fino_al.split('-').reverse().join('/');
  return 'Sul sito' + (x.fino_al ? ' fino al ' + x.fino_al.split('-').reverse().join('/') : '');
};
var pubblicita = function () {
  sb.from('deb_ads').select('*').order('ordine').order('id').then(ok).then(function (r) {
    ADS = r;
    var c = $('#contenuto');
    var attivi = ADS.filter(function (x) { return statoAd(x).indexOf('Sul sito') === 0; }).length;
    c.innerHTML = '<div class="testa-pan"><h1>Pubblicità <span class="mut num" style="font-size:18px">' + attivi + ' sul sito</span></h1><button class="b1" type="button" id="b-nuova-ad">+ Nuova pubblicità</button></div>' +
      '<p class="mut" style="margin-bottom:10px">Gli spazi per le attività che vi pagano per farsi vedere. Compaiono in home nella fascia “Pubblicità”, nell’ordine di questa lista. Spegneteli quando il periodo pagato finisce, oppure mettete la data di fine: dopo quel giorno spariscono da soli.</p>' +
      '<div class="lista-art">' + (ADS.length ? ADS.map(function (x, i) {
        return '<div class="riga-wrap"><div class="riga-art" role="button" tabindex="0" data-ad="' + x.id + '"><span class="ph">' + (x.foto ? '<img src="' + esc(urlFoto(x.foto)) + '" alt="" loading="lazy">' : '') + '</span>' +
          '<span><span class="t">' + esc(x.nome || '(senza nome)') + '</span><br><span class="s">' + esc(statoAd(x)) + '</span></span>' +
          '<span class="ctr-ad"><button type="button" class="btn-pic" data-su="' + i + '" aria-label="Sposta su"' + (i === 0 ? ' disabled' : '') + '>↑</button><button type="button" class="btn-pic" data-giu="' + i + '" aria-label="Sposta giù"' + (i === ADS.length - 1 ? ' disabled' : '') + '>↓</button></span></div>' +
          '<button type="button" class="btn-pic' + (x.attivo ? '' : ' pubblica') + '" data-onoff="' + x.id + '">' + (x.attivo ? 'Spegni' : 'Accendi') + '</button></div>';
      }).join('') : '<p class="vuoto" style="padding:18px 0">Nessuna pubblicità per ora. Premete “+ Nuova pubblicità” per aggiungere la prima.</p>') + '</div>';
    $('#b-nuova-ad').addEventListener('click', function () { moduloAd(null); });
    $$('[data-ad]', c).forEach(function (b) {
      var apriAd = function (e) { if (e.target.closest('[data-su],[data-giu]')) return; moduloAd(ADS.filter(function (x) { return x.id === Number(b.getAttribute('data-ad')); })[0]); };
      b.addEventListener('click', apriAd);
      b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apriAd(e); } });
    });
    var scambia = function (i, j) {
      var a = ADS[i], b = ADS[j]; if (!a || !b) return;
      Promise.all([sb.from('deb_ads').update({ordine: j}).eq('id', a.id), sb.from('deb_ads').update({ordine: i}).eq('id', b.id)])
        .then(function (rr) { rr.forEach(ok); ADS.forEach(function (x, k) { if (x !== a && x !== b && x.ordine !== k) sb.from('deb_ads').update({ordine: k}).eq('id', x.id).then(function () {}); }); pubblicita(); })
        .catch(function (e) { toast(errore(e), true); });
    };
    $$('[data-su]', c).forEach(function (b) { b.addEventListener('click', function (e) { e.stopPropagation(); var i = Number(b.getAttribute('data-su')); scambia(i, i - 1); }); });
    $$('[data-giu]', c).forEach(function (b) { b.addEventListener('click', function (e) { e.stopPropagation(); var i = Number(b.getAttribute('data-giu')); scambia(i, i + 1); }); });
    $$('[data-onoff]', c).forEach(function (b) {
      b.addEventListener('click', function () {
        var x = ADS.filter(function (y) { return y.id === Number(b.getAttribute('data-onoff')); })[0];
        if (!x.attivo && !x.nome) { toast('Prima scrivete il nome dell’attività.', true); moduloAd(x); return; }
        b.disabled = true;
        sb.from('deb_ads').update({attivo: !x.attivo}).eq('id', x.id).then(ok)
          .then(function () { toast(x.attivo ? 'Pubblicità spenta: non si vede più sul sito' : 'Pubblicità accesa: ora si vede in home'); pubblicita(); })
          .catch(function (e) { b.disabled = false; toast(errore(e), true); });
      });
    });
  }).catch(function (e) { $('#contenuto').innerHTML = '<p class="avviso err">' + esc(errore(e)) + '</p>'; });
};
var moduloAd = function (a) {
  var nuovo = !a;
  a = a || {nome: '', testo: '', foto: '', link: '', telefono: '', attivo: true, fino_al: null};
  var foto = a.foto || '';
  var c = $('#contenuto');
  c.innerHTML = '<div class="testa-pan"><button type="button" class="link-btn" id="b-indietro-ad">← Tutte le pubblicità</button></div>' +
    '<form class="modulo" id="f-ad" novalidate><h1 style="font-size:26px">' + (nuovo ? 'Nuova pubblicità' : 'Modifica pubblicità') + '</h1>' +
    '<div class="campo"><label>Foto o logo dell’attività</label><div class="foto-ed" id="foto-ad"></div></div>' +
    '<div class="campo"><label for="ad-nome">Nome dell’attività</label><input id="ad-nome" required maxlength="80" value="' + esc(a.nome) + '" placeholder="Es. Pizzeria Da Mario"></div>' +
    '<div class="campo"><label for="ad-testo">Testo breve <span class="mut" style="font-weight:400">(facoltativo)</span></label><textarea id="ad-testo" maxlength="220" style="min-height:90px" placeholder="Es. Pizza al forno a legna a Bono. Sconto del 10% per chi viene da DEB.">' + esc(a.testo) + '</textarea><p class="consiglio">Massimo un paio di frasi: cosa fanno e dove sono.</p></div>' +
    '<div class="campo"><label for="ad-link">Link <span class="mut" style="font-weight:400">(sito, Instagram o Facebook, facoltativo)</span></label><input id="ad-link" inputmode="url" maxlength="300" value="' + esc(a.link) + '" placeholder="Es. instagram.com/pizzeriadamario"></div>' +
    '<div class="campo"><label for="ad-tel">Telefono o WhatsApp <span class="mut" style="font-weight:400">(facoltativo)</span></label><input id="ad-tel" inputmode="tel" maxlength="30" value="' + esc(a.telefono) + '" placeholder="Es. 333 123 4567"></div>' +
    '<div class="due"><div class="campo"><label for="ad-fine">Sul sito fino al <span class="mut" style="font-weight:400">(facoltativo)</span></label><input id="ad-fine" type="date" value="' + esc(a.fino_al || '') + '"><p class="consiglio">Dopo questa data sparisce da solo. Vuoto = finché non lo spegnete.</p></div>' +
    '<div class="campo"><label for="ad-attivo">Sul sito</label><select id="ad-attivo"><option value="1"' + (a.attivo ? ' selected' : '') + '>Acceso</option><option value="0"' + (a.attivo ? '' : ' selected') + '>Spento</option></select></div></div>' +
    '<div class="salva-barra"><button class="b1" type="submit" id="b-salva-ad">' + (nuovo ? 'Salva pubblicità' : 'Salva modifiche') + '</button>' +
    (nuovo ? '' : '<button class="btn-pic pericolo" type="button" id="b-elimina-ad">Elimina</button>') + '</div></form>';
  var disegna = function () {
    $('#foto-ad').innerHTML = (foto ? '<figure><img src="' + esc(urlFoto(foto)) + '" alt=""><div class="ctr"><button type="button" id="b-togli-ad" aria-label="Togli foto">✕</button></div></figure>' : '') +
      (foto ? '' : '<label class="aggiungi-foto">+ Aggiungi foto<input type="file" accept="image/*" id="in-foto-ad"></label>');
    var t = $('#b-togli-ad'); if (t) t.addEventListener('click', function () { foto = ''; disegna(); });
    var inp = $('#in-foto-ad');
    if (inp) inp.addEventListener('change', function () {
      if (!inp.files[0]) return;
      toast('Caricamento della foto…');
      carica(inp.files[0]).then(function (u) { foto = u; disegna(); toast('Foto caricata'); }).catch(function (e) { toast(errore(e), true); });
    });
  };
  disegna();
  $('#b-indietro-ad').addEventListener('click', pubblicita);
  $('#f-ad').addEventListener('submit', function (e) {
    e.preventDefault();
    var nome = $('#ad-nome').value.trim();
    if (!nome) { toast('Scrivete il nome dell’attività.', true); $('#ad-nome').focus(); return; }
    var link = $('#ad-link').value.trim();
    if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link.replace(/^\/+/, '');
    if (link && !/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(link)) { toast('Il link non sembra giusto: es. instagram.com/nome o www.sito.it', true); $('#ad-link').focus(); return; }
    var tel = $('#ad-tel').value.trim();
    if (tel && tel.replace(/\D/g, '').length < 6) { toast('Il numero di telefono non sembra completo.', true); $('#ad-tel').focus(); return; }
    var dati = {nome: nome, testo: $('#ad-testo').value.trim(), foto: foto, link: link, telefono: tel, attivo: $('#ad-attivo').value === '1', fino_al: $('#ad-fine').value || null};
    if (nuovo) dati.ordine = ADS.length;
    var b = $('#b-salva-ad'); b.disabled = true;
    (nuovo ? sb.from('deb_ads').insert(dati) : sb.from('deb_ads').update(dati).eq('id', a.id)).then(ok)
      .then(function () { toast(dati.attivo ? 'Salvata: si vede già in home' : 'Salvata (spenta, non si vede sul sito)'); pubblicita(); })
      .catch(function (err) { b.disabled = false; toast(errore(err), true); });
  });
  var bel = $('#b-elimina-ad');
  if (bel) bel.addEventListener('click', function () {
    if (!confirm('Eliminare la pubblicità di “' + a.nome + '”? Se volete solo toglierla per un po’, meglio “Spegni”.')) return;
    sb.from('deb_ads').delete().eq('id', a.id).then(ok).then(function () { toast('Pubblicità eliminata'); pubblicita(); }).catch(function (err) { toast(errore(err), true); });
  });
};

/* ---------- negozio: mappa, contatti, spedizione, accesso ---------- */
var impostazioni = function () {
  Promise.all([sb.from('deb_settings').select('*').then(ok), sb.auth.getUser().then(function (r) { return (r && r.data && r.data.user) || null; }).catch(function () { return null; })]).then(function (rr) {
    var r = rr[0], utente = rr[1];
    var v = {}; r.forEach(function (x) { v[x.key] = x.value; });
    var c = $('#contenuto');
    c.innerHTML = '<div class="testa-pan"><h1>Negozio</h1></div><form class="modulo" id="f-imp">' +
      '<h2 class="tit-sezione">Dove siamo</h2>' +
      '<div class="campo"><label for="i-indirizzo">Indirizzo del negozio</label><input id="i-indirizzo" maxlength="120" value="' + esc(v.indirizzo || '') + '" placeholder="Via Roma 12, Anela (SS)"><p class="consiglio">Compare nel piè di pagina del sito e sotto la mappa.</p></div>' +
      '<div class="campo"><label for="i-orari">Orari di apertura <span class="mut" style="font-weight:400">(facoltativo)</span></label><input id="i-orari" maxlength="160" value="' + esc(v.orari || '') + '" placeholder="Es. Lun–Sab 9:00–13:00 / 16:00–20:00"><p class="consiglio">Se lo lasci vuoto, sul sito non compare niente.</p></div>' +
      '<div class="campo"><label for="i-mappa">Indirizzo sulla mappa</label><input id="i-mappa" maxlength="160" value="' + esc(v.mappa || '') + '" placeholder="Via Roma 12, Anela SS"><p class="consiglio">La mappa Google si aggiorna da sola. Se lo lasci vuoto usa l’indirizzo del negozio.</p><a class="consiglio" id="a-mappa" href="#" target="_blank" rel="noopener">Apri la mappa per controllare</a></div>' +
      '<div class="campo"><label for="i-zoom">Quanto vicino</label><select id="i-zoom">' + [13, 14, 15, 16, 17, 18].map(function (z) { return '<option value="' + z + '"' + (Number(v.mappa_zoom || 15) === z ? ' selected' : '') + '>' + (z <= 14 ? 'Paese intero' : z === 15 ? 'Vicino al negozio' : z === 16 ? 'Vicino, dettagliato' : 'Molto vicino (vie)') + '</option>'; }).join('') + '</select></div>' +
      '<h2 class="tit-sezione">Spedizione</h2>' +
      '<div class="due"><div class="campo"><label for="i-costo">Costo spedizione (€)</label><input id="i-costo" inputmode="decimal" value="' + esc(v.spedizione_costo) + '"></div>' +
      '<div class="campo"><label for="i-soglia">Gratis da (€)</label><input id="i-soglia" inputmode="decimal" value="' + esc(v.soglia_gratis) + '"></div></div>' +
      '<p class="consiglio">Il cliente paga una sola spedizione per ordine, anche se ci sono articoli di privati. Il ritiro in negozio è sempre gratis.</p>' +
      '<div class="campo"><label for="i-regalo">Confezione regalo (€)</label><input id="i-regalo" inputmode="decimal" value="' + esc(v.regalo_costo || '1') + '"><p class="consiglio">Il cliente la sceglie quando fa l’ordine: carta regalo, la preparate voi.</p></div>' +
      '<h2 class="tit-sezione">Contatti</h2>' +
      '<div class="campo"><label for="i-wa">Numero WhatsApp per gli ordini</label><input id="i-wa" inputmode="tel" value="' + esc(v.whatsapp) + '"></div>' +
      '<div class="campo"><label for="i-ig">Instagram del negozio <span class="mut" style="font-weight:400">(nome senza @)</span></label><input id="i-ig" maxlength="60" value="' + esc(v.instagram || '') + '" placeholder="deb_anela"><p class="consiglio">Compare in fondo a tutte le pagine del sito. Vuoto = non compare.</p></div>' +
      '<h2 class="tit-sezione">Modalità ferie</h2>' +
      '<div class="campo"><label for="i-ferie">Negozio online</label><select id="i-ferie"><option value="0"' + (String(v.ferie || '0') === '1' ? '' : ' selected') + '>Aperto (i clienti vedono e comprano)</option><option value="1"' + (String(v.ferie || '0') === '1' ? ' selected' : '') + '>Chiuso per ferie (i clienti vedono solo l\u2019avviso)</option></select><p class="consiglio">Con le ferie attive il sito mostra l\u2019avviso di chiusura e non si può comprare. Tu puoi comunque vedere il negozio aprendo https://negoziodellusatodeb.it/?anteprima=1</p></div>' +
      '<div class="campo"><label for="i-ferie-msg">Messaggio di chiusura <span class="mut" style="font-weight:400">(facoltativo)</span></label><input id="i-ferie-msg" maxlength="200" value="' + esc(v.ferie_messaggio || '') + '" placeholder="Es. Torniamo il 25 agosto con tanti nuovi articoli!"><p class="consiglio">Se lo lasci vuoto compare il messaggio standard.</p></div>' +
      '<div class="salva-barra"><button class="b1" type="submit" id="b-salva-imp">Salva</button></div></form>' +
      '<h2 class="tit-sezione">Accesso al pannello</h2>' +
      '<form class="modulo" id="f-pw"><p class="consiglio" style="margin-bottom:12px">Utente: <b>' + esc(utente && utente.email ? utente.email.split('@')[0] : 'deb') + '</b>. Qui cambi la password: dalla prossima volta entri con quella nuova.</p>' +
      '<div class="due"><div class="campo"><label for="i-pw">Nuova password</label><input id="i-pw" type="password" autocomplete="new-password" minlength="8" placeholder="Almeno 8 caratteri"></div>' +
      '<div class="campo"><label for="i-pw2">Ripetila</label><input id="i-pw2" type="password" autocomplete="new-password" minlength="8"></div></div>' +
      '<div class="salva-barra"><button class="b1" type="submit" id="b-pw">Cambia password</button></div></form>';

    var linkMappa = function () {
      var q = $('#i-mappa').value.trim() || $('#i-indirizzo').value.trim() || 'Via Roma 12, Anela SS';
      $('#a-mappa').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
    };
    linkMappa();
    $('#i-mappa').addEventListener('input', linkMappa);
    $('#i-indirizzo').addEventListener('input', linkMappa);

    $('#f-imp').addEventListener('submit', function (e) {
      e.preventDefault();
      var ind = $('#i-indirizzo').value.trim(), orari = $('#i-orari').value.trim(), mappa = $('#i-mappa').value.trim();
      var costo = Number($('#i-costo').value.replace(',', '.')), soglia = Number($('#i-soglia').value.replace(',', '.')), regalo = Number($('#i-regalo').value.replace(',', '.'));
      var wa = $('#i-wa').value.replace(/\D/g, ''); if (/^3\d{8,9}$/.test(wa)) wa = '39' + wa;
      if (!ind) { toast('Scrivete l’indirizzo del negozio.', true); $('#i-indirizzo').focus(); return; }
      if (!(costo >= 0) || !(soglia >= 0) || !(regalo >= 0) || wa.length < 10) { toast('Controllate i valori: numeri senza lettere e WhatsApp completo.', true); return; }
      var b = $('#b-salva-imp'); b.disabled = true;
      sb.from('deb_settings').upsert([
        {key: 'indirizzo', value: ind},
        {key: 'orari', value: orari},
        {key: 'mappa', value: mappa || ind},
        {key: 'mappa_zoom', value: String($('#i-zoom').value)},
        {key: 'spedizione_costo', value: String(costo)},
        {key: 'soglia_gratis', value: String(soglia)},
        {key: 'regalo_costo', value: String(regalo)},
        {key: 'whatsapp', value: wa},
        {key: 'instagram', value: ($('#i-ig').value.trim().match(/instagram\.com\/([^\/?#\s]+)/i) || [null, $('#i-ig').value.trim()])[1].replace(/^@+/, '').replace(/\/+$/, '')},
        {key: 'ferie', value: $('#i-ferie').value},
        {key: 'ferie_messaggio', value: $('#i-ferie-msg').value.trim()}
      ]).then(ok).then(function () {
        toast('Salvato: mappa, indirizzo e contatti sono già aggiornati sul sito');
      }).catch(function (e2) { toast(errore(e2), true); }).then(function () { b.disabled = false; });
    });

    $('#f-pw').addEventListener('submit', function (e) {
      e.preventDefault();
      var p = $('#i-pw').value, p2 = $('#i-pw2').value;
      if (p.length < 8) { toast('La password deve avere almeno 8 caratteri.', true); $('#i-pw').focus(); return; }
      if (p !== p2) { toast('Le due password non coincidono.', true); $('#i-pw2').focus(); return; }
      var b = $('#b-pw'); b.disabled = true;
      sb.auth.updateUser({password: p}).then(function (r2) {
        if (r2.error) throw r2.error;
        toast('Password cambiata: dalla prossima volta usate quella nuova.');
        $('#f-pw').reset();
      }).catch(function (e2) { toast(errore(e2), true); }).then(function () { b.disabled = false; });
    });
  }).catch(function (e) { $('#contenuto').innerHTML = '<p class="avviso err">' + esc(errore(e)) + '</p>'; });
};

/* ---------- vendite dei clienti ---------- */
var VS = {in_attesa: 'Da verificare', pubblicato: 'Online', rifiutato: 'Rifiutato', venduto: 'Venduto'};
var CLI = {}, ITEMS_V = [];
var vendite = function () {
  Promise.all([
    sb.from('deb_seller_items').select('*').order('created_at', {ascending: false}).limit(200).then(ok),
    sb.from('deb_payouts').select('*').order('created_at', {ascending: false}).limit(100).then(ok),
    sb.from('deb_customers').select('id,nome,cognome,telefono,email').then(ok),
    sb.from('deb_seller_shipments').select('*').in('stato', ['attesa_pagamento', 'da_spedire', 'spedito']).order('created_at', {ascending: false}).limit(100).then(ok),
    sb.from('deb_seller_shipments').select('id,order_id,product_id,qty,stato,costo_etichetta').in('stato', ['da_spedire', 'spedito']).limit(2000).then(ok).then(function (tutte) {
      var ids = tutte.map(function (x) { return x.product_id; }).filter(Boolean);
      var oids = tutte.map(function (x) { return x.order_id; }).filter(Boolean);
      if (!ids.length) return [tutte, [], []];
      return Promise.all([
        sb.from('deb_products').select('id,prezzo').in('id', ids).then(ok),
        oids.length ? sb.from('deb_orders').select('id,spedizione,articoli').in('id', oids).then(ok) : []
      ]).then(function (x) { return [tutte, x[0], x[1]]; });
    })
  ]).then(function (r) {
    var items = r[0], payouts = r[1];
    var prezzi = {}; r[4][1].forEach(function (x) { prezzi[x.id] = Number(x.prezzo) || 0; });
    var budgetComm = r[4][0].reduce(function (s, x) { return s + (prezzi[x.product_id] || 0) * (x.qty || 1) * 0.30; }, 0);
    /* spedizione pagata dal cliente: va nel budget quando l'ordine contiene solo articoli di privati */
    var budgetSped = r[4][2].reduce(function (s, o) {
      var tot = (o.articoli || []).reduce(function (n, a) { return n + (a.qty || 1); }, 0);
      var priv = r[4][0].filter(function (x) { return x.order_id === o.id; }).reduce(function (n, x) { return n + (x.qty || 1); }, 0);
      return s + (tot > 0 && priv >= tot ? Number(o.spedizione) || 0 : 0);
    }, 0);
    var budgetIn = budgetComm + budgetSped;
    var budgetOut = r[4][0].reduce(function (s, x) { return s + (Number(x.costo_etichetta) || 0); }, 0);
    var senzaCosto = r[4][0].filter(function (x) { return x.costo_etichetta == null; }).length;
    var saldo = budgetIn - budgetOut;
    CLI = {}; r[2].forEach(function (x) { CLI[x.id] = x; });
    var sped = r[3].filter(function (x) { return x.stato !== 'spedito' || (Date.now() - new Date(x.spedito_at || x.created_at).getTime()) < 14 * 864e5; });
    items.forEach(function (a) { if (!a.seller_tel && CLI[a.seller_id]) a.seller_tel = CLI[a.seller_id].telefono || ''; });
    var attesa = items.filter(function (x) { return x.stato === 'in_attesa'; });
    var altre = items.filter(function (x) { return x.stato !== 'in_attesa'; });
    var daPagare = payouts.filter(function (x) { return x.stato === 'da_pagare'; }).reduce(function (s, x) { return s + Number(x.importo); }, 0);
    $('#n-vendite').textContent = attesa.length || '';
    var c = $('#contenuto');
    c.innerHTML = '<div class="testa-pan"><h1>Vendite clienti</h1><span class="mut" style="font-size:14px">Commissione negozio 30% · al cliente il 70%</span></div>' +
      '<p class="mut" style="margin-bottom:14px">Ogni articolo mandato da un cliente resta fermo finché non lo approvate. Solo dopo la verifica va online.</p>' +
      '<section class="budget" style="border:1.5px solid var(--line);border-radius:12px;padding:16px;margin:6px 0 18px">' +
      '<h2 style="font-size:19px;margin:0 0 4px">Budget spedizioni</h2>' +
      '<p class="mut" style="font-size:14px;margin:0 0 12px">Qui entrano il 30% del negozio su ogni articolo di privati venduto e la spedizione pagata dal cliente quando l’ordine ha solo articoli di privati. Da qui prendete i soldi per le etichette dei privati. È un conteggio: i soldi veri sono sul vostro conto.</p>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;text-align:center">' +
      '<div><div class="mut" style="font-size:13px">Entrato</div><b class="num" style="font-size:20px">' + euro(budgetIn) + '</b><div class="mut" style="font-size:12px">30% ' + euro(budgetComm) + ' · spedizioni ' + euro(budgetSped) + '</div></div>' +
      '<div><div class="mut" style="font-size:13px">Speso in etichette</div><b class="num" style="font-size:20px">' + euro(budgetOut) + '</b></div>' +
      '<div><div class="mut" style="font-size:13px">Disponibile</div><b class="num" style="font-size:22px;color:' + (saldo < 0 ? 'var(--err)' : 'var(--ok)') + '">' + euro(saldo) + '</b></div></div>' +
      (senzaCosto ? '<p class="mut" style="font-size:13px;margin:10px 0 0">' + senzaCosto + (senzaCosto > 1 ? ' spedizioni senza' : ' spedizione senza') + ' costo etichetta: scrivetelo con il pulsante «Etichetta €» qui sotto.</p>' : '') +
      '</section>' +
      '<h2 style="font-size:19px;margin:18px 0 8px">Da verificare (' + attesa.length + ')</h2>' +
      (attesa.length ? attesa.map(schedaVendita).join('') : '<p class="vuoto">Nessuna richiesta in attesa.</p>') +
      '<h2 style="font-size:19px;margin:26px 0 8px">Spedizioni dei privati (' + sped.filter(function (x) { return x.stato === 'da_spedire'; }).length + ' da spedire)</h2>' +
      '<p class="mut" style="margin-bottom:8px;font-size:14px">Quando segnate un ordine come “Pagato”, il venditore ha 1 giorno lavorativo per spedire. Il suo 70% si sblocca quando il cliente conferma la consegna.</p>' +
      (sped.length ? sped.map(function (x) {
        var v = CLI[x.seller_id] || {}, tardi = x.stato === 'da_spedire' && x.scadenza && x.scadenza < new Date().toISOString().slice(0, 10);
        var wv = waNum(v.telefono);
        return '<div class="riga-pag"><div><b>' + esc(x.titolo) + '</b><div class="mut">Ordine ' + esc(x.order_code) + ' · venditore ' + esc(((v.nome || '') + ' ' + (v.cognome || '')).trim() || v.email || '') + (v.telefono ? ' · ' + esc(v.telefono) : '') + '</div>' +
          '<div style="font-size:14px' + (tardi ? ';color:var(--err);font-weight:700' : '') + '">' + SPED[x.stato] + (x.stato === 'da_spedire' && x.scadenza ? ' entro ' + dataBreve(x.scadenza) : '') + (tardi ? ' · IN RITARDO' : '') + (x.tracking ? ' · tracking ' + esc(x.tracking) : '') + '</div></div>' +
          (wv && x.stato !== 'spedito' ? '<a class="btn-pic" target="_blank" rel="noopener" href="https://wa.me/' + wv + '?text=' + encodeURIComponent('Ciao ' + (v.nome || '') + '! Il tuo articolo “' + x.titolo + '” è stato venduto su DEB (ordine ' + x.order_code + ').' + (x.stato === 'da_spedire' ? ' Trovi l’indirizzo nel tuo conto su ' + new URL('../account.html', location.href).href + ' : va spedito entro ' + dataBreve(x.scadenza) + '. Poi premi “Ho spedito”.' : ' Ti avvisiamo appena il cliente paga.')) + '">WhatsApp</a>' : '') +
          (x.stato !== 'attesa_pagamento' ? '<button type="button" class="btn-pic" data-etich="' + x.id + '" data-etich-v="' + (x.costo_etichetta == null ? '' : x.costo_etichetta) + '">' + (x.costo_etichetta == null ? 'Etichetta €' : 'Etichetta ' + euro(x.costo_etichetta)) + '</button>' : '') +
          (x.stato === 'da_spedire' ? '<button type="button" class="btn-pic" data-sped-ok="' + x.id + '">Segna spedito</button>' : '') + '</div>';
      }).join('') : '<p class="vuoto">Nessuna spedizione di privati in corso.</p>') +
      '<h2 style="font-size:19px;margin:26px 0 8px">Commissioni ai clienti · da pagare ' + euro(daPagare) + '</h2>' +
      (payouts.length ? payouts.map(function (p) {
        return '<div class="riga-pag"><div><b>' + esc(p.titolo) + '</b><div class="mut">' + esc(p.seller_email || '') + ' · ordine ' + esc(p.order_code) + ' · ' + p.percentuale + '% di ' + euro(p.prezzo_vendita) + '</div></div>' +
          '<div class="num">' + euro(p.importo) + '</div>' +
          (p.stato === 'pagato' ? '<span class="stato completato">Pagato</span>' : '<button type="button" class="btn-pic" data-paga="' + p.id + '">Segna pagato</button>') + '</div>';
      }).join('') : '<p class="vuoto">Nessuna commissione: appariranno quando un ordine con articoli di clienti passa a «Completato».</p>') +
      '<h2 style="font-size:19px;margin:26px 0 8px">Tutti gli articoli dei clienti</h2>' +
      (altre.length ? altre.map(function (a) {
        return '<div class="riga-pag"><div><b>' + esc(a.titolo) + '</b><div class="mut num">' + euro(a.prezzo) + ' · ' + esc(a.seller_nome || a.seller_email || '') + '</div></div>' +
          '<span class="mio-stato ' + a.stato + '">' + (VS[a.stato] || a.stato) + '</span></div>';
      }).join('') : '<p class="vuoto">Ancora nessun articolo pubblicato.</p>');

    ITEMS_V = items;
    var trova = function (id) { return items.filter(function (x) { return x.id === id; })[0] || {}; };
    $$('[data-approva]', c).forEach(function (b) {
      b.addEventListener('click', function () {
        var a = trova(Number(b.getAttribute('data-approva'))), w = waNum(a.seller_tel);
        if (w && confirm('Pubblicare l’articolo e avvisare ' + (a.seller_nome || 'il cliente') + ' su WhatsApp?')) {
          window.open('https://wa.me/' + w + '?text=' + encodeURIComponent('Ciao ' + (a.seller_nome || '').split(' ')[0] + '! Il tuo articolo “' + a.titolo + '” è stato approvato ed è online su DEB a ' + euro(a.prezzo) + '. Quando si vende ti avvisiamo: lo spedisci entro 1 giorno lavorativo e ricevi il 70% dopo la conferma del cliente.'), '_blank', 'noopener');
        }
        b.disabled = true;
        sb.rpc('deb_pubblica_articolo_cliente', {item_id: a.id}).then(ok)
          .then(function () { toast('Pubblicato nel negozio'); vendite(); })
          .catch(function (e) { toast(errore(e), true); b.disabled = false; });
      });
    });
    $$('[data-rifiuta]', c).forEach(function (b) {
      b.addEventListener('click', function () {
        var a = trova(Number(b.getAttribute('data-rifiuta'))), w = waNum(a.seller_tel);
        var motivo = prompt('Motivo del rifiuto: ' + (w ? 'si apre WhatsApp con questo messaggio per il cliente.' : 'lo vede il cliente nel suo conto.'), 'Le foto non sono nitide: rifalle con più luce e rimanda l’articolo.');
        if (motivo === null) return;
        if (w) window.open('https://wa.me/' + w + '?text=' + encodeURIComponent('Ciao ' + (a.seller_nome || '').split(' ')[0] + ', abbiamo controllato il tuo articolo “' + a.titolo + '” ma per ora non possiamo pubblicarlo. Motivo: ' + motivo), '_blank', 'noopener');
        b.disabled = true;
        sb.rpc('deb_rifiuta_articolo_cliente', {item_id: a.id, motivo: motivo}).then(ok)
          .then(function () { toast('Richiesta rifiutata' + (w ? ': mandate il messaggio su WhatsApp' : '')); vendite(); })
          .catch(function (e) { toast(errore(e), true); b.disabled = false; });
      });
    });
    $$('[data-sped-ok]', c).forEach(function (b) {
      b.addEventListener('click', function () {
        var trk = prompt('Numero di tracking (facoltativo):', '');
        if (trk === null) return;
        b.disabled = true;
        sb.rpc('deb_segna_spedito', {sid: Number(b.getAttribute('data-sped-ok')), trk: trk}).then(ok)
          .then(function () { toast('Segnato come spedito'); vendite(); })
          .catch(function (e) { toast(errore(e), true); b.disabled = false; });
      });
    });
    $$('[data-etich]', c).forEach(function (b) {
      b.addEventListener('click', function () {
        var v = prompt('Quanto avete pagato l’etichetta di spedizione? (€, viene tolto dal budget spedizioni)', b.getAttribute('data-etich-v') || '');
        if (v === null) return;
        var n = v.trim() === '' ? null : Number(v.replace(',', '.').replace(/[^\d.]/g, ''));
        if (n !== null && !(n >= 0)) { toast('Scrivete solo il numero, per esempio 6,50', true); return; }
        b.disabled = true;
        sb.from('deb_seller_shipments').update({costo_etichetta: n}).eq('id', Number(b.getAttribute('data-etich'))).then(ok)
          .then(function () { toast(n === null ? 'Costo etichetta tolto' : 'Tolti ' + euro(n) + ' dal budget spedizioni'); vendite(); })
          .catch(function (e) { toast(errore(e), true); b.disabled = false; });
      });
    });
    $$('[data-paga]', c).forEach(function (b) {
      b.addEventListener('click', function () {
        if (!confirm('Segnare questa commissione come pagata al cliente?')) return;
        b.disabled = true;
        sb.from('deb_payouts').update({stato: 'pagato', pagato_at: new Date().toISOString()}).eq('id', b.getAttribute('data-paga')).then(ok)
          .then(function () { toast('Commissione segnata come pagata'); vendite(); })
          .catch(function (e) { toast(errore(e), true); b.disabled = false; });
      });
    });
  }).catch(function (e) { $('#contenuto').innerHTML = '<p class="avviso err">' + esc(errore(e)) + '</p>'; });
};
var schedaVendita = function (a) {
  var f = (a.foto || [])[0] || '';
  var altre = (a.foto || []).slice(1);
  return '<article class="ord nuovo"><div class="top"><div><b>' + esc(a.titolo) + '</b> <span class="mio-stato in_attesa">Da verificare</span></div>' +
    '<span class="data">' + new Date(a.created_at).toLocaleDateString('it-IT', {day: 'numeric', month: 'short'}) + '</span></div>' +
    '<div style="display:flex;gap:12px;margin-top:10px;align-items:flex-start">' +
    (f ? '<img src="' + esc(urlFoto(f)) + '" alt="" style="width:88px;height:88px;border-radius:8px;object-fit:cover">' : '') +
    '<div style="font-size:15px"><b class="num">' + euro(a.prezzo) + '</b> · ' + esc(a.condizione || '') + (a.dettaglio ? ' · ' + esc(a.dettaglio) : '') +
    '<div class="mut">' + esc(a.seller_nome || '') + ' · ' + esc(a.seller_email || '') + (a.seller_tel ? ' · ' + esc(a.seller_tel) : ' · <span style="color:var(--err)">senza telefono</span>') + '</div>' +
    (a.descrizione ? '<div class="mut" style="white-space:pre-line">' + esc(a.descrizione) + '</div>' : '') +
    (altre.length ? '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">' + altre.map(function (x) { return '<a href="' + esc(urlFoto(x)) + '" target="_blank" rel="noopener"><img src="' + esc(urlFoto(x)) + '" alt="" style="width:52px;height:52px;border-radius:6px;object-fit:cover"></a>'; }).join('') + '</div>' : '') +
    '<div class="mut">Al cliente: <b>' + euro(Number(a.prezzo) * 0.70) + '</b> (70%)</div></div></div>' +
    '<div class="azioni-o" style="margin-top:10px"><button type="button" class="btn-pic" data-approva="' + a.id + '">Approva e pubblica</button>' +
    '<button type="button" class="btn-pic pericolo" data-rifiuta="' + a.id + '">Rifiuta</button></div></article>';
};

/* ---------- clienti e visite ---------- */
var clienti = function () {
  Promise.all([
    sb.from('deb_customers').select('*').order('created_at', {ascending: false}).limit(300).then(ok),
    sb.from('deb_visits').select('*').order('giorno', {ascending: false}).limit(14).then(ok)
  ]).then(function (r) {
    var cli = r[0], vis = r[1];
    var oggi = vis[0] ? vis[0].visite : 0;
    var ieri = vis[1] ? vis[1].visite : 0;
    var max = Math.max.apply(null, vis.map(function (v) { return v.visite; }).concat([1]));
    var sett = cli.filter(function (c) { return (Date.now() - new Date(c.created_at)) < 7 * 864e5; }).length;
    $('#contenuto').innerHTML = '<div class="testa-pan"><h1>Clienti</h1><span class="mut" style="font-size:14px">Solo voi vedete questi dati</span></div>' +
      '<div class="fatti" style="margin-top:6px"><div><b class="num">' + oggi + '</b><span>Visite oggi</span></div>' +
      '<div><b class="num">' + ieri + '</b><span>Ieri</span></div>' +
      '<div><b class="num">' + cli.length + '</b><span>Clienti registrati</span></div>' +
      '<div><b class="num">' + sett + '</b><span>Nuovi in 7 giorni</span></div></div>' +
      '<h2 style="font-size:19px;margin:24px 0 8px">Ultimi 14 giorni</h2>' +
      '<div class="visite">' + vis.map(function (v) {
        var d = new Date(v.giorno + 'T00:00:00');
        return '<div><span class="mut">' + d.toLocaleDateString('it-IT', {day: '2-digit', month: '2-digit'}) + '</span>' +
          '<div class="bar"><i style="width:' + Math.round(v.visite / max * 100) + '%"></i></div><b class="num">' + v.visite + '</b></div>';
      }).join('') + '</div>' +
      '<h2 style="font-size:19px;margin:24px 0 8px">Clienti registrati</h2>' +
      (cli.length ? '<div class="tab-cli"><div class="th"><span>Nome</span><span>Email</span><span>Registrato</span></div>' + cli.map(function (c) {
        return '<div class="tr"><span>' + esc((c.nome + ' ' + c.cognome).trim() || '—') + '</span><span>' + esc(c.email || '—') + '</span>' +
          '<span class="mut">' + new Date(c.created_at).toLocaleDateString('it-IT', {day: '2-digit', month: 'short', year: 'numeric'}) + '</span></div>';
      }).join('') + '</div>' : '<p class="vuoto">Ancora nessun cliente registrato.</p>') +
      '<p class="mut" style="font-size:13px;margin-top:14px">Le visite contano una volta per sessione: sono persone, non pagine viste.</p>';
  }).catch(function (e) { $('#contenuto').innerHTML = '<p class="avviso err">' + esc(errore(e)) + '</p>'; });
};

})();
