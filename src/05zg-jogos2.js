/* =====================================================================
   v6.21: MAIS JOGOS NA CHAMADA — Stop (adedonha), Quem sou eu? e Truco paulista
   Usam o mesmo esquema dos outros jogos: quem abre é o anfitrião e manda o estado para todos.
   No Truco, cada um recebe as próprias cartas em particular (ninguém vê a mão dos outros na tela).
   ===================================================================== */
const J = App.G;
const J2 = { drafts: {}, sent: {}, hands: null, handsGid: null, myHand: [], myHandGid: null, shownShout: 0 };
const pres = () => J.presentIds();
const inG = st => st.players.includes(S.me.id);

/* ============================ STOP ============================ */
const STOP_CATS = ['Nome', 'Animal', 'Cor', 'Fruta', 'Comida', 'Cidade, estado ou país', 'Objeto', 'Marca', 'Profissão', 'Filme ou série', 'Parte do corpo', 'Time de futebol', 'Famoso', 'Minha sogra é…', 'Algo que tem na cozinha', 'Verbo', 'Carro', 'Personagem', 'Música ou banda', 'Coisa que se leva na praia', 'Jogo', 'Desculpa para faltar'];
const STOP_LETTERS = 'ABCDEFGILMNOPRSTV'.split('');
const T_STOP_TYPE = 120000, T_STOP_GRACE = 3500, T_STOP_COLLECT = 4500, T_STOP_REVIEW = 45000, T_STOP_SCORE = 8000;
function stopRound(st){
  st.round = (st.round || 0) + 1;
  if(st.round > st.rounds){ J.endGame(); return; }
  const left = STOP_LETTERS.filter(l => !(st.used || []).includes(l));
  st.letter = J.shuffle(left.length ? left : STOP_LETTERS)[0]; st.used = (st.used || []).concat(st.letter);
  st.ans = {}; st.vetos = {}; st.stopper = null; st.roundPts = null; st.phase = 'type'; J.setDeadline(T_STOP_TYPE); J.push();
}
function stopValid(st, uid, ci){
  const a = J.norm(((st.ans[uid] || {})[ci]) || '');
  if(a.length < 2 || a[0] !== J.norm(st.letter)) return false;
  const others = st.players.length - 1, need = Math.max(1, Math.ceil(others / 2));
  return ((st.vetos[uid + '|' + ci] || []).length) < need;
}
function stopScore(st){
  st.roundPts = {};
  st.players.forEach(u => st.roundPts[u] = {});
  st.cats.forEach((c, ci) => {
    const valid = st.players.filter(u => stopValid(st, u, ci));
    const count = {}; valid.forEach(u => { const k = J.norm(st.ans[u][ci]); count[k] = (count[k] || 0) + 1; });
    st.players.forEach(u => { const ok = valid.includes(u); const pts = ok ? (count[J.norm(st.ans[u][ci])] > 1 ? 5 : 10) : 0; st.roundPts[u][ci] = pts; st.scores[u] = (st.scores[u] || 0) + pts; });
  });
  st.phase = 'score'; J.setDeadline(T_STOP_SCORE); J.push();
}
function stopReview(st){ st.phase = 'review'; J.setDeadline(T_STOP_REVIEW); J.push(); }
/* v6.41: temas do Stop à vontade — qualquer um na sala de espera sugere, quem abriu tira/sorteia e escolhe as rodadas */
const stopNormT = t => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 30);
function stopCfg(st){ if(!st.cfgCats) st.cfgCats = (ls.get('telao-stopcats', null) || J.shuffle(STOP_CATS).slice(0, 6)).slice(0, 12); return st.cfgCats; }
App.registerGame('stop', { name: 'Stop', icon: '✋', desc: 'Sai uma letra e todo mundo preenche os temas. Resposta única vale 10, repetida vale 5. A galera vota nas respostas duvidosas. Na sala de espera, coloquem os temas que quiserem.', min: 2 }, {
  lobby(st){
    const host = J.amHost(), rounds = st.cfgRounds || 5;
    if(host && !st.cfgCats){ stopCfg(st); setTimeout(() => J.st === st && J.push(), 0); }
    const cats = st.cfgCats || [];
    const sug = STOP_CATS.filter(c => !cats.some(x => J.norm(x) === J.norm(c)));
    return `<div class="stcfg"><div class="gsec">Temas (${cats.length}/12)</div>
      <div class="stcats">${cats.map((c, i) => `<span class="stcat">${esc(c)}${host ? `<button data-g="strem" data-i="${i}" title="Tirar">✕</button>` : ''}</span>`).join('') || '<span class="mut small">Nenhum tema ainda.</span>'}</div>
      ${st.players.includes(S.me.id) ? `<form class="staddf" id="stAddF"><input class="inp" id="stAdd" maxlength="30" placeholder="Escreva um tema (ex.: Personagem de anime)" autocomplete="off" value="${esc(J2.stAdd || '')}"><button class="btn sec">Adicionar</button></form>` : ''}
      ${host ? `<div class="stsug"><span class="mut small">Sugestões:</span>${sug.slice(0, 14).map(c => `<button class="chip" data-g="stsug" data-t="${esc(c)}">+ ${esc(c)}</button>`).join('')}</div>
        <div class="stsug"><button class="btn sec sm" data-g="stshuf">🎲 Sortear 6</button><button class="btn sec sm" data-g="stclr">Limpar</button>
        <span class="mut small" style="margin-left:8px">Rodadas:</span>${[3, 5, 8, 10].map(n => `<button class="chip ${rounds === n ? 'on' : ''}" data-g="strnd" data-n="${n}">${n}</button>`).join('')}</div>`
        : `<p class="mut small">${rounds} rodadas · quem abriu pode tirar temas.</p>`}</div>`;
  },
  start(st){
    const cats = (st.cfgCats || []).map(stopNormT).filter(Boolean);
    if(cats.length < 2){ App.toast('Coloque pelo menos 2 temas.', true); st.phase = 'lobby'; J.push(); return; }
    ls.set('telao-stopcats', cats);
    st.cats = cats.slice(0, 12); st.rounds = st.cfgRounds || 5; st.round = 0; st.used = []; stopRound(st);
  },
  act(st, uid, a){
    if(st.phase === 'lobby'){
      const cats = stopCfg(st);
      if(a.a === 'stadd' && st.players.includes(uid)){ const t = stopNormT(a.txt); if(t && cats.length < 12 && !cats.some(x => J.norm(x) === J.norm(t))){ cats.push(t); J.push(); } }
      else if(uid === st.host && a.a === 'strem'){ cats.splice(a.i | 0, 1); J.push(); }
      else if(uid === st.host && a.a === 'stshuf'){ st.cfgCats = J.shuffle(STOP_CATS).slice(0, 6); J.push(); }
      else if(uid === st.host && a.a === 'stclr'){ st.cfgCats = []; J.push(); }
      else if(uid === st.host && a.a === 'strnd' && [3, 5, 8, 10].includes(a.n)){ st.cfgRounds = a.n; J.push(); }
      return;
    }
    if(a.a === 'stop' && st.phase === 'type' && st.players.includes(uid)){ st.stopper = uid; st.phase = 'stopping'; J.setDeadline(T_STOP_GRACE); J.push(); }
    else if(a.a === 'answers' && (st.phase === 'collect' || st.phase === 'stopping' || st.phase === 'type') && st.players.includes(uid) && a.round === st.round){
      const clean = {}; st.cats.forEach((c, ci) => { const v = String((a.ans || {})[ci] || '').trim().slice(0, 40); if(v) clean[ci] = v; });
      st.ans[uid] = clean;
      if(st.phase === 'collect' && st.players.filter(u => pres().includes(u)).every(u => st.ans[u])) stopReview(st); else J.push();
    }
    else if(a.a === 'veto' && st.phase === 'review' && st.players.includes(uid) && a.u !== uid && st.players.includes(a.u)){
      const k = a.u + '|' + (a.ci | 0), l = st.vetos[k] || [];
      st.vetos[k] = l.includes(uid) ? l.filter(x => x !== uid) : l.concat(uid); J.push();
    }
    else if(a.a === 'next' && uid === st.host && st.phase === 'review') stopScore(st);
  },
  tick(st){
    if(st.phase === 'type' || st.phase === 'stopping'){ st.phase = 'collect'; J.setDeadline(T_STOP_COLLECT); J.push(); }
    else if(st.phase === 'collect') stopReview(st);
    else if(st.phase === 'review') stopScore(st);
    else if(st.phase === 'score') stopRound(st);
  },
  render(st, inGame){
    const d = J2.drafts[st.id + ':' + st.round] || {};
    const head = `<div class="stophead"><div class="stopletter">${esc(st.letter)}</div><div><b>Rodada ${st.round} de ${st.rounds}</b><small>Tudo começando com <b>${esc(st.letter)}</b></small></div></div>`;
    if(st.phase === 'type' || st.phase === 'stopping'){
      const can = inGame;
      return `<div class="gstop">${head}
        ${st.phase === 'stopping' ? `<div class="stopbang">✋ STOP! <small>${J.nm(st.stopper)} parou. Termine em ${Math.max(0, Math.ceil((st.dl - J.now()) / 1000))} s…</small></div>` : ''}
        <div class="stopform">${st.cats.map((c, ci) => `<label class="stopf"><span>${esc(c)}</span><input class="inp" id="stIn${ci}" data-stin="${ci}" maxlength="40" autocomplete="off" value="${esc(d[ci] || '')}" ${can ? '' : 'disabled'} placeholder="${esc(st.letter)}…"></label>`).join('')}</div>
        ${can ? `<div class="gacts"><button class="btn ok big" data-g="ststop" id="stStop" ${st.phase === 'stopping' ? 'disabled' : ''}>✋ STOP!</button><span class="mut small" id="stHint"></span></div>` : '<p class="mut">Você está só olhando esta rodada.</p>'}</div>`;
    }
    if(st.phase === 'collect') return `<div class="gstop">${head}<div class="stopbang">✋ STOP! <small>Recolhendo as respostas da galera…</small></div></div>`;
    const showPts = st.phase === 'score';
    return `<div class="gstop">${head}
      <p class="mut small">${showPts ? 'Pontos da rodada: única = 10, repetida = 5.' : 'Clique numa resposta dos outros para votar que ela <b>não vale</b>. Com metade dos votos ela cai.'}</p>
      <div class="stoptbl"><table><thead><tr><th></th>${st.players.map(u => `<th>${avatar(prof(u), 'xs')}<span>${J.nm(u)}</span></th>`).join('')}</tr></thead><tbody>
      ${st.cats.map((c, ci) => `<tr><th>${esc(c)}</th>${st.players.map(u => {
        const v = (st.ans[u] || {})[ci] || '', ok = stopValid(st, u, ci), vt = (st.vetos[u + '|' + ci] || []), mine = vt.includes(S.me.id);
        const pts = showPts ? `<em>${st.roundPts[u][ci]}</em>` : '';
        return `<td><button class="stcell ${v ? (ok ? 'ok' : 'bad') : 'empty'} ${mine ? 'voted' : ''}" ${!showPts && u !== S.me.id && v && inGame ? `data-g="stveto" data-u="${u}" data-ci="${ci}"` : 'disabled'}>${v ? esc(v) : '—'}${vt.length ? `<small>👎 ${vt.length}</small>` : ''}${pts}</button></td>`;
      }).join('')}</tr>`).join('')}
      ${showPts ? `<tr class="sttot"><th>Rodada</th>${st.players.map(u => `<td><b>+${Object.values(st.roundPts[u]).reduce((a, b) => a + b, 0)}</b></td>`).join('')}</tr>` : ''}
      </tbody></table></div>
      ${!showPts && J.amHost() ? `<div class="gacts"><button class="btn ok" data-g="stnext">Contar os pontos</button></div>` : ''}
      ${showPts ? J.scoreList(st) : ''}</div>`;
  },
  after(st, el){
    const af = el.querySelector('#stAddF');
    if(af){ const i = af.querySelector('#stAdd'); i.oninput = () => { J2.stAdd = i.value; }; i.onkeydown = e => e.stopPropagation(); af.onsubmit = e => { e.preventDefault(); const v = stopNormT(i.value); if(v){ J2.stAdd = ''; i.value = ''; J.act({ a: 'stadd', txt: v }); const ni = J.el && J.el.querySelector('#stAdd'); if(ni){ ni.value = ''; ni.focus(); } } }; }
    const key = st.id + ':' + st.round;
    J2.drafts[key] = J2.drafts[key] || {};
    el.querySelectorAll('[data-stin]').forEach(inp => {
      inp.oninput = () => { J2.drafts[key][inp.dataset.stin] = inp.value; stopHint(st, el); };
      inp.onkeydown = e => { e.stopPropagation(); if(e.key === 'Enter'){ const n = el.querySelector(`#stIn${+inp.dataset.stin + 1}`); if(n) n.focus(); } };
    });
    stopHint(st, el);
    // na hora do STOP, cada um manda as próprias respostas uma vez
    if(st.phase === 'collect' && inG(st) && !J2.sent[key]){ J2.sent[key] = 1; J.act({ a: 'answers', round: st.round, ans: J2.drafts[key] }); }
  },
  click(k, b, st){
    if(k === 'ststop'){ const key = st.id + ':' + st.round; J.act({ a: 'answers', round: st.round, ans: J2.drafts[key] || {} }); J.act({ a: 'stop' }); return true; }
    if(k === 'stveto'){ J.act({ a: 'veto', u: b.dataset.u, ci: +b.dataset.ci }); return true; }
    if(k === 'stnext'){ J.act({ a: 'next' }); return true; }
    if(k === 'stsug'){ J.act({ a: 'stadd', txt: b.dataset.t }); return true; }
    if(k === 'strem'){ J.act({ a: 'strem', i: +b.dataset.i }); return true; }
    if(k === 'stshuf' || k === 'stclr'){ J.act({ a: k }); return true; }
    if(k === 'strnd'){ J.act({ a: 'strnd', n: +b.dataset.n }); return true; }
  },
});
function stopHint(st, el){
  const btn = el.querySelector('#stStop'), hint = el.querySelector('#stHint'); if(!btn) return;
  const d = J2.drafts[st.id + ':' + st.round] || {};
  const filled = st.cats.filter((c, ci) => J.norm(d[ci] || '')[0] === J.norm(st.letter)).length;
  if(st.phase === 'type') btn.disabled = filled < st.cats.length;
  if(hint) hint.textContent = filled < st.cats.length ? `${filled} de ${st.cats.length} preenchidas com ${st.letter}` : 'Tudo pronto! Aperte STOP';
}

