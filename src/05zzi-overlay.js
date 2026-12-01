/* =====================================================================
   v6.40: OVERLAY NO JOGO (só no app do Windows 1.4+)
   Mostra por cima do jogo quem está na call e quem está falando (bolinha verde).
   Configurações → Voz e vídeo → Overlay no jogo: ligar, canto da tela, todos ou só
   quem está falando, tamanho e transparência. Ctrl+Shift+O liga/desliga de qualquer lugar.
   ===================================================================== */
const OVD = () => window.telaoDesktop && window.telaoDesktop.overlay;
const ovCfg = () => Object.assign({ on: false, pos: 'tl', mode: 'all', size: 'm', opacity: 0.9 }, P.ovl || {});
let ovLast = '';
function ovSendCfg(){ const o = OVD(); if(o) o.config(ovCfg()); }
function ovTick(){
  const o = OVD(); if(!o) return;
  let list = [];
  if(ovCfg().on && Voice.channel){
    const seen = new Set();
    list = voiceUsers(Voice.channel).filter(m => !seen.has(m.user_id) && seen.add(m.user_id)).map(m => {
      const p = prof(m.user_id);
      return { n: m.user_id === S.me.id ? p.display_name + ' (você)' : p.display_name, av: p.avatar_url || '', c: p.avatar_color || '', s: Voice.speaking.has(m.session) && !m.muted, m: !!m.muted, d: !!m.deafened };
    });
  }
  const key = JSON.stringify(list);
  if(key !== ovLast){ ovLast = key; o.update(list); }
}
if(OVD()){
  setTimeout(ovSendCfg, 1500);
  setInterval(ovTick, 150);
  OVD().onToggle(on => { P.ovl = Object.assign(ovCfg(), { on }); savePrefs(); App.toast(on ? 'Overlay no jogo ligado (Ctrl+Shift+O desliga)' : 'Overlay no jogo desligado'); if(SET && SET.sec === 'voice') renderSettings(); });
}

const _secVoiceOV = secVoice;
secVoice = function(box, back){
  _secVoiceOV(box, back);
  const c = ovCfg();
  const chips = (id, opts, cur) => `<div class="chips" id="${id}">${opts.map(([k, n]) => `<button class="chip ${cur === k ? 'on' : ''}" data-v="${k}">${n}</button>`).join('')}</div>`;
  box.insertAdjacentHTML('beforeend', `<hr class="sdiv"><h3>Overlay no jogo</h3>
    ${OVD() ? `${row('Mostrar quem está na call por cima do jogo', 'Aparece quando você está em outra janela (no jogo) e some quando o Telão está na frente. Não aparece para quem assiste sua tela. Atalho: Ctrl+Shift+O.', toggle('ovOn', c.on))}
      <div class="srow"><div class="t"><b>Canto da tela</b></div>${chips('ovPos', [['tl', '↖ Em cima, esquerda'], ['tr', '↗ Em cima, direita'], ['bl', '↙ Embaixo, esquerda'], ['br', '↘ Embaixo, direita']], c.pos)}</div>
      <div class="srow"><div class="t"><b>Quem aparece</b></div>${chips('ovMode', [['all', 'Todos da call'], ['talk', 'Só quem está falando']], c.mode)}</div>
      <div class="srow"><div class="t"><b>Tamanho</b></div>${chips('ovSize', [['s', 'Pequeno'], ['m', 'Médio'], ['l', 'Grande']], c.size)}</div>
      <div class="srow"><div class="t"><b>Transparência · <span id="ovOpL">${Math.round(c.opacity * 100)}%</span></b></div></div>
      <input type="range" class="range" id="ovOp" min="30" max="100" step="5" value="${Math.round(c.opacity * 100)}">
      <p class="mut small">Não aparece? Jogos em <b>tela cheia exclusiva</b> não deixam nada por cima. Nas opções de vídeo do jogo, escolha <b>Tela cheia em janela</b> ou <b>Janela sem bordas</b> (no Fortnite: Modo de janela → Tela cheia em janela).</p>`
      : `<p class="mut small">${window.telaoDesktop ? 'Atualize o app do Windows (feche e abra o Telão) para ter o overlay no jogo.' : 'O overlay no jogo é do app do Telão para Windows (Configurações → App e instalação).'}</p>`}`);
  if(!OVD()) return;
  const set = (k, v) => { P.ovl = Object.assign(ovCfg(), { [k]: v }); savePrefs(); ovSendCfg(); ovLast = ''; ovTick(); };
  box.querySelector('#ovOn').onchange = e => set('on', e.target.checked);
  [['#ovPos', 'pos'], ['#ovMode', 'mode'], ['#ovSize', 'size']].forEach(([id, k]) => box.querySelectorAll(id + ' [data-v]').forEach(b => b.onclick = () => {
    box.querySelectorAll(id + ' [data-v]').forEach(x => x.classList.toggle('on', x === b)); set(k, b.dataset.v);
  }));
  box.querySelector('#ovOp').oninput = e => { box.querySelector('#ovOpL').textContent = e.target.value + '%'; set('opacity', e.target.value / 100); };
};
App.ovl = { tick: ovTick, cfg: ovCfg };
