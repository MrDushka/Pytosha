// Подарок из админки: у каждого ученика в «Админке» появляется кнопка 🎁.
// Нажал → подтвердил → сервер (функция pitosha-gift) выдаёт всё из магазина: Плюс на год,
// все рамки и премиум-аватарки, жизни и заморозку серии. Ученику приходит сообщение от бота.
// Подключается после app.js и ничего не меняет в нём: кнопки дорисовываются поверх экрана админки.
(function () {
  const cfg = window.PITOSHA_CONFIG || {};
  const tg = window.Telegram && window.Telegram.WebApp;
  const app = document.getElementById('app');
  if (!cfg.API_URL || !app || !window.API) return; // демо-режим (вне Telegram): сервера нет
  const GIFT_URL = cfg.API_URL.replace(/\/pitosha\/?$/, '/pitosha-gift');
  if (GIFT_URL === cfg.API_URL) return;

  // Запоминаем список учеников, который app.js получает для админки: в нём есть id, а в разметке — нет
  let players = [];
  const origAdmin = window.API.admin;
  window.API.admin = async function () {
    const r = await origAdmin.apply(this, arguments);
    players = (r && r.players) || [];
    return r;
  };

  // Строки админки перерисовываются целиком — после каждой отрисовки дорисовываем кнопки заново
  function inject() {
    const rows = app.querySelectorAll('.adm-row');
    if (!rows.length || rows.length !== players.length) return;
    rows.forEach((row, i) => {
      if (row.querySelector('.gift-btn')) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'price small gift-btn';
      b.textContent = '🎁';
      b.title = 'Подарить всё из магазина';
      b.style.flex = 'none';
      b.style.marginLeft = '8px';
      b.dataset.giftId = String(players[i].id);
      b.dataset.giftName = players[i].name || '';
      row.appendChild(b);
    });
  }
  new MutationObserver(inject).observe(app, { childList: true, subtree: true });

  function notify(text) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = text; t.hidden = false;
    clearTimeout(notify.timer); notify.timer = setTimeout(() => { t.hidden = true; }, 3500);
  }
  function confirmThen(text, go) {
    if (tg && tg.showConfirm && tg.isVersionAtLeast && tg.isVersionAtLeast('6.2')) {
      try { tg.showConfirm(text, ok => { if (ok) go(); }); return; } catch (e) { /* старый клиент */ }
    }
    if (confirm(text)) go();
  }

  const ERRORS = {
    unauthorized: 'Открой Питошу через Telegram',
    forbidden: 'Нет доступа',
    not_found: 'Ученик не найден',
    bad_id: 'Не получилось определить ученика',
    busy: 'Ученик как раз занимается — повтори через минуту',
    network: 'Нет связи, попробуй ещё раз',
  };
  async function give(btn, id, name) {
    btn.disabled = true; btn.textContent = '⏳';
    let r;
    try {
      const res = await fetch(GIFT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Init-Data': (tg && tg.initData) || '' },
        body: JSON.stringify({ id }),
      });
      r = await res.json().catch(() => ({ error: 'bad_response' }));
      if (!res.ok && !r.error) r.error = 'http_' + res.status;
    } catch (e) { r = { error: 'network' }; }
    if (r.ok) {
      btn.textContent = '✅'; // повторно не жмём: заморозка серии прибавляется при каждом подарке
      notify(`🎁 ${name}: подарено!` + (r.notified ? '' : ' Бот не смог написать ученику (возможно, заблокирован)'));
    } else {
      btn.disabled = false; btn.textContent = '🎁';
      notify(ERRORS[r.error] || 'Не получилось, попробуй ещё раз');
    }
  }

  // Перехватываем клик раньше обработчика app.js — наша кнопка ему не нужна
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.gift-btn');
    if (!b) return;
    e.stopPropagation(); e.preventDefault();
    if (b.disabled) return;
    const id = Number(b.dataset.giftId), name = (b.dataset.giftName || String(id)).slice(0, 20);
    confirmThen(`Подарить «${name}» всё из магазина: Плюс на год, все рамки и аватарки, жизни, заморозку?`, () => give(b, id, name));
  }, true);
})();
