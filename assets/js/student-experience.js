(()=>{const file=location.pathname.split('/').pop()||'index.html';document.querySelectorAll('.nk-nav a').forEach(a=>{if(a.getAttribute('href')===file){a.classList.add('nk-current');a.setAttribute('aria-current','page');a.closest('.nk-dropdown')?.classList.add('nk-active')}});document.querySelectorAll('.nk-dropdown').forEach(d=>{const b=d.querySelector('button');if(!b)return;b.addEventListener('click',()=>{const open=!d.classList.contains('nk-open');document.querySelectorAll('.nk-dropdown').forEach(x=>{x.classList.remove('nk-open');x.querySelector('button')?.setAttribute('aria-expanded','false')});d.classList.toggle('nk-open',open);b.setAttribute('aria-expanded',String(open))});d.addEventListener('keydown',e=>{if(e.key==='Escape'){d.classList.remove('nk-open');b.setAttribute('aria-expanded','false');b.focus()}})});document.addEventListener('click',e=>{if(!e.target.closest('.nk-dropdown'))document.querySelectorAll('.nk-dropdown').forEach(d=>{d.classList.remove('nk-open');d.querySelector('button')?.setAttribute('aria-expanded','false')})});})();

(() => {
  if (location.protocol === 'file:' || location.hostname.endsWith('.github.io')) return;
  const links = document.querySelectorAll('.student-main-nav a[href="notifications.html"]');
  if (!links.length) return;
  links.forEach(link => {
    const badge = document.createElement('span');
    badge.className = 'student-unread-badge'; badge.dataset.studentUnread = ''; badge.hidden = true;
    badge.setAttribute('aria-label', '未读消息'); link.append(badge);
  });
  function display(count) {
    if (!Number.isInteger(count) || count < 0) return;
    document.querySelectorAll('[data-student-unread]').forEach(badge => {
      badge.textContent = count > 99 ? '99+' : String(count); badge.hidden = !count;
      badge.setAttribute('aria-label', count + ' 条未读消息');
    });
    const profileCount = document.querySelector('#profileUnread');
    if (profileCount) profileCount.textContent = count ? count + ' 条未读' : '全部已读';
  }
  async function refresh() {
    try { const response = await fetch('/api/student/notifications/unread-count', { cache: 'no-store' }); if (response.ok) display((await response.json()).unreadCount); } catch { /* Keep navigation usable when offline. */ }
  }
  window.addEventListener('student-notifications-changed', event => {
    if (Number.isInteger(event.detail?.unreadCount)) display(event.detail.unreadCount); else refresh();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  refresh();
})();
