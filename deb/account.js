/* Conto cliente DEB: registrazione, accesso, vendita articoli, guadagni. */
(function () {
'use strict';
var CFG = {
  url: 'https://ntcofaxoxjvzovkqgypy.supabase.co',
  key: 'sb_publishable_tCgLTY5zUUG2M1wsUi0iSw_ErBATyaM'
};
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); };
var euro = function (v) { v = Number(v || 0); return (v % 1 ? v.toFixed(2).replace('.', ',') : String(v)) + ' €'; };
var sb = window.supabase.createClient(CFG.url, CFG.key, {auth: {persistSession: true, storageKey: 'deb-cliente-auth'}});
var UTENTE = null, PROFILO = null, CATS = [];
var STATI = {in_attesa: 'In verifica', pubblicato: 'Online', rifiutato: 'Rifiutato', venduto: 'Venduto'};
var telValido = function (t) { return String(t || '').replace(/\D/g, '').length >= 9; };
var dataIt = function (d) { if (!d) return ''; var x = new Date(d + 'T12:00:00'); return x.toLocaleDateString('it-IT', {weekday: 'long', day: 'numeric', month: 'long'}); };

var msg = function (t, err) {
  var el = $('#msg'); if (!el) return;
  el.textContent = t || ''; el.style.color = err ? 'var(--err)' : 'var(--verde2)';
};
var errore = function (e) {
  var m = (e && (e.message || e.error_description)) || String(e || '');
  if (/Invalid login/i.test(m)) return 'Email o password non corretti.';
  if (/already registered|already been registered/i.test(m)) return 'Questa email ha già un conto: prova ad accedere.';
  if (/Password should be at least/i.test(m)) return 'La password deve avere almeno 6 caratteri.';
  if (/Email not confirmed/i.test(m)) return 'Devi prima confermare la mail che ti abbiamo mandato.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Connessione assente. Riprova tra poco.';
  if (/row-level security|permission/i.test(m)) return 'Non hai i permessi per questa operazione.';
  return m || 'Qualcosa non ha funzionato.';
};

var mostraAccesso = function () { $('#v-accesso').hidden = false; $('#v-conto').hidden = true; };
var mostraConto = function () { $('#v-accesso').hidden = true; $('#v-conto').hidden = false; renderConto(); };

var caricaProfilo = function () {
  return sb.from('deb_customers').select('*').eq('id', UTENTE.id).then(function (r) {
    if (r.error) throw r.error;
    PROFILO = (r.data && r.data[0]) || null;
    if (!PROFILO) {
      var m = UTENTE.user_metadata || {};
      var riga = {id: UTENTE.id, nome: m.nome || '', cognome: m.cognome || '', email: UTENTE.email || '', telefono: m.telefono || ''};
      return sb.from('deb_customers').upsert(riga).then(function (x) { if (x.error) throw x.error; PROFILO = riga; });
    }
  }).then(function () {
    try { localStorage.setItem('deb-cliente', JSON.stringify({nome: (PROFILO.nome || '') + (PROFILO.cognome ? ' ' + PROFILO.cognome : ''), email: PROFILO.email})); } catch (e) {}
  });
};

