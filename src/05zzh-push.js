/* =====================================================================
   v6.40: AVISOS COM O TELÃO FECHADO (push)
   Celular (app instalado) e navegador do PC recebem aviso de DM, menção e chamada
   mesmo com o Telão fechado. Configurações → Notificações → "Avisos com o Telão fechado".
   O admin ativa uma vez (cria as chaves). Quem está com o Telão aberto na frente não recebe
   o aviso de fora (já recebe o de dentro). No app do Windows o aviso já vem pela bandeja.
   ===================================================================== */
const PU = { pub: undefined };
const PUSH_SQL = 'Para os avisos com o Telão fechado, rode o supabase.sql novo (v6.40) no Supabase.';
const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !window.telaoDesktop;
const b64uToU8 = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };
const u8ToB64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const pushKinds = () => [P.notifDM !== false && 'dm', P.notifMention !== false && 'mention', P.notifCall !== false && 'call'].filter(Boolean);
async function pushPub(force){
  if(PU.pub !== undefined && !force) return PU.pub;
  const { data, error } = await App.sb.rpc('push_public');
  if(error){ PU.err = /push_public|schema cache|function/i.test(error.message) ? PUSH_SQL : error.message; PU.pub = null; return null; }
  PU.err = null; PU.pub = data || null; return PU.pub;
}
async function pushReg(){ return navigator.serviceWorker.getRegistration('/') || navigator.serviceWorker.register('/sw.js'); }
async function pushCurrent(){ if(!pushOk()) return null; const r = await pushReg(); return r && r.pushManager ? r.pushManager.getSubscription() : null; }
async function pushSave(sub){
  const j = sub.toJSON();
  const { error } = await App.sb.rpc('push_subscribe', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_kinds: pushKinds(), p_ua: navigator.userAgent.slice(0, 120) });
  if(error) throw error;
}
async function pushEnable(quiet){
  if(!pushOk()) throw new Error('Este navegador não recebe avisos com o Telão fechado.');
  const pub = await pushPub(true);
  if(!pub) throw new Error(PU.err || 'O admin do Telão ainda não ativou os avisos.');
  const perm = Notification.permission === 'granted' ? 'granted' : quiet ? Notification.permission : await Notification.requestPermission();
  if(perm !== 'granted') throw new Error(perm === 'denied' ? 'As notificações estão bloqueadas. Libere no cadeado ao lado do endereço (ou nas configurações do celular).' : 'Você não deu permissão.');
  const reg = await pushReg(); await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if(sub){
    const k = sub.options && sub.options.applicationServerKey;
    if(k && u8ToB64u(k) !== pub){ try{ await sub.unsubscribe(); }catch(e){} sub = null; }
  }
  if(!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToU8(pub) });
  await pushSave(sub);
  ls.set('telao-push', 'on');
  return true;
}
async function pushDisable(){
  ls.set('telao-push', 'off');
  const sub = await pushCurrent();
  if(sub){ await App.sb.from('push_subs').delete().eq('endpoint', sub.endpoint); try{ await sub.unsubscribe(); }catch(e){} }
}
// ao abrir: mantém a inscrição deste aparelho em dia (chave nova, tipos de aviso)
setTimeout(async () => {
  if(!S.me || !pushOk() || ls.get('telao-push', '') !== 'on' || Notification.permission !== 'granted') return;
  try{ await pushEnable(true); }catch(e){}
}, 6000);
// convite uma vez: celular instalado ou navegador, quando os avisos já estão ativos no Telão
setTimeout(async () => {
  if(!S.me || !pushOk() || ls.get('telao-push', '') || ls.get('telao-pushask', 0) || Notification.permission === 'denied') return;
  if(!(await pushPub())) return;
  ls.set('telao-pushask', 1);
  modal(`<div class="mh"><h2>🔔 Quer ser avisado com o Telão fechado?</h2><p>Mensagem direta, quando te marcarem (@) ou quando te chamarem na call: chega no ${isMobile() ? 'celular' : 'computador'} mesmo com o Telão fechado.</p></div>
    <div class="mf wrapf"><button class="btn sec" data-close>Agora não</button><button class="btn" id="puYes">${ic('bell', 16)} Quero</button></div>`, m => {
    m.querySelector('#puYes').onclick = async () => { closeModal(); try{ await pushEnable(); App.toast('Pronto! Você vai ser avisado mesmo com o Telão fechado. 🔔'); }catch(e){ App.toast(e.message || String(e), true); } };
  });
}, 25000);

/* ---------- abrir o canal/chamada ao tocar no aviso ---------- */
App.openPush = async ({ cid, call }) => {
  let ch = findChannel(cid);
  if(!ch){ const { data } = await App.sb.from('channels').select('id,server_id,kind').eq('id', cid).maybeSingle(); if(data) ch = data; }
  if(!ch){ App.toast('Essa conversa não está mais disponível.', true); return; }
  if(ch.server_id) await go({ kind: 'server', sid: ch.server_id, cid: ch.id }); else await go({ kind: 'home', dm: ch.id });
  if(call){
    let full = findChannel(cid);
    for(let i = 0; !full && i < 20; i++){ await new Promise(r => setTimeout(r, 200)); full = findChannel(cid); }
    if(full && (!Voice.channel || Voice.channel.id !== full.id)) setTimeout(() => joinVoice(full), 400);
  }
};
if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => {
  const d = e.data || {}; if(d.t !== 'telao-open' || typeof d.url !== 'string') return;
  const m = d.url.match(/#(canal|call)=([0-9a-z-]{2,40})/i); if(m) App.openPush({ cid: m[2], call: m[1] === 'call' });
});