/* ============================ QUEM SOU EU ============================ */
const QSE = ('Neymar,Pelé,Anitta,Xuxa,Silvio Santos,Faustão,Ronaldinho Gaúcho,Ayrton Senna,Ivete Sangalo,Gusttavo Lima,Luan Santana,Casimiro,Gaules,Felipe Neto,Whindersson Nunes,Galvão Bueno,Marta,Rebeca Andrade,Vini Jr.,Gisele Bündchen,Messi,Cristiano Ronaldo,Taylor Swift,Beyoncé,Michael Jackson,Albert Einstein,Leonardo da Vinci,Napoleão,Cleópatra,Papai Noel,Coelhinho da Páscoa,Fada do Dente,Saci,Curupira,Mula sem cabeça,Iara,Chaves,Seu Madruga,Chapolin,Mônica,Cebolinha,Cascão,Magali,Bob Esponja,Patrick Estrela,Mickey,Pato Donald,Shrek,Homem-Aranha,Batman,Superman,Mulher-Maravilha,Hulk,Thor,Homer Simpson,Pikachu,Mario,Sonic,Kratos,Lara Croft,Harry Potter,Darth Vader,Yoda,Frodo,Gandalf,Elsa,Simba,Buzz Lightyear,Woody,Pinóquio,Cinderela,Branca de Neve,Peter Pan,Capitão Gancho,Drácula,Frankenstein,Múmia,Lobisomem,Zumbi,Alienígena,Astronauta,Bombeiro,Policial,Médico,Professor,Palhaço,Pirata,Ninja,Samurai,Cowboy,Mágico,Cozinheiro,Jogador de futebol,Youtuber,Streamer,Pinguim,Girafa,Elefante,Tubarão,Polvo,Capivara,Bicho-preguiça,Tucano,Arara,Jacaré,Gato,Cachorro,Galinha,Vaca,Abelha,Formiga,Dinossauro,Dragão,Unicórnio,Sereia,Robô,Fantasma,Vampiro,Bruxa').split(',');
const T_QS_TURN = 75000, T_QS_RIGHT = 4500, QS_MAX_TURNS = 12;
function qsNext(st){
  const order = st.order, n = order.length;
  for(let k = 1; k <= n; k++){
    const i = ((st.turn < 0 ? -1 : st.turn) + k) % n, u = order[i];
    if(!st.guessed[u] && pres().includes(u) && (st.turns[u] || 0) < QS_MAX_TURNS){
      st.turn = i; st.asker = u; st.turns[u] = (st.turns[u] || 0) + 1; st.answers = {}; st.phase = 'ask'; J.setDeadline(T_QS_TURN); J.push(); return;
    }
  }
  J.endGame();
}
function qsMatch(guess, target){
  const g = J.norm(guess), t = J.norm(target); if(!g) return false;
  if(g === t) return true;
  if(t.length > 5 && J.lev(g, t) <= 2) return true;
  if(t.length <= 5 && J.lev(g, t) <= 1 && g.length === t.length) return true;
  return g.length >= 4 && t.split(' ').some(w => w.length >= 4 && (w === g || J.lev(w, g) <= 1));
}
App.registerGame('quemsou', { name: 'Quem sou eu?', icon: '🤔', desc: 'Cada um recebe um personagem que todo mundo vê, menos você. Na sua vez, pergunte em voz alta (só sim ou não) e tente adivinhar quem você é.', min: 2 }, {
  start(st){
    const names = J.shuffle(QSE); st.who = {}; st.players.forEach((u, i) => st.who[u] = names[i]);
    st.order = J.shuffle(st.players); st.turn = -1; st.turns = {}; st.guessed = {}; st.answers = {};
    qsNext(st);
  },
  act(st, uid, a){
    if(a.a === 'qsans' && st.phase === 'ask' && uid !== st.asker && st.players.includes(uid) && ['sim', 'nao', 'talvez'].includes(a.v)){ st.answers[uid] = a.v; J.push(); }
    else if(a.a === 'qsguess' && st.phase === 'ask' && uid === st.asker){
      const text = String(a.text || '').slice(0, 60);
      if(qsMatch(text, st.who[uid])){
        const pts = Math.max(200, 1100 - 100 * (st.turns[uid] || 1));
        st.guessed[uid] = st.turns[uid]; st.scores[uid] = (st.scores[uid] || 0) + pts;
        J.feed({ uid, ok: true, pts, text: st.who[uid] }); st.phase = 'right'; J.setDeadline(T_QS_RIGHT); J.push();
      }else{ J.feed({ uid, text }); qsNext(st); }
    }
    else if(a.a === 'qspass' && st.phase === 'ask' && uid === st.asker) qsNext(st);
  },
  tick(st){ if(st.phase === 'ask' || st.phase === 'right') qsNext(st); },
  render(st, inGame){
    const me = S.me.id, asking = st.asker === me, my = (st.answers || {})[me];
    const cnt = { sim: 0, nao: 0, talvez: 0 }; Object.values(st.answers || {}).forEach(v => cnt[v]++);
    const cards = st.order.map(u => {
      const hidden = u === me && !st.guessed[me];
      return `<div class="qscard ${u === st.asker ? 'turn' : ''} ${st.guessed[u] ? 'done' : ''}">${avatar(prof(u), 'lg')}<b>${J.nm(u)}</b>
        <div class="qsname ${hidden ? 'hid' : ''}">${hidden ? '???' : esc(st.who[u])}</div>${st.guessed[u] ? `<small>✓ em ${st.guessed[u]} vez${st.guessed[u] > 1 ? 'es' : ''}</small>` : u === st.asker ? '<small>🎤 perguntando</small>' : ''}</div>`;
    }).join('');
    let panel = '';
    if(st.phase === 'right'){ const f = (st.feed || []).slice(-1)[0]; panel = `<div class="qsright">🎉 <b>${J.nm(st.asker)}</b> descobriu: era <b>${esc(st.who[st.asker])}</b>! ${f && f.pts ? `+${f.pts}` : ''}</div>`; }
    else if(asking) panel = `<div class="qsask"><b>Sua vez!</b> Pergunte em voz alta algo que dê para responder com sim ou não (ex.: “Eu sou uma pessoa de verdade?”). A galera responde aqui embaixo.
        <div class="qsres"><span class="y">Sim ${cnt.sim}</span><span class="n">Não ${cnt.nao}</span><span class="t">Talvez ${cnt.talvez}</span></div>
        <div class="qsgform"><input class="inp" id="qsG" maxlength="60" placeholder="Já sabe? Chute quem você é" autocomplete="off"><button class="btn ok" data-g="qsguess">Chutar</button><button class="btn sec" data-g="qspass">Passar a vez</button></div></div>`;
    else if(inGame) panel = `<div class="qsvote"><span>${J.nm(st.asker)} perguntou… a resposta é:</span><div class="qsbtns">${[['sim', 'Sim'], ['nao', 'Não'], ['talvez', 'Talvez / não sei']].map(([v, l]) => `<button class="btn ${my === v ? 'on' : 'sec'} qb-${v}" data-g="qsans" data-v="${v}">${l}</button>`).join('')}</div><small class="mut">${J.nm(st.asker)} é <b>${esc(st.who[st.asker])}</b> 🤫</small></div>`;
    return `<div class="gqs"><div class="qsgrid">${cards}</div>${panel}
      <div class="gfeed qsfeed">${(st.feed || []).slice(-6).map(f => f.ok ? `<div class="gf ok"><b>${J.nm(f.uid)}</b> acertou: ${esc(f.text)} (+${f.pts})</div>` : `<div class="gf"><b>${J.nm(f.uid)}</b> chutou “${esc(f.text)}” ❌</div>`).join('')}</div></div>`;
  },
  endExtra(st){ return `<div class="gtitles">${st.players.map(u => `<div class="gtt"><span>${J.nm(u)} era</span><b>${esc(st.who[u])}</b></div>`).join('')}</div>`; },
  after(st, el){ const i = el.querySelector('#qsG'); if(i) i.onkeydown = e => { e.stopPropagation(); if(e.key === 'Enter' && i.value.trim()){ J.act({ a: 'qsguess', text: i.value.trim() }); i.value = ''; } }; },
  click(k, b, st){
    if(k === 'qsans'){ J.act({ a: 'qsans', v: b.dataset.v }); return true; }
    if(k === 'qsguess'){ const i = J.el && J.el.querySelector('#qsG'); if(i && i.value.trim()){ J.act({ a: 'qsguess', text: i.value.trim() }); i.value = ''; } return true; }
    if(k === 'qspass'){ J.act({ a: 'qspass' }); return true; }
  },
});