var renderConto = function () {
  var box = $('#v-conto');
  var nome = ((PROFILO && PROFILO.nome) || '').trim();
  box.innerHTML =
    '<div class="testa-sez" style="margin-bottom:6px"><h1>Il tuo conto</h1><button type="button" class="b2" id="b-esci" style="min-height:40px;padding:0 16px;font-size:14px">Esci</button></div>' +
    '<p class="mut">Ciao ' + esc(nome || 'cliente') + ' · ' + esc((PROFILO && PROFILO.email) || UTENTE.email || '') + (PROFILO && PROFILO.telefono ? ' · ' + esc(PROFILO.telefono) : '') + '</p>' +
    (PROFILO && telValido(PROFILO.telefono) ? '' : '<form id="f-tel" class="avviso" style="margin-top:14px;display:grid;gap:8px;max-width:460px"><b>Aggiungi il tuo numero di telefono</b><span style="font-size:14px">Ci serve per scriverti su WhatsApp quando controlliamo i tuoi articoli o quando li vendi.</span><input id="p-tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="Es. 333 123 4567" style="min-height:46px;border:1.5px solid var(--line);border-radius:var(--r);padding:0 12px;font:inherit"><button class="b1" type="submit">Salva il numero</button><span class="errore-campo" id="msg-tel"></span></form>') +
    '<section class="sez" id="sez-spedire" hidden style="padding-top:18px"><h2>Da spedire</h2><p class="mut" style="margin-top:6px;max-width:60ch">Hai venduto! Spedisci entro <b>1 giorno lavorativo</b> all’indirizzo qui sotto, poi premi “Ho spedito”. Il cliente conferma quando lo riceve e solo allora ti arriva il tuo 70%.</p><div id="da-spedire"></div></section>' +
    '<section class="sez" id="vendi" style="padding-top:18px"><h2>Vendi un articolo</h2>' +
    '<p class="mut" style="margin-top:6px;max-width:60ch">Prepara tu l’annuncio completo: foto, titolo, prezzo e descrizione. Noi lo controlliamo e lo mettiamo online così com’è. Quando qualcuno lo compra lo spedisci tu entro 1 giorno lavorativo e, dopo la conferma del cliente, ricevi il <b>70% del prezzo</b>.</p>' +
    '<form id="f-vendi" style="margin-top:14px">' +
    '<div class="campo"><label for="v-titolo">Cosa vendi</label><input id="v-titolo" required maxlength="90" placeholder="Es. Giacca di pelle taglia M"></div>' +
    '<div class="campo"><label for="v-cat">Categoria</label><select id="v-cat" required></select></div>' +
    '<div class="due"><div class="campo"><label for="v-prezzo">Prezzo (€) <span class="mut" style="font-weight:400">minimo 10 €</span></label><input id="v-prezzo" type="number" min="10" step="0.01" required inputmode="decimal" placeholder="Almeno 10"></div>' +
    '<div class="campo"><label for="v-cond">Condizione</label><select id="v-cond">' +
    ['Nuovo con etichetta', 'Come nuovo', 'Ottime condizioni', 'Buone condizioni', 'Usato, con segni di usura', 'Da collezione, non testato'].map(function (c) { return '<option>' + c + '</option>'; }).join('') +
    '</select></div></div>' +
    '<div class="campo"><label for="v-det">Taglia, misure o dettaglio <span class="mut" style="font-weight:400">(facoltativo)</span></label><input id="v-det" maxlength="80" placeholder="Es. Taglia M · 30×20 cm · funzionante"></div>' +
    '<div class="campo"><label for="v-desc">Descrizione</label><textarea id="v-desc" maxlength="1500" placeholder="Marca, misure, difetti, accessori… Scrivi com’è davvero: aiuta a vendere."></textarea></div>' +
    '<div class="campo"><label for="v-foto">Foto (da 1 a 6, la prima è la copertina)</label><input id="v-foto" type="file" accept="image/*" multiple required></div>' +
    '<p class="mut" style="font-size:14px;margin-top:8px">Ricevi il 70% del prezzo di vendita. Il restante 30% resta al negozio per verifica, foto, pubblicazione e garanzia.</p>' +
    '<button class="b1" id="b-vendi" type="submit" style="margin-top:14px">Manda per la verifica</button>' +
    '<p class="errore-campo" id="msg-vendi" role="alert"></p></form></section>' +
    '<section class="sez"><div class="testa-sez"><h2>I miei articoli</h2></div><div id="miei-articoli"><p class="caricamento">Caricamento…</p></div></section>' +
    '<section class="sez"><div class="testa-sez"><h2>I miei guadagni</h2></div><div id="miei-guadagni"><p class="caricamento">Caricamento…</p></div></section>';

  $('#b-esci').addEventListener('click', function () { sb.auth.signOut().then(function () { try { localStorage.removeItem('deb-cliente'); } catch (e) {} location.href = './'; }); });
  $('#f-vendi').addEventListener('submit', invia);
  var ft = $('#f-tel');
  if (ft) ft.addEventListener('submit', function (e) {
    e.preventDefault();
    var t = $('#p-tel').value.trim();
    if (!telValido(t)) { $('#msg-tel').textContent = 'Scrivi il numero completo.'; return; }
    sb.from('deb_customers').update({telefono: t}).eq('id', UTENTE.id).then(function (r) {
      if (r.error) throw r.error; PROFILO.telefono = t; renderConto();
    }).catch(function (err) { $('#msg-tel').textContent = errore(err); });
  });
  caricaCategorie().then(riempiCategorie);
  caricaSpedizioni();
  caricaMiei();
  caricaGuadagni();
};