/* ---------- Configurações → Notificações ---------- */
const _secNotifPU = secNotif;
secNotif = function(box, back){
  _secNotifPU(box, back);
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  box.insertAdjacentHTML('beforeend', `<hr class="sdiv"><h3>Avisos com o Telão fechado</h3><div id="puBox"><div class="spin" style="margin:10px 0"></div></div>`);
  const pb = box.querySelector('#puBox');
  // tipos de aviso mudaram: atualiza a inscrição deste aparelho
  [['#nDM'], ['#nMen'], ['#nCall']].forEach(([id]) => { const t = box.querySelector(id); if(t){ const old = t.onchange; t.onchange = e => { old && old(e); if(ls.get('telao-push', '') === 'on') pushCurrent().then(s => s && pushSave(s)).catch(() => {}); }; } });
  (async () => {
    if(window.telaoDesktop){ pb.innerHTML = `<p class="mut small">No app do Windows os avisos chegam pela bandeja: fechar a janela só esconde o Telão (ele continua rodando ao lado do relógio). Para receber no celular, instale o Telão nele e ative lá.</p>`; return; }
    if(!pushOk()){ pb.innerHTML = `<p class="mut small">${ios && !standalone ? 'No iPhone, os avisos só funcionam com o Telão instalado: toque em Compartilhar → <b>Adicionar à Tela de Início</b>, abra pelo ícone e ative aqui.' : 'Este navegador não recebe avisos com o Telão fechado. Use o Chrome, Edge ou Firefox.'}</p>`; return; }
    const pub = await pushPub(true), sub = await pushCurrent();
    const on = !!sub && ls.get('telao-push', '') === 'on' && Notification.permission === 'granted';
    pb.innerHTML = `${row('Avisar neste aparelho', !pub ? (PU.err || 'O admin do Telão ainda não ativou os avisos com o app fechado.') : on ? '✅ Ligado. Chega DM, menção e chamada mesmo com o Telão fechado (os tipos acima valem para cá também).' : 'Receba DM, menção e chamada mesmo com o Telão fechado.',
        pub ? toggle('puOn', on) : '')}
      ${on ? row('Testar', 'Feche ou minimize o Telão e peça para alguém te mandar uma DM. Ou teste agora:', '<button class="btn sec sm" id="puTest">Mostrar um aviso de teste</button>') : ''}
      ${S.me.is_admin ? `<div class="srow"><div class="t"><b>Admin: chaves dos avisos</b><small>${pub ? 'Ativado. Gerar chaves novas desliga os avisos de todo mundo até cada aparelho abrir o Telão de novo (ele se inscreve sozinho).' : 'Crie as chaves uma vez para ligar os avisos para todo mundo. Precisa ter rodado o supabase.sql v6.40 (ele liga a extensão pg_net).'}</small></div>
        <button class="btn ${pub ? 'sec' : ''} sm" id="puInit">${pub ? 'Gerar chaves novas' : 'Ativar avisos para todos'}</button></div>` : ''}`;
    const t = pb.querySelector('#puOn');
    if(t) t.onchange = async e => {
      t.disabled = true;
      try{ if(e.target.checked){ await pushEnable(); App.toast('Avisos ligados neste aparelho. 🔔'); } else { await pushDisable(); App.toast('Avisos desligados neste aparelho.'); } }
      catch(x){ App.toast(x.message || String(x), true); }
      renderSettings();
    };
    const ts = pb.querySelector('#puTest');
    if(ts) ts.onclick = async () => { const r = await pushReg(); r.showNotification('Telão', { body: 'Assim chegam os avisos com o Telão fechado. 🔔', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: 'teste' }); };
    const ib = pb.querySelector('#puInit');
    if(ib) ib.onclick = async () => {
      if(pub && !(await confirmBox('Gerar chaves novas', 'Os avisos de todo mundo param até cada um abrir o Telão de novo. Só faça isso se algo deu errado.', 'Gerar'))) return;
      ib.disabled = true;
      try{
        const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
        const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey), raw = await crypto.subtle.exportKey('raw', kp.publicKey);
        const { error } = await App.sb.rpc('push_init', { p_pub: u8ToB64u(raw), p_priv: { d: jwk.d, x: jwk.x, y: jwk.y }, p_site: location.origin, p_sb_url: App.sb.supabaseUrl || CFG.SUPABASE_URL, p_sb_key: App.sb.supabaseKey || CFG.SUPABASE_ANON_KEY });
        if(error) throw error;
        PU.pub = undefined;
        App.toast('Avisos ativados para todo mundo! Cada pessoa liga no próprio aparelho.');
        renderSettings();
        if(pushOk()) pushEnable().then(() => renderSettings(), x => App.toast(x.message || String(x), true));
      }catch(x){ App.toast(/push_init|schema cache|function/i.test(x.message || '') ? PUSH_SQL : (x.message || String(x)), true); renderSettings(); }
    };
  })();
};
App.push = { enable: pushEnable, disable: pushDisable, current: pushCurrent, pub: pushPub };
