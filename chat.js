/* 동네 뒷마당 야구 — 채팅 (전체 단체방 + 1:1 대화)
 *
 * DOM (#chatSheet · #chatBtn · #toChat) 은 index.html 에 있고, 이 파일이 동작을 맡는다.
 * 데이터는 Supabase public.chat_messages (RLS: 단체방은 누구나 읽기, 1:1 방은 당사자만).
 *   room_id = 'global' | 'dm:{작은 uid}:{큰 uid}'
 * 무료 플랜에서도 안정적으로 돌도록 실시간 구독 대신 4초 폴링을 쓴다.
 */
(function () {
  var sb = (window.BYBCloud && window.BYBCloud.client) || null;
  if (!sb) return;

  var SEEN_KEY = 'byb.chatseen.v1';
  var GLOBAL = 'global';
  var POLL_OPEN = 4000;      // 시트를 열어 둔 동안
  var POLL_IDLE = 12000;     // 닫혀 있을 때(배지만)
  var MAXLEN = 300;

  var el = function (id) { return document.getElementById(id); };
  var S = {
    open: false, tab: 'global', room: '', partner: null,
    members: [], membersAt: 0, msgs: [], dm: {}, loading: false,
    timer: 0, lastSend: 0, unread: 0, seen: loadSeen(), bound: false
  };

  function loadSeen() {
    try {
      var o = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}');
      if (!o || typeof o !== 'object') o = {};
      if (!o.d || typeof o.d !== 'object') o.d = {};
      return o;
    } catch (e) { return { d: {} }; }
  }
  function saveSeen() { try { localStorage.setItem(SEEN_KEY, JSON.stringify(S.seen)); } catch (e) { } }
  function seenOf(room) {
    if (!S.seen.d) S.seen.d = {};
    var v = S.seen.d[room];
    return v === undefined ? 0 : (+v || 0);
  }
  function markSeen(room, id) {
    if (!S.seen.d) S.seen.d = {};
    if (!id) return;
    if ((+S.seen.d[room] || 0) >= +id) return;
    S.seen.d[room] = +id;
    saveSeen();
  }

  function me() {
    var a = (window.BYBAcct && window.BYBAcct.me) ? window.BYBAcct.me() : null;
    return a && a.user ? a : { user: null, nick: '', admin: false };
  }
  function myId() { var m = me(); return m.user ? m.user.id : ''; }
  function isAdminNick(nick, adm) { return !!adm || String(nick || '').trim() === '관리자'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function hhmm(iso) {
    var d = new Date(iso || Date.now());
    if (isNaN(d.getTime())) return '';
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  /* ---------- 서버 ---------- */
  async function loadGlobal() {
    var res = await sb.from('chat_messages')
      .select('id,room_id,sender_id,sender_nick,is_admin,body,created_at')
      .eq('room_id', GLOBAL).order('id', { ascending: false }).limit(60);
    if (res.error) throw res.error;
    S.msgs = (res.data || []).slice().reverse();
    return S.msgs;
  }
  async function loadDm() {
    if (!myId()) { S.dm = {}; return; }
    var res = await sb.from('chat_messages')
      .select('id,room_id,sender_id,sender_nick,is_admin,body,created_at')
      .like('room_id', 'dm:%').order('id', { ascending: false }).limit(300);
    if (res.error) throw res.error;
    var map = {};
    (res.data || []).forEach(function (m) {
      (map[m.room_id] || (map[m.room_id] = [])).push(m);
    });
    Object.keys(map).forEach(function (k) { map[k].reverse(); });
    S.dm = map;
  }
  async function loadMembers(force) {
    if (!myId()) { S.members = []; return; }
    if (!force && S.members.length && Date.now() - S.membersAt < 30000) return;
    var res = await sb.from('chat_members').select('user_id,nickname').order('nickname', { ascending: true }).limit(500);
    if (res.error) throw res.error;
    S.members = (res.data || []).map(function (r) {
      return { id: r.user_id, nick: String(r.nickname || '플레이어').slice(0, 20) };
    });
    S.membersAt = Date.now();
  }
  async function send(room, body) {
    var m = me();
    if (!m.user) throw new Error('로그인이 필요합니다.');
    var text = String(body || '').replace(/\s+$/, '').trim();
    if (!text) return null;
    if (text.length > MAXLEN) text = text.slice(0, MAXLEN);
    var now = Date.now();
    if (now - S.lastSend < 1200) throw new Error('조금만 기다렸다 보내 주세요.');
    S.lastSend = now;
    var row = {
      room_id: room, sender_id: m.user.id,
      sender_nick: (m.nick || '플레이어').slice(0, 24),
      is_admin: !!m.admin, body: text
    };
    var res = await sb.from('chat_messages').insert(row).select('id,room_id,sender_id,sender_nick,is_admin,body,created_at').maybeSingle();
    if (res.error) throw res.error;
    return res.data;
  }

  /* ---------- 그리기 ---------- */
  function msgHTML(m) {
    var mine = m.sender_id === myId();
    var adm = isAdminNick(m.sender_nick, m.is_admin);
    var cls = 'msg' + (mine ? ' me' : '') + (adm ? ' adm' : '');
    var nick = esc(m.sender_nick || '플레이어') + (adm ? ' 👑' : '');
    return '<div class="' + cls + '"><span class="nm">' + nick +
      '<span class="tm">' + hhmm(m.created_at) + '</span></span>' + esc(m.body) + '</div>';
  }
  function renderGlobal() {
    var box = el('chatGlobalLog');
    if (!box) return;
    if (!S.msgs.length) {
      box.innerHTML = '<div class="chat-empty">아직 대화가 없어요.<br>첫 마디를 남겨 보세요!</div>';
      return;
    }
    var atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.innerHTML = S.msgs.map(msgHTML).join('');
    if (atBottom) box.scrollTop = box.scrollHeight;
  }
  function chatPartnerOf(room) {
    var ids = room.replace(/^dm:/, '').split(':');
    var other = ids[0] === myId() ? ids[1] : ids[0];
    for (var i = 0; i < S.members.length; i++) if (S.members[i].id === other) return S.members[i];
    return { id: other, nick: '플레이어' };
  }
  function lastMsg(room) {
    var arr = S.dm[room];
    return arr && arr.length ? arr[arr.length - 1] : null;
  }
  function unreadIn(room) {
    var arr = S.dm[room] || [];
    var seen = seenOf(room);
    var n = 0;
    for (var i = 0; i < arr.length; i++) if (+arr[i].id > seen && arr[i].sender_id !== myId()) n += 1;
    return n;
  }
  function renderDmList() {
    var box = el('chatDmList');
    if (!box) return;
    if (!myId()) {
      box.innerHTML = '<div class="chat-empty">1:1 대화는 로그인한 계정에서 열 수 있어요.<br>3초면 가입됩니다.</div>';
      return;
    }
    var rows = [], seenIds = {};
    Object.keys(S.dm).forEach(function (room) {
      var p = chatPartnerOf(room);
      if (!p || !p.id) return;
      seenIds[room] = 1;
      rows.push({ room: room, p: p, last: lastMsg(room), unread: unreadIn(room), id: lastMsg(room) ? +lastMsg(room).id : 0 });
    });
    S.members.forEach(function (m) {
      if (m.id === myId()) return;
      var room = dmRoom(m.id);
      if (seenIds[room]) return;
      rows.push({ room: room, p: m, last: null, unread: 0, id: 0 });
    });
    rows.sort(function (a, b) {
      if (a.id !== b.id) return b.id - a.id;
      return a.p.nick.localeCompare(b.p.nick);
    });
    var mine = rows.filter(function (r) { return r.id; });
    var rest = rows.filter(function (r) { return !r.id; });
    var h = '';
    if (mine.length) {
      h += '<div class="chat-sec">내 1:1 대화</div>' + mine.map(function (r) {
        var adm = isAdminNick(r.p.nick, false);
        var when = r.last ? hhmm(r.last.created_at) + ' · ' + (r.last.sender_id === myId() ? '나: ' : '') + esc(r.last.body.slice(0, 26)) : '';
        return '<button class="chat-dm-row" type="button" data-room="' + esc(r.room) + '">' +
          '<b class="' + (adm ? 'crown' : '') + '">' + esc(r.p.nick) + '</b><u>' + when + '</u>' +
          (r.unread ? '<i>' + (r.unread > 99 ? '99+' : r.unread) + '</i>' : '') + '</button>';
      }).join('');
    }
    h += '<div class="chat-sec">1:1 대화할 회원 ' + rest.length + '명</div>';
    if (!rest.length && !mine.length) {
      h += '<div class="chat-empty">아직 다른 회원이 없어요.</div>';
    } else if (!rest.length) {
      h += '<div class="chat-empty">새로 대화할 회원이 없어요.</div>';
    } else {
      h += rest.map(function (r) {
        var adm = isAdminNick(r.p.nick, false);
        return '<button class="chat-dm-row" type="button" data-room="' + esc(r.room) + '">' +
          '<b class="' + (adm ? 'crown' : '') + '">' + esc(r.p.nick) + '</b><u>새 대화</u></button>';
      }).join('');
    }
    box.innerHTML = h;
    Array.prototype.forEach.call(box.querySelectorAll('[data-room]'), function (b) {
      b.addEventListener('click', function () { openRoom(b.getAttribute('data-room')); });
    });
  }
  function renderThread() {
    var log = el('chatDmLog'), part = el('chatPartner'), th = el('chatThread');
    if (!log || !S.room) return;
    if (th) th.hidden = false;
    if (part) part.textContent = (S.partner && S.partner.nick) || '플레이어';
    var sub = el('chatPartnerSub');
    if (sub) sub.textContent = S.partner && S.partner.id === myId() ? '' : '1:1 · 나만 볼 수 있는 대화';
    var arr = S.dm[S.room] || [];
    var atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    log.innerHTML = arr.length
      ? arr.map(msgHTML).join('')
      : '<div class="chat-empty">아직 대화가 없어요.<br>' + esc((S.partner && S.partner.nick) || '상대') + ' 님에게 첫 인사를 건네 보세요.</div>';
    if (atBottom) log.scrollTop = log.scrollHeight;
  }
  function renderComposer() {
    var on = !!myId();
    var gf = el('chatGlobalForm'), df = el('chatDmForm'), gnote = el('chatGuestNote');
    if (gf) gf.hidden = !on;
    if (gnote) gnote.hidden = on;
    if (df) df.hidden = !on;
  }
  function renderTabs() {
    var box = el('chatTabs');
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('[data-ct]'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-ct') === S.tab);
    });
    var g = el('chatPaneGlobal'), d = el('chatPaneDm'), sub = el('chatSub');
    if (g) g.classList.toggle('on', S.tab === 'global');
    if (d) d.classList.toggle('on', S.tab === 'dm');
    if (sub) sub.textContent = S.tab === 'global' ? '전체 채팅' : '1:1 대화';
    var note = el('chatNote');
    if (note) {
      if (S.tab === 'global') {
        note.textContent = myId()
          ? '전체 채팅은 누구나 읽을 수 있어요. 욕설·도배한 말은 관리자가 지울 수 있습니다.'
          : '전체 채팅은 누구나 읽을 수 있어요. 로그인하면 바로 말할 수 있습니다.';
      } else {
        note.textContent = '1:1 대화는 두 사람만 볼 수 있어요. 보낸 말은 지울 수 없습니다.';
      }
    }
  }
  function renderBadge() {
    var n = 0;
    var seenG = seenOf(GLOBAL);
    S.msgs.forEach(function (m) { if (+m.id > seenG && m.sender_id !== myId()) n += 1; });
    Object.keys(S.dm).forEach(function (room) { n += unreadIn(room); });
    S.unread = n;
    var b = el('chatBadge');
    if (b) {
      if (n > 0) { b.hidden = false; b.textContent = n > 99 ? '99+' : String(n); }
      else b.hidden = true;
    }
  }

  /* ---------- 흐름 ---------- */
  async function refresh() {
    if (S.loading) return;
    S.loading = true;
    try {
      await loadGlobal();
      if (myId()) { await loadMembers(); await loadDm(); }
      else { S.dm = {}; }
      if (S.open) {
        if (S.tab === 'global') { renderGlobal(); markSeen(GLOBAL, S.msgs.length ? S.msgs[S.msgs.length - 1].id : 0); }
        else { renderDmList(); if (S.room) { renderThread(); markSeen(S.room, (S.dm[S.room] || []).length ? S.dm[S.room][S.dm[S.room].length - 1].id : 0); } }
      } else if (!S.seen.init) {
        /* 처음 온 사용자에게 지난 대화를 미읽음으로 몰아 주지 않는다 */
        S.seen.init = 1;
        if (S.msgs.length) markSeen(GLOBAL, S.msgs[S.msgs.length - 1].id);
        Object.keys(S.dm).forEach(function (room) {
          var arr = S.dm[room] || [];
          if (arr.length) markSeen(room, arr[arr.length - 1].id);
        });
        saveSeen();
      }
      renderBadge();
    } catch (e) {
      if (S.open && !S.msgs.length) {
        var g = el('chatGlobalLog');
        if (g) g.innerHTML = '<div class="chat-empty">채팅을 불러오지 못했어요.<br>' + esc(e && (e.message || e) || '') + '</div>';
      }
    } finally {
      S.loading = false;
    }
  }
  function schedule() {
    clearTimeout(S.timer);
    S.timer = setTimeout(async function () {
      if (S.open) { await refresh(); schedule(); }
      else if (myId()) { await refresh(); schedule(); }
    }, S.open ? POLL_OPEN : POLL_IDLE);
  }
  function openRoom(room) {
    S.room = room;
    S.partner = chatPartnerOf(room);
    var list = el('chatDmList'), th = el('chatThread');
    if (list) list.hidden = true;
    if (th) th.hidden = false;
    renderThread();
    renderComposer();
    refresh();
  }
  function closeRoom() {
    S.room = '';
    S.partner = null;
    var list = el('chatDmList'), th = el('chatThread');
    if (list) list.hidden = false;
    if (th) th.hidden = true;
    renderDmList();
  }
  function dmRoom(otherId) {
    var a = myId(), b = otherId;
    return 'dm:' + [a, b].sort().join(':');
  }
  function openChat(tab) {
    var sheet = el('chatSheet');
    if (!sheet) return;
    if (tab) S.tab = tab;
    S.open = true;
    sheet.classList.add('show');
    renderTabs();
    renderComposer();
    if (S.tab === 'dm') closeRoom();
    refresh();
    schedule();
  }
  function closeChat() {
    var sheet = el('chatSheet');
    if (sheet) sheet.classList.remove('show');
    S.open = false;
    if (S.tab === 'global' && S.msgs.length) markSeen(GLOBAL, S.msgs[S.msgs.length - 1].id);
    if (S.room) markSeen(S.room, (S.dm[S.room] || []).length ? S.dm[S.room][S.dm[S.room].length - 1].id : 0);
    renderBadge();
    schedule();
  }

  function bind() {
    if (S.bound) return;
    S.bound = true;
    var btn = el('chatBtn'); if (btn) btn.addEventListener('click', function () { openChat('global'); });
    var to = el('toChat'); if (to) to.addEventListener('click', function () { openChat('global'); });
    var x = el('chatX'); if (x) x.addEventListener('click', closeChat);
    var tabs = el('chatTabs');
    if (tabs) tabs.addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-ct]') : null;
      if (!b) return;
      S.tab = b.getAttribute('data-ct');
      renderTabs();
      if (S.tab === 'dm') closeRoom(); else refresh();
    });
    var back = el('chatBack'); if (back) back.addEventListener('click', closeRoom);
    var gf = el('chatGlobalForm');
    if (gf) gf.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var inp = el('chatGlobalInput'), go = el('chatGlobalSend');
      if (!inp) return;
      var text = inp.value;
      if (!text.trim()) return;
      if (go) go.disabled = true;
      try {
        await send(GLOBAL, text);
        inp.value = '';
        await refresh();
        var box = el('chatGlobalLog');
        if (box) box.scrollTop = box.scrollHeight;
      } catch (e) {
        window.BYBAcct && window.BYBAcct.say && window.BYBAcct.say('보내지 못했어요 · ' + ((e && e.message) || ''));
      } finally { if (go) go.disabled = false; inp.focus(); }
    });
    var df = el('chatDmForm');
    if (df) df.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var inp = el('chatDmInput'), go = el('chatDmSend');
      if (!inp || !S.room) return;
      var text = inp.value;
      if (!text.trim()) return;
      if (go) go.disabled = true;
      try {
        await send(S.room, text);
        inp.value = '';
        await refresh();
        renderThread();
        var log = el('chatDmLog');
        if (log) log.scrollTop = log.scrollHeight;
      } catch (e) {
        window.BYBAcct && window.BYBAcct.say && window.BYBAcct.say('보내지 못했어요 · ' + ((e && e.message) || ''));
      } finally { if (go) go.disabled = false; inp.focus(); }
    });
    /* 입력창에서 Enter로 바로 보내기 (전역 단축키가 막아 전송이 안 되던 문제) */
    var gi = el('chatGlobalInput'), ggo = el('chatGlobalSend');
    if (gi) gi.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); if (ggo) ggo.click(); }
    });
    var di = el('chatDmInput');
    if (di) di.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); if (df && df.requestSubmit) df.requestSubmit(); }
    });
    var login = el('chatLogin');
    if (login) login.addEventListener('click', function () {
      closeChat();
      if (window.BYBAcct && window.BYBAcct.openAuth) window.BYBAcct.openAuth('up');
    });
    /* 다른 시트(랭킹·카드·팩·기록·로그인 등)가 위에 열리면 채팅은 닫는다 */
    try {
      var watch = new MutationObserver(function () {
        if (!S.open) return;
        var other = document.querySelector('#rankSheet.show, #cardSheet.show, #packSheet.show, #collSheet.show, #pickSheet.show, #masterSheet.show, #recSheet.show, #playerSheet.show, #adminSheet.show, #authSheet.show, #oppSheet.show, #bugSheet.show');
        if (other) closeChat();
      });
      watch.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class'] });
    } catch (e) { }
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && S.open) { closeChat(); }
    });
  }

  window.BYBChat = {
    open: openChat, close: closeChat, refresh: refresh,
    unread: function () { return S.unread; },
    state: S
  };

  function boot() {
    bind();
    if (myId()) { refresh(); }
    schedule();
    document.addEventListener('byb:auth', function () {
      /* 로그인/로그아웃 — 목록·말풍선을 다시 그린다 */
      S.members = []; S.membersAt = 0;
      if (S.open) { renderComposer(); }
      if (myId()) refresh(); else { S.dm = {}; renderDmList(); renderComposer(); renderBadge(); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