var caricaCategorie = function () {
  if (CATS.length) return Promise.resolve(CATS);
  return sb.from('deb_categories').select('id,nome,slug,parent_id,ordine').eq('attivo', true).order('ordine').then(function (r) { CATS = r.data || []; return CATS; });
};
var riempiCategorie = function () {
  var sel = $('#v-cat'); if (!sel) return;
  var ord = [];
  CATS.filter(function (c) { return !c.parent_id; }).forEach(function (p) {
    ord.push('<option value="' + p.id + '">' + esc(p.nome) + '</option>');
    CATS.filter(function (c) { return c.parent_id === p.id; }).forEach(function (c) {
      ord.push('<option value="' + c.id + '">— ' + esc(c.nome) + '</option>');
    });
  });
  sel.innerHTML = '<option value="">Scegli…</option>' + ord.join('');
};

var invia = function (e) {
  e.preventDefault();
  var b = $('#b-vendi'), out = $('#msg-vendi');
  var titolo = $('#v-titolo').value.trim(), prezzo = Number($('#v-prezzo').value);
  var files = Array.prototype.slice.call($('#v-foto').files || []).slice(0, 6);
  out.textContent = '';
  if (!PROFILO || !telValido(PROFILO.telefono)) { out.textContent = 'Prima aggiungi il tuo numero di telefono qui sopra.'; var pt = $('#p-tel'); if (pt) pt.focus(); return; }
  if (titolo.length < 4) { out.textContent = 'Scrivi almeno 4 caratteri nel titolo.'; return; }
  if (!prezzo || prezzo < 10) { out.textContent = 'Il prezzo minimo è 10 €: sotto questa cifra la spedizione costa più di quanto si guadagna.'; return; }
  if (!files.length) { out.textContent = 'Aggiungi almeno una foto.'; return; }
  if (!$('#v-cat').value) { out.textContent = 'Scegli la categoria.'; return; }
  b.disabled = true; b.textContent = 'Invio…';
  var urls = [];
  var catena = Promise.resolve();
  files.forEach(function (f, i) {
    catena = catena.then(function () {
      if (f.size > 6 * 1024 * 1024) throw new Error('Una foto è troppo grande (max 6 MB).');
      var est = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      var path = 'clienti/' + UTENTE.id + '/' + Date.now() + '-' + i + '.' + est;
      return sb.storage.from('site-media').upload(path, f, {contentType: f.type || 'image/jpeg', cacheControl: '31536000'}).then(function (r) {
        if (r.error) throw r.error;
        urls.push(sb.storage.from('site-media').getPublicUrl(r.data.path).data.publicUrl);
      });
    });
  });
  catena.then(function () {
    return sb.from('deb_seller_items').insert({
      seller_id: UTENTE.id,
      seller_nome: ((PROFILO.nome || '') + ' ' + (PROFILO.cognome || '')).trim(),
      seller_email: (PROFILO.email || UTENTE.email || ''),
      seller_tel: (PROFILO.telefono || ''),
      titolo: titolo,
      dettaglio: $('#v-det').value.trim(),
      descrizione: $('#v-desc').value.trim(),
      prezzo: prezzo,
      condizione: $('#v-cond').value,
      categoria_id: Number($('#v-cat').value) || null,
      foto: urls
    });
  }).then(function (r) {
    if (r.error) throw r.error;
    $('#f-vendi').reset();
    out.style.color = 'var(--verde2)';
    out.textContent = 'Ricevuto! Lo controlliamo e ti scriviamo su WhatsApp appena è online.';
    caricaMiei();
  }).catch(function (err) {
    out.style.color = 'var(--err)';
    out.textContent = errore(err);
  }).then(function () { b.disabled = false; b.textContent = 'Manda per la verifica'; });
};