/* ============================ TRUCO PAULISTA ============================ */
const T_RANKS = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'];
const T_SUITS = ['♦', '♠', '♥', '♣'];   // força da manilha: ouros < espadas < copas < paus (zap)
const T_PLAY = 40000, T_RAISE = 30000, T_HANDEND = 3800;
const RAISE_NAME = { 3: 'TRUCO!', 6: 'SEIS!', 9: 'NOVE!', 12: 'DOZE!' };
const cardStr = c => T_RANKS[c.r] + T_SUITS[c.s];
const manilhaOf = vira => (vira.r + 1) % 10;
const power = (c, man) => c.r === man ? 100 + c.s : c.r;
const teamOf = (st, seat) => seat % 2;
const seatOf = (st, uid) => st.seats.indexOf(uid);
// v6.41: sinais para o parceiro (só ele vê), como na mesa de verdade
const T_SIGNS = [['zap', '😉', 'Tenho o Zap'], ['copas', '🤨', 'Tenho Copas'], ['espadilha', '😏', 'Tenho Espadilha'], ['ouros', '😛', 'Tenho Pica-fumo'],
  ['tres', '😬', 'Tenho Três'], ['dois', '😗', 'Tenho Dois'], ['as', '😮', 'Tenho Ás'], ['nada', '😒', 'Não tenho nada'], ['truca', '👊', 'Pode trucar!'], ['corre', '🏃', 'Corre!']];
