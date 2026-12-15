/* mapCreator — theme, language switch and the extraction accordion */
(function (MC) {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const st = MC.state, U = MC.util, G = MC.G, t = MC.t;

  // ---- theme ---------------------------------------------------------------
  function setTheme(th) {
    st.theme = th;
    document.documentElement.dataset.theme = th;
    U.save();
  }
  document.documentElement.dataset.theme = st.theme || 'dark';
  $('#themeBtn').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'));

  // ---- language ------------------------------------------------------------
  $('#langBtn').textContent = MC.lang === 'en' ? 'ع' : 'EN';
  $('#langBtn').addEventListener('click', () => MC.setLang(MC.lang === 'en' ? 'ar' : 'en'));

  // ---- accordion: only one card open at a time ------------------------------
  const cards = $$('#paneExtract .acc');
  cards.forEach((c) => {
    const head = $('.acc-head', c);
    const body = document.createElement('div');
    body.className = 'acc-body';
    while (head.nextSibling) body.appendChild(head.nextSibling);
    c.appendChild(body);
    head.addEventListener('click', (e) => {
      if (e.target.closest('.badge')) return;
      openCard(c.classList.contains('open') ? null : c.dataset.acc);
    });
  });
  function openCard(id) {
    st.acc = id;
    cards.forEach((c) => c.classList.toggle('open', c.dataset.acc === id));
    U.save();
  }
  openCard(st.acc === undefined ? '1' : st.acc);
  MC.openAcc = openCard;

  // compact summaries shown while a card is collapsed
  function summaries() {
    const S = MC.S;
    const kind = { quad: t('شكل حر'), rect: t('مستطيل'), square: t('مربع') }[S.kind];
    $('#accSum1').textContent = S.pts.length === 4 ? kind + ' · ' + G.fmtArea(G.area(S.pts)) : t('لا يوجد تحديد');
    const c = S.center() || MC.map.getCenter();
    $('#accSum2').textContent = G.fmtGsd(G.gsd(c.lat, st.zoom)) + '/px';
    $('#accSum3').textContent = MC.pipeline().length ? (st.filter && st.filter.name) || t('مخصص') : t('بدون');
    const crop = { warp: t('تقويم'), mask: t('قص'), bbox: t('محيط') }[st.crop];
    $('#accSum4').textContent = crop + ' · ' + st.fmt.toUpperCase() + (st.drawFx ? ' · ' + t('معالم') : '');
  }
  setInterval(() => { if (!$('#paneExtract').hidden) summaries(); }, 700);
  summaries();
})(window.MC);