var caricaMiei = function () {
  var box = $('#miei-articoli'); if (!box) return;
  sb.from('deb_seller_items').select('*').eq('seller_id', UTENTE.id).order('created_at', {ascending: false}).then(function (r) {
    if (r.error) throw r.error;
    var l = r.data || [];
    if (!l.length) { box.innerHTML = '<p class="vuoto">Non hai ancora mandato articoli.</p>'; return; }
    box.innerHTML = l.map(function (a) {
      var f = (a.foto && a.foto[0]) || '';
      return '<div class="mio-art">' + (f ? '<img src="' + esc(String(f).replace(/^\/deb\//, '/')) + '" alt="">' : '<div class="ph" style="width:64px;height:64px;border-radius:8px;background:var(--soft)"></div>') +
        '<div><b>' + esc(a.titolo) + '</b><div class="mut num">' + euro(a.prezzo) + '</div>' +
        (a.stato === 'rifiutato' && a.motivo ? '<div class="mut">Motivo: ' + esc(a.motivo) + '</div>' : '') + '</div>' +
        '<span class="mio-stato ' + a.stato + '">' + (STATI[a.stato] || a.stato) + '</span></div>';
    }).join('');
  }).catch(function (e) { box.innerHTML = '<p class="avviso err">' + esc(errore(e)) + '</p>'; });
};

var caricaSpedizioni = function () {
  var sez = $('#sez-spedire'), box = $('#da-spedire'); if (!box) return;
  sb.rpc('deb_mie_spedizioni').then(function (r) {
    if (r.error) throw r.error;
    var l = r.data || [];
    if (!l.length) { sez.hidden = true; return; }
    sez.hidden = false;
    var oggi = new Date().toISOString().slice(0, 10);
    box.innerHTML = l.map(function (s) {
      var ritiro = s.consegna === 'ritiro';
      var dove = ritiro ? '<b>Il cliente lo ritira in negozio:</b> porta l’articolo da DEB, Via Roma 12, Anela.' :
        '<b>Spedisci a:</b> ' + esc(s.nome) + ', ' + esc(s.indirizzo) + ', ' + esc(s.cap) + ' ' + esc(s.citta) + (s.provincia ? ' (' + esc(s.provincia) + ')' : '') + ' · tel. ' + esc(s.telefono);
      var ritardo = s.stato === 'da_spedire' && s.scadenza && s.scadenza < oggi;
      return '<div class="mio-art" style="grid-template-columns:1fr auto;align-items:start"><div><b>' + esc(s.titolo) + (s.qty > 1 ? ' ×' + s.qty : '') + '</b>' +
        '<div class="mut">Ordine ' + esc(s.order_code) + '</div><div style="margin-top:6px;font-size:15px">' + dove + '</div>' +
        (s.stato === 'da_spedire' ? '<div style="margin-top:6px;font-size:14px;' + (ritardo ? 'color:var(--err);font-weight:700' : '') + '">' + (ritardo ? 'In ritardo: andava spedito entro ' : (ritiro ? 'Da portare in negozio entro ' : 'Da spedire entro ')) + esc(dataIt(s.scadenza)) + '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><input data-trk="' + s.id + '" placeholder="Numero di tracking (facoltativo)" maxlength="120" style="min-height:42px;border:1.5px solid var(--line);border-radius:var(--r);padding:0 10px;font:inherit;flex:1;min-width:180px"><button type="button" class="b1" data-sped="' + s.id + '" style="min-height:42px">' + (ritiro ? 'L’ho portato in negozio' : 'Ho spedito') + '</button></div>' :
          '<div class="mut" style="margin-top:6px;font-size:14px">' + (ritiro ? 'Consegnato in negozio' : 'Spedito') + (s.tracking ? ' · tracking ' + esc(s.tracking) : '') + (s.ordine_stato === 'completato' ? ' · <b style="color:var(--ok)">il cliente ha confermato: il tuo 70% è qui sotto</b>' : ' · aspettiamo la conferma del cliente') + '</div>') +
        '</div><span class="mio-stato ' + (s.stato === 'spedito' ? 'pubblicato' : 'in_attesa') + '">' + (s.ordine_stato === 'completato' ? 'Confermato' : s.stato === 'spedito' ? 'Spedito' : 'Da spedire') + '</span></div>';
    }).join('');
    $$('[data-sped]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var id = Number(b.getAttribute('data-sped'));
        var trk = (box.querySelector('[data-trk="' + id + '"]') || {}).value || '';
        b.disabled = true;
        sb.rpc('deb_segna_spedito', {sid: id, trk: trk}).then(function (r) { if (r.error) throw r.error; caricaSpedizioni(); })
          .catch(function (err) { b.disabled = false; alert(errore(err)); });
      });
    });
  }).catch(function () { sez.hidden = true; });
};