const partnerSeat = (st, seat) => st.seats.length === 4 && seat >= 0 ? (seat + 2) % 4 : -1;
function tSend(uid, hand, st, partner){
  if(uid === S.me.id){ J2.myHand = hand.slice(); J2.myHandGid = st.id + ':' + st.handNo; J2.partner = partner ? { hand: partner.slice(), gid: st.id + ':' + st.handNo } : J2.partner; return; }
  sendToUser(uid, 'game-priv', partner ? { gid: st.id, handNo: st.handNo, hand, partner } : { gid: st.id, handNo: st.handNo, hand });
}
// mostra a mão do parceiro para a dupla que foi trucada (ou que está na mão de onze)
function tReveal(st, team){
  if(st.seats.length !== 4 || !J2.hands) return;
  st.seats.forEach((u, i) => { if(teamOf(st, i) === team) tSend(u, J2.hands[i] || [], st, J2.hands[partnerSeat(st, i)] || []); });
  J.render();
}
App.onGamePriv = pl => {
  const st = J.st; if(!st || !pl || pl.gid !== st.id) return;
  if(pl.tsig){
    const me = seatOf(st, S.me.id), ps = partnerSeat(st, me);
    if(ps < 0 || st.seats[ps] !== pl.from || !T_SIGNS.some(x => x[0] === pl.tsig)) return;
    J2.sig = { k: pl.tsig, from: pl.from, at: Date.now() }; J.render(); setTimeout(() => J.render(), 6200);
    if(navigator.vibrate) try{ navigator.vibrate(40); }catch(e){}
    return;
  }
  J2.myHand = pl.hand || []; J2.myHandGid = st.id + ':' + pl.handNo;
  if(pl.partner) J2.partner = { hand: pl.partner, gid: st.id + ':' + pl.handNo };
  J.render();
};
function tNewHand(st){
  if(st.pts[0] >= 12 || st.pts[1] >= 12){ tFinish(st); return; }
  const n = st.seats.length;
  st.handNo = (st.handNo || 0) + 1;
  st.dealer = ((st.dealer ?? -1) + 1) % n;
  const deck = J.shuffle(T_RANKS.flatMap((r, ri) => T_SUITS.map((s, si) => ({ r: ri, s: si }))));
  st.vira = deck.pop(); st.man = manilhaOf(st.vira);
  J2.hands = {}; J2.handsGid = st.id;
  st.seats.forEach((u, i) => { J2.hands[i] = [deck.pop(), deck.pop(), deck.pop()]; });
  st.counts = st.seats.map(() => 3);
  st.vazas = []; st.table = []; st.lastTable = null; st.lead = (st.dealer + 1) % n; st.turnSeat = st.lead;
  // mão de onze: a dupla com 11 vê as cartas do parceiro e decide se joga (vale 3) ou corre (o outro time leva 1).
  // Mão de ferro (os dois com 11): joga valendo 1, sem truco.
  const t11 = [0, 1].filter(t => st.pts[t] === 11);
  st.onze = t11.length > 0; st.ferro = t11.length === 2; st.onzeTeam = t11.length === 1 ? t11[0] : -1;
  st.value = st.onzeTeam >= 0 ? 3 : 1; st.raise = null; st.lastRaiseTeam = -1; st.handWin = null;
  st.phase = st.onzeTeam >= 0 ? 'onze' : 'play'; J.setDeadline(st.onzeTeam >= 0 ? T_RAISE : T_PLAY);
  J2.partner = null;
  st.seats.forEach((u, i) => tSend(u, J2.hands[i], st, st.onzeTeam >= 0 && teamOf(st, i) === st.onzeTeam && n === 4 ? J2.hands[partnerSeat(st, i)] : null));
  J.push();
  // quem entrar atrasado no canal privado recebe de novo
  setTimeout(() => { if(J.st && J.st.id === st.id && J.st.handNo === st.handNo && J2.hands) st.seats.forEach((u, i) => u !== S.me.id && tSend(u, J2.hands[i], st, st.phase === 'onze' && teamOf(st, i) === st.onzeTeam && n === 4 ? J2.hands[partnerSeat(st, i)] : null)); }, 1500);
}
function tHandWinner(v){
  const w = [0, 0]; v.forEach(x => { if(x >= 0) w[x]++; });
  if(w[0] >= 2) return 0; if(w[1] >= 2) return 1;
  if(v.length >= 2){
    if(v[0] === -1){ if(v[1] !== -1) return v[1]; if(v.length === 3) return v[2] === -1 ? -2 : v[2]; return null; }
    if(v[1] === -1) return v[0];
  }
  if(v.length === 3) return v[2] === -1 ? v[0] : v[2];
  return null;
}
function tEndHand(st, team, why){
  st.handWin = { team, value: st.value, why };
  if(team >= 0) st.pts[team] = Math.min(12, st.pts[team] + st.value);
  st.raise = null; st.phase = 'handEnd'; J.setDeadline(T_HANDEND); J.push();
}
function tFinish(st){
  const win = st.pts[0] >= 12 ? 0 : 1;
  st.winTeam = win;
  st.players.forEach(u => { const t = teamOf(st, seatOf(st, u)); st.scores[u] = t === win ? 1000 + st.pts[t] * 20 : st.pts[t] * 40; });
  J.endGame();
}
function tShout(st, text, uid){ st.shout = { text, uid, at: Date.now() }; }
function tPlay(st, seat, idx, hide){
  const hand = J2.hands[seat] || []; const card = hand[idx]; if(!card) return;
  hand.splice(idx, 1); st.counts[seat] = hand.length;
  // carta escondida (encoberta): só a partir da 2ª vaza, não vale nada e ninguém vê qual era
  st.table.push(hide && st.vazas.length >= 1 ? { seat, hid: true } : { seat, c: card });
  tSend(st.seats[seat], hand, st);
  const n = st.seats.length;
  if(st.table.length < n){ st.turnSeat = (seat + 1) % n; J.setDeadline(T_PLAY); J.push(); return; }
  // fecha a vaza
  let best = null, bestP = -2, tie = false;
  st.table.forEach(t => { const p = t.hid ? -1 : power(t.c, st.man); if(p > bestP){ bestP = p; best = t; tie = false; } else if(p === bestP && teamOf(st, t.seat) !== teamOf(st, best.seat)) tie = true; });
  const res = tie ? -1 : teamOf(st, best.seat);
  st.vazas.push(res); st.lastTable = { cards: st.table, win: tie ? null : best.seat };
  st.table = [];
  const hw = tHandWinner(st.vazas);
  if(hw === -2){ tEndHand(st, -1, 'empate'); return; }
  if(hw !== null){ tEndHand(st, hw, 'vazas'); return; }
  st.lead = tie ? st.lead : best.seat; st.turnSeat = st.lead;
  J.setDeadline(T_PLAY); J.push();
}
function tTeams(st){
  // duplas escolhidas na sala de espera (ou alternando pela ordem de entrada)
  st.tteam = st.tteam || {};
  const last = J2.lastTeams || {};
  st.players.forEach((u, i) => { if(st.tteam[u] !== 0 && st.tteam[u] !== 1) st.tteam[u] = last[u] === 0 || last[u] === 1 ? last[u] : i % 2; });
  Object.keys(st.tteam).forEach(u => { if(!st.players.includes(u)) delete st.tteam[u]; });
  return st.tteam;
}
App.registerGame('truco', { name: 'Truco', icon: '🃏', desc: 'Truco paulista com vira e manilha. 2 pessoas (um contra um) ou 4 em duplas (escolham as duplas aqui). Quem fizer 12 tentos ganha. Tem sinal pro parceiro, carta escondida, correr e mão de onze.', min: 2 }, {
  lobby(st){
    if(st.players.length !== 4) return `<p class="mut small">${st.players.length < 4 ? `Com 4 pessoas dá para jogar em duplas (faltam ${4 - st.players.length}).` : 'Truco é com 2 ou 4 pessoas.'}</p>`;
    const host = J.amHost(), tt = host ? tTeams(st) : (st.tteam || {});
    if(host && !st._tteamSent){ st._tteamSent = 1; setTimeout(() => J.st === st && J.push(), 0); }
    const col = t => `<div class="ttcol t${t}"><b>${t === 0 ? 'Dupla 1' : 'Dupla 2'}</b>${st.players.filter(u => tt[u] === t).map(u => `<button class="ttp" ${host ? `data-g="tteam" data-u="${u}"` : 'disabled'}>${avatar(prof(u), 'xs')}<span>${J.nm(u)}</span>${host ? '<i>⇄</i>' : ''}</button>`).join('')}</div>`;
    const ok = st.players.filter(u => tt[u] === 0).length === 2;
    return `<div class="ttpick"><div class="gsec">Duplas</div><div class="ttcols">${col(0)}${col(1)}</div>
      ${host ? `<div class="stsug"><span class="mut small">Clique num nome para trocar de dupla.</span><button class="btn sec sm" data-g="tshufteam">🎲 Sortear duplas</button></div>` : ''}
      ${ok ? '' : '<p class="mut small" style="color:var(--warn)">Cada dupla precisa ter 2 pessoas.</p>'}</div>`;
  },
  start(st){
    if(st.players.length !== 2 && st.players.length !== 4){ App.toast('Truco precisa de 2 ou 4 jogadores. Tire ou chame alguém.', true); st.phase = 'lobby'; J.push(); return; }
    if(st.players.length === 4){
      const tt = tTeams(st), a = J.shuffle(st.players.filter(u => tt[u] === 0)), b = J.shuffle(st.players.filter(u => tt[u] === 1));
      if(a.length !== 2 || b.length !== 2){ App.toast('Cada dupla precisa ter 2 pessoas.', true); st.phase = 'lobby'; J.push(); return; }
      J2.lastTeams = Object.assign({}, tt);
      st.seats = Math.random() < 0.5 ? [a[0], b[0], a[1], b[1]] : [b[0], a[0], b[1], a[1]];
    } else st.seats = J.shuffle(st.players);
    st.pts = [0, 0]; st.dealer = -1; st.handNo = 0;
    tNewHand(st);
  },
  act(st, uid, a){
    if(st.phase === 'lobby'){
      if(uid !== st.host || st.players.length !== 4) return;
      const tt = tTeams(st);
      if(a.a === 'tteam' && st.players.includes(a.u)){
        // troca com alguém da outra dupla para continuar 2 e 2
        const to = 1 - tt[a.u], other = st.players.filter(u => tt[u] === to);
        tt[a.u] = to; if(other.length >= 2) tt[other[other.length - 1]] = 1 - to;
        J.push();
      } else if(a.a === 'tshufteam'){ J.shuffle(st.players).forEach((u, i) => tt[u] = i % 2); J.push(); }
      return;
    }
    const seat = seatOf(st, uid); if(seat < 0) return;
    const team = teamOf(st, seat);
    if(a.a === 'onze' && st.phase === 'onze' && team === st.onzeTeam){
      if(a.go){ st.phase = 'play'; tShout(st, 'Vamos jogar! (vale 3)', uid); J.setDeadline(T_PLAY); J.push(); }
      else { st.value = 1; tShout(st, 'CORREU! 🏃', uid); tEndHand(st, 1 - team, 'correu'); }
      return;
    }
    if(a.a === 'tfold' && st.phase === 'play' && !st.raise && st.turnSeat === seat){ tShout(st, 'CORREU! 🏃', uid); tEndHand(st, 1 - team, 'correu'); return; }
    if(a.a === 'tplay' && st.phase === 'play' && !st.raise && st.turnSeat === seat) tPlay(st, seat, a.i | 0, !!a.hide);
    else if(a.a === 'truco' && st.phase === 'play' && !st.raise && !st.onze && st.turnSeat === seat && st.value < 12 && st.lastRaiseTeam !== team){
      const to = st.value === 1 ? 3 : st.value + 3;
      st.raise = { team, to, by: uid }; tShout(st, RAISE_NAME[to], uid); J.setDeadline(T_RAISE); J.push(); tReveal(st, 1 - team);
    }
    else if(a.a === 'tresp' && st.phase === 'play' && st.raise && team !== st.raise.team){
      if(a.r === 'accept'){ st.value = st.raise.to; st.lastRaiseTeam = st.raise.team; st.raise = null; tShout(st, 'DESCE! 👊', uid); J.setDeadline(T_PLAY); J.push(); }
      else if(a.r === 'run'){ tShout(st, 'CORREU! 🏃', uid); tEndHand(st, st.raise.team, 'correu'); }
      else if(a.r === 'raise' && st.raise.to < 12){
        st.value = st.raise.to; st.lastRaiseTeam = st.raise.team;
        const to = st.value + 3; st.raise = { team, to, by: uid }; tShout(st, RAISE_NAME[to], uid); J.setDeadline(T_RAISE); J.push(); tReveal(st, 1 - team);
      }
    }
  },
  tick(st){
    if(st.phase === 'handEnd'){ tNewHand(st); return; }
    if(st.phase === 'onze'){ st.phase = 'play'; tShout(st, 'Vamos jogar! (vale 3)'); J.setDeadline(T_PLAY); J.push(); return; }
    if(st.phase !== 'play') return;
    if(!J2.hands || J2.handsGid !== st.id){ J.feed({ sys: 'Quem dava as cartas saiu da call, então a partida acabou.' }); tFinish(st); return; }
    if(!st.seats.every(u => pres().includes(u))){ J.feed({ sys: 'Alguém saiu da call, então a partida acabou.' }); tFinish(st); return; }
    if(st.raise){ st.value = st.raise.to; st.lastRaiseTeam = st.raise.team; st.raise = null; tShout(st, 'Aceito (tempo) 👊'); J.setDeadline(T_PLAY); J.push(); return; }
    // demorou para jogar: joga a carta mais fraca
    const h = J2.hands[st.turnSeat] || []; if(!h.length) return;
    let wi = 0; h.forEach((c, i) => { if(power(c, st.man) < power(h[wi], st.man)) wi = i; });
    tPlay(st, st.turnSeat, wi);
  },
  render(st, inGame){
    const me = seatOf(st, S.me.id), n = st.seats.length, myTeam = me >= 0 ? teamOf(st, me) : 0;
    const teamName = t => st.seats.filter((u, i) => teamOf(st, i) === t).map(u => J.nm(u)).join(' e ');
    const card = (c, extra = '') => `<span class="tcard ${c.s === 0 || c.s === 2 ? 'red' : ''} ${c.r === st.man ? 'man' : ''} ${extra}"><b>${T_RANKS[c.r]}</b><i>${T_SUITS[c.s]}</i></span>`;
    // posições na mesa a partir de mim: eu embaixo, frente em cima, lados
    const pos = i => { const rel = ((i - (me >= 0 ? me : 0)) % n + n) % n; return n === 2 ? (rel === 0 ? 'b' : 't') : ['b', 'r', 't', 'l'][rel]; };
    const shown = st.phase === 'handEnd' || !st.table.length ? (st.lastTable ? st.lastTable.cards : []) : st.table;
    const seatsHtml = st.seats.map((u, i) => {
      const p = pos(i), turn = st.phase === 'play' && st.turnSeat === i && !st.raise;
      const played = shown.find(t => t.seat === i);
      const sig = J2.sig && J2.sig.from === u && i === partnerSeat(st, me) && Date.now() - J2.sig.at < 6000 ? T_SIGNS.find(x => x[0] === J2.sig.k) : null;
      return `<div class="tseat ${p} ${turn ? 'turn' : ''} t${teamOf(st, i)} ${i === partnerSeat(st, me) ? 'partner' : ''}">${avatar(prof(u), 'sm')}<span>${J.nm(u)}${i === partnerSeat(st, me) ? ' 🤝' : ''}</span>${i !== me ? `<div class="tbacks">${'<span class="tback"></span>'.repeat(st.counts ? st.counts[i] : 0)}</div>` : ''}
        ${sig ? `<div class="tsigb">${sig[1]}<small>${esc(sig[2])}</small></div>` : ''}
        ${played ? `<div class="tplayed ${p}">${played.hid ? '<span class="tcard hidc" title="Carta escondida"><b>?</b></span>' : card(played.c, st.lastTable && st.lastTable.win === i && shown === st.lastTable.cards ? 'win' : '')}</div>` : ''}</div>`;
    }).join('');
    const myHand = J2.myHandGid === st.id + ':' + st.handNo ? J2.myHand : [];
    const myTurn = st.phase === 'play' && st.turnSeat === me && !st.raise;
    const canTruco = myTurn && !st.onze && st.value < 12 && st.lastRaiseTeam !== myTeam;
    const facing = st.phase === 'play' && st.raise && me >= 0 && teamOf(st, me) !== st.raise.team;
    const onzeMine = st.phase === 'onze' && me >= 0 && myTeam === st.onzeTeam;
    const pHand = (facing || onzeMine) && J2.partner && J2.partner.gid === st.id + ':' + st.handNo ? J2.partner.hand : null;
    const canHide = myTurn && st.vazas.length >= 1;
    if(!canHide) J2.hide = false;
    const pSeat = partnerSeat(st, me);
    const shoutNew = st.shout && Date.now() - st.shout.at < 2600;
    return `<div class="gtruco">
      <div class="tscore"><div class="tteam ${myTeam === 0 ? 'mine' : ''}"><small>${myTeam === 0 && me >= 0 ? 'Nós' : 'Time 1'}</small><b>${st.pts[0]}</b><span>${teamName(0)}</span></div>
        <div class="tmid"><span>Mão vale</span><b>${st.value}</b>${st.onze ? '<small>Mão de onze: sem truco</small>' : ''}<div class="tvazas">${[0, 1, 2].map(k => `<i class="${st.vazas[k] === undefined ? '' : st.vazas[k] === -1 ? 'tie' : 'v' + st.vazas[k]}"></i>`).join('')}</div></div>
        <div class="tteam ${myTeam === 1 ? 'mine' : ''}"><small>${myTeam === 1 ? 'Nós' : me >= 0 ? 'Eles' : 'Time 2'}</small><b>${st.pts[1]}</b><span>${teamName(1)}</span></div></div>
      <div class="tfelt n${n}">${seatsHtml}
        <div class="tcenter"><div class="tvira"><small>Vira</small>${st.vira ? card(st.vira) : ''}<small>Manilha: <b>${T_RANKS[st.man]}</b></small></div></div>
        ${shoutNew ? `<div class="tshout" data-at="${st.shout.at}">${esc(st.shout.text)}<small>${st.shout.uid ? J.nm(st.shout.uid) : ''}</small></div>` : ''}
        ${st.phase === 'handEnd' && st.handWin ? `<div class="thandend">${st.handWin.team < 0 ? 'Empatou tudo, ninguém marcou' : `${st.handWin.team === myTeam && me >= 0 ? 'Vocês' : teamName(st.handWin.team)} ${st.handWin.team === myTeam && me >= 0 ? 'levaram' : 'levou'} <b>+${st.handWin.value}</b>${st.handWin.why === 'correu' ? ' (o outro time correu)' : ''}`}</div>` : ''}
      </div>
      ${pHand ? `<div class="tpartner"><small>🤝 Cartas de ${J.nm(st.seats[pSeat])} (só a sua dupla vê)</small><div>${pHand.map(c => card(c, 'mini')).join('') || '<span class="mut small">sem cartas</span>'}</div></div>` : ''}
      ${me >= 0 ? `<div class="thand ${J2.hide ? 'hiding' : ''}">${myHand.map((c, i) => `<button class="tcardbtn" data-g="tplay" data-i="${i}" ${myTurn ? '' : 'disabled'}>${card(c)}${J2.hide ? '<em>esconder</em>' : ''}</button>`).join('') || '<span class="mut small">Esperando as cartas…</span>'}</div>
        <div class="tacts">${onzeMine ? `<b>Mão de onze!</b> <span class="mut small">${pHand ? 'Vocês veem as cartas um do outro.' : ''} Jogar vale 3; correr dá 1 para eles.</span><button class="btn ok" data-g="tonze" data-go="1">Jogar</button><button class="btn sec" data-g="tonze" data-go="0">Correr</button>`
          : st.phase === 'onze' ? `<span class="mut">Mão de onze: ${esc(teamName(st.onzeTeam))} ${st.seats.length === 4 ? 'estão decidindo' : 'está decidindo'} se joga…</span>`
          : facing ? `<b>${J.nm(st.raise.by)} pediu ${RAISE_NAME[st.raise.to].replace('!', '')}!</b><button class="btn ok" data-g="tresp" data-r="accept">Aceitar</button><button class="btn sec" data-g="tresp" data-r="run">Correr</button>${st.raise.to < 12 ? `<button class="btn tbig" data-g="tresp" data-r="raise">${RAISE_NAME[st.raise.to + 3]}</button>` : ''}`
          : st.raise ? `<span class="mut">Esperando a resposta do ${RAISE_NAME[st.raise.to].replace('!', '')}…</span>`
          : myTurn ? `<span class="tyour">Sua vez de jogar</span>${canTruco ? `<button class="btn tbig" data-g="truco">${RAISE_NAME[st.value === 1 ? 3 : st.value + 3]}</button>` : ''}${canHide ? `<button class="btn ${J2.hide ? '' : 'sec'} sm" data-g="thide" title="Jogar a carta virada: não vale nada e ninguém vê">🙈 ${J2.hide ? 'Escondendo: escolha a carta' : 'Esconder carta'}</button>` : ''}<button class="btn sec sm" data-g="tfold" title="Desistir desta mão: o outro time leva o que ela vale">🏃 Correr</button>`
          : st.phase === 'play' ? `<span class="mut">Vez de ${J.nm(st.seats[st.turnSeat])}</span>` : ''}</div>
        ${pSeat >= 0 && (st.phase === 'play' || st.phase === 'onze') ? `<div class="tsigs"><button class="btn sec sm" data-g="tsigopen">🤫 Sinal pro parceiro</button>${J2.sigOpen ? `<div class="tsiglist">${T_SIGNS.map(([k, e, l]) => `<button data-g="tsig" data-k="${k}" title="${esc(l)}">${e}<small>${esc(l)}</small></button>`).join('')}</div>` : ''}</div>` : ''}`
        : '<p class="mut small">Você está assistindo.</p>'}
      ${(st.feed || []).filter(f => f.sys).slice(-1).map(f => `<p class="mut small">${esc(f.sys)}</p>`).join('')}</div>`;
  },
  endExtra(st){ const tn = t => st.seats.filter((u, i) => i % 2 === t).map(u => J.nm(u)).join(' e '); return st.winTeam === undefined ? '' : `<div class="truend">🃏 <b>${tn(st.winTeam)}</b> ganhou de <b>${st.pts[st.winTeam]}</b> a <b>${st.pts[1 - st.winTeam]}</b></div>`; },
  after(st){
    if(st.shout && st.shout.at !== J2.shownShout && Date.now() - st.shout.at < 2600){ J2.shownShout = st.shout.at; App.sfx && App.sfx('screen'); if(navigator.vibrate) try{ navigator.vibrate(60); }catch(e){} }
  },
  click(k, b){
    if(k === 'tplay'){ J.act({ a: 'tplay', i: +b.dataset.i, hide: !!J2.hide }); J2.hide = false; return true; }
    if(k === 'thide'){ J2.hide = !J2.hide; J.render(); return true; }
    if(k === 'tfold'){ confirmBox('Correr desta mão?', 'O outro time leva os pontos que ela vale agora.', 'Correr').then(ok => ok && J.act({ a: 'tfold' })); return true; }
    if(k === 'tonze'){ J.act({ a: 'onze', go: b.dataset.go === '1' }); return true; }
    if(k === 'tteam'){ J.act({ a: 'tteam', u: b.dataset.u }); return true; }
    if(k === 'tshufteam'){ J.act({ a: 'tshufteam' }); return true; }
    if(k === 'tsigopen'){ J2.sigOpen = !J2.sigOpen; J.render(); return true; }
    if(k === 'tsig'){
      const st = J.st, me = seatOf(st, S.me.id), ps = partnerSeat(st, me); if(ps < 0) return true;
      if(Date.now() - (J2.sigSent || 0) < 1200) return true;
      J2.sigSent = Date.now(); J2.sigOpen = false;
      sendToUser(st.seats[ps], 'game-priv', { gid: st.id, tsig: b.dataset.k, from: S.me.id });
      App.toast('Sinal enviado para ' + prof(st.seats[ps]).display_name + ' 🤫'); J.render(); return true;
    }
    if(k === 'truco'){ J.act({ a: 'truco' }); return true; }
    if(k === 'tresp'){ J.act({ a: 'tresp', r: b.dataset.r }); return true; }
  },
});