var caricaGuadagni = function () {
  var box = $('#miei-guadagni'); if (!box) return;
  sb.from('deb_payouts').select('*').eq('seller_id', UTENTE.id).order('created_at', {ascending: false}).then(function (r) {
    if (r.error) throw r.error;
    var l = r.data || [];
    var tot = l.filter(function (x) { return x.stato === 'da_pagare'; }).reduce(function (s, x) { return s + Number(x.importo); }, 0);
    var pagati = l.filter(function (x) { return x.stato === 'pagato'; }).reduce(function (s, x) { return s + Number(x.importo); }, 0);
    if (!l.length) { box.innerHTML = '<p class="vuoto">Quando un cliente conferma di aver ricevuto un tuo articolo, qui vedi il tuo 70%.</p>'; return; }
    box.innerHTML = '<div class="fatti"><div><b class="num">' + euro(tot) + '</b><span>Da ricevere</span></div><div><b class="num">' + euro(pagati) + '</b><span>Già pagati</span></div></div>' +
      l.map(function (x) {
        return '<div class="mio-art" style="grid-template-columns:1fr auto"><div><b>' + esc(x.titolo) + '</b><div class="mut">Ordine ' + esc(x.order_code) + ' · ' + x.percentuale + '% di ' + euro(x.prezzo_vendita) + '</div></div>' +
          '<span class="mio-stato ' + (x.stato === 'pagato' ? 'pubblicato' : 'in_attesa') + '">' + (x.stato === 'pagato' ? 'Pagato' : 'Da pagare') + ' · ' + euro(x.importo) + '</span></div>';
      }).join('');
  }).catch(function (e) { box.innerHTML = '<p class="avviso err">' + esc(errore(e)) + '</p>'; });
};

/* ---------- accesso ---------- */
var modalita = 'accedi';
var setModo = function (m) {
  modalita = m;
  $('#t-accedi').setAttribute('aria-pressed', String(m === 'accedi'));
  $('#t-registra').setAttribute('aria-pressed', String(m === 'registra'));
  $('#f-accedi').hidden = m !== 'accedi';
  $('#f-registra').hidden = m !== 'registra';
  msg('');
};

$('#t-accedi').addEventListener('click', function () { setModo('accedi'); });
$('#t-registra').addEventListener('click', function () { setModo('registra'); });

$('#f-accedi').addEventListener('submit', function (e) {
  e.preventDefault();
  var b = this.querySelector('button');
  b.disabled = true; msg('');
  sb.auth.signInWithPassword({email: $('#a-email').value.trim(), password: $('#a-pass').value})
    .then(function (r) { if (r.error) throw r.error; UTENTE = r.data.user; return caricaProfilo(); })
    .then(mostraConto)
    .catch(function (err) { msg(errore(err), true); })
    .then(function () { b.disabled = false; });
});

$('#f-registra').addEventListener('submit', function (e) {
  e.preventDefault();
  var b = this.querySelector('button');
  var nome = $('#r-nome').value.trim(), cognome = $('#r-cognome').value.trim();
  var email = $('#r-email').value.trim(), pass = $('#r-pass').value, tel = $('#r-tel').value.trim();
  if (!telValido(tel)) { msg('Scrivi il numero di telefono completo.', true); $('#r-tel').focus(); return; }
  b.disabled = true; msg('');
  sb.auth.signUp({email: email, password: pass, options: {data: {nome: nome, cognome: cognome, telefono: tel}}})
    .then(function (r) {
      if (r.error) throw r.error;
      if (!r.data.session) {
        msg('Ti abbiamo mandato una mail: aprila per attivare il conto, poi accedi qui.');
        return null;
      }
      UTENTE = r.data.user;
      var riga = {id: UTENTE.id, nome: nome, cognome: cognome, email: email, telefono: tel};
      return sb.from('deb_customers').upsert(riga).then(function (x) {
        if (x.error) throw x.error;
        PROFILO = riga;
        try { localStorage.setItem('deb-cliente', JSON.stringify({nome: (nome + ' ' + cognome).trim(), email: email})); } catch (err) {}
      }).then(mostraConto);
    })
    .catch(function (err) { msg(errore(err), true); })
    .then(function () { b.disabled = false; });
});

sb.auth.getSession().then(function (r) {
  var s = r.data && r.data.session;
  if (!s) { mostraAccesso(); if (location.hash === '#vendi') { setModo('registra'); msg('Registrati qui sotto: dopo l’accesso puoi mandare subito il tuo articolo.'); } return; }
  UTENTE = s.user;
  caricaProfilo().then(mostraConto).then(function () { if (location.hash === '#vendi') { var el = document.getElementById('vendi'); if (el) el.scrollIntoView({block: 'start'}); } }).catch(function () { mostraAccesso(); });
});
})();
