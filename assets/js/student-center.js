(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const page = location.pathname.split('/').pop();
  const deskDesign = document.body.classList.contains('student-center-page');
  if (deskDesign) {
    const toggle = $('#centerNavToggle');
    const navigation = $('#student-navigation');
    const phone = window.matchMedia('(max-width: 760px)');
    function closeNavigation() {
      document.body.classList.remove('center-nav-open');
      toggle?.setAttribute('aria-expanded', 'false');
      navigation?.querySelectorAll('.nk-dropdown').forEach((dropdown) => {
        dropdown.classList.remove('nk-open');
        dropdown.querySelector('button')?.setAttribute('aria-expanded', 'false');
      });
    }
    if (toggle && navigation) {
      toggle.addEventListener('click', () => {
        const open = !document.body.classList.contains('center-nav-open');
        closeNavigation();
        document.body.classList.toggle('center-nav-open', open);
        toggle.setAttribute('aria-expanded', String(open));
      });
      navigation.addEventListener('click', (event) => {
        if (phone.matches && event.target.closest('a')) closeNavigation();
      });
      document.addEventListener('click', (event) => {
        if (phone.matches && !event.target.closest('.nk-header')) closeNavigation();
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && document.body.classList.contains('center-nav-open')) {
          closeNavigation();
          toggle.focus();
        }
      });
    }
    const account = $('.account-sheet');
    const grid = $('.desk-grid');
    const desktopPosition = document.createComment('Desktop account position');
    if (account && grid) account.before(desktopPosition);
    function updatePhoneLayout() {
      closeNavigation();
      // Move the existing form so reading and keyboard order match the phone layout.
      if (account && grid) {
        if (phone.matches) grid.prepend(account);
        else desktopPosition.after(account);
      }
    }
    phone.addEventListener('change', updatePhoneLayout);
    updatePhoneLayout();
    document.body.classList.add('center-mobile-ready');
  }
  const iconPaths = {
    book: [
      'M3 4h6a4 4 0 0 1 3 1.3A4 4 0 0 1 15 4h6v15h-6a4 4 0 0 0-3 1.3A4 4 0 0 0 9 19H3z',
      'M12 5.3v15',
    ],
    mail: ['M4 5h16v14H4z', 'm4 6 8 7 8-7'],
    task: ['M5 4h14v17H5z', 'M9 3h6v4H9zM9 12h6m-6 4h4'],
    result: ['M5 20V10m7 10V4m7 16v-7M3 20h18'],
    system: ['M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4'],
    arrow: ['M5 12h14m-6-6 6 6-6 6'],
  };
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [key, value] of Object.entries({
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      class: 'desk-icon',
    }))
      svg.setAttribute(key, value);
    for (const d of iconPaths[name] || iconPaths.book) {
      const path = document.createElementNS(svg.namespaceURI, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
    return svg;
  }
  const dayKey = (date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(date);
  function dateLabel(value) {
    const key = String(value || '').slice(0, 10);
    if (key === dayKey(new Date())) return '今天';
    if (key === dayKey(new Date(Date.now() - 86400000))) return '昨天';
    return /^\d{4}-\d{2}-\d{2}$/.test(key)
      ? Number(key.slice(5, 7)) + '月' + Number(key.slice(8, 10)) + '日'
      : '更早的记录';
  }
  function dateHeading(value) {
    const heading = node('div', undefined, 'desk-date-heading');
    heading.append(
      node('span', dateLabel(value)),
      node('small', String(value).slice(0, 10).replaceAll('-', '.')),
    );
    return heading;
  }
  const node = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  const timestamp = (value) => (value ? String(value).slice(0, 16).replace('T', ' ') : '—');
  if ($('#centerDate'))
    $('#centerDate').textContent = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      month: 'long',
      day: 'numeric',
      weekday: 'long',
    }).format(new Date());
  function showError(error) {
    let box = $('#centerStatus');
    if (!box) {
      box = node('div', undefined, 'center-status');
      box.id = 'centerStatus';
      box.setAttribute('role', 'alert');
      $('main').prepend(box);
    }
    box.hidden = false;
    box.replaceChildren(node('span', error.message || '暂时无法连接，请稍后重试。'));
    if (error.status === 401) {
      const link = node('a', ' 重新登录');
      link.href = '/api/auth/login?role=student&next=' + encodeURIComponent('/' + page);
      box.append(link);
    }
  }
  function clearError() {
    if ($('#centerStatus')) $('#centerStatus').hidden = true;
  }
  async function api(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch('/api/student/' + path, {
        credentials: 'same-origin',
        cache: 'no-store',
        ...options,
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', ...options.headers },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(
          response.status === 401
            ? '登录已失效，请重新登录后查看。'
            : data.error || '操作暂未完成，请重试。',
        );
        error.status = response.status;
        throw error;
      }
      return data;
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('连接超时，请稍后重试。');
      if (error instanceof TypeError) throw new Error('网络连接失败，请检查网络后重试。');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
  const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body) });
  function empty(target, text, retry) {
    const box = node('div', text, 'center-empty');
    if (deskDesign && !retry)
      box.prepend(icon(page === 'notifications.html' ? 'mail' : 'book'), node('br'));
    if (!retry && text.startsWith('正在')) box.classList.add('center-loading');
    if (retry) {
      const button = node('button', '重新加载', 'nk-btn outline');
      button.type = 'button';
      button.addEventListener('click', retry);
      box.append(node('br'), button);
    }
    target.replaceChildren(box);
  }
  function updateBadge(count) {
    document.querySelectorAll('[data-student-unread]').forEach((badge) => {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = count === 0;
    });
    if ($('#profileUnread'))
      $('#profileUnread').textContent = count ? count + ' 条未读' : '全部已读';
    const mailLink = document.querySelector('.desk-mail-link');
    if (mailLink) {
      mailLink.dataset.unread = count ? (count > 99 ? '99+' : String(count)) : '';
      mailLink.setAttribute('aria-label', '消息中心，' + (count ? count + ' 条未读' : '全部已读'));
    }
    window.dispatchEvent(
      new CustomEvent('student-notifications-changed', { detail: { unreadCount: count } }),
    );
  }
  if (page === 'profile.html') {
    let revision = 0,
      locked = false,
      historyPage = 1,
      historySequence = 0,
      saving = false;
    function fillProfile(data) {
      const info = data.profile;
      revision = info.revision;
      locked = data.academicLocked;
      $('#profileName').textContent = info.name;
      $('#profileAvatar').textContent = Array.from(info.name || '我')[0];
      $('#profileIdentity').textContent = info.studyStage
        ? info.studyStage + ' · 安全学习档案'
        : '飞书身份已同步';
      if (deskDesign) {
        const hour = Number(
          new Intl.DateTimeFormat('en-GB', {
            hour: '2-digit',
            hourCycle: 'h23',
            timeZone: 'Asia/Shanghai',
          }).format(new Date()),
        );
        $('#profileGreeting').textContent =
          hour < 12 ? '上午好，' : hour < 18 ? '下午好，' : '晚上好，';
        $('#profileCardName').textContent = info.name;
        $('#profileNumberSummary').textContent = info.studentNumber
          ? '学号 ' + info.studentNumber
          : '尚未填写学号';
      }
      $('#profileDisplayName').value = info.name;
      $('#profileGender').value = info.gender;
      $('#profileNumber').value = info.studentNumber;
      $('#profileSave').disabled = saving;
      if (data.stats) {
        const stats = data.stats;
        $('#statQuiz').textContent = stats.quizCount;
        $('#statAverage').textContent = stats.averageScore === null ? '—' : stats.averageScore;
        $('#statBest').textContent = deskDesign
          ? stats.bestScore === null
            ? '暂无成绩'
            : '最高 ' + stats.bestScore
          : '最高成绩 ' + (stats.bestScore === null ? '—' : stats.bestScore + ' 分');
        $('#statScenarios').textContent = stats.scenarioCount;
        $('#profileTaskSummary').textContent = stats.taskCount
          ? `当前有 ${stats.taskCount} 项学习任务，已达标 ${stats.passedTasks} 项。`
          : '暂未匹配到指定任务，可以先参加日常答题或情景训练。';
        if (deskDesign) {
          const pending = Math.max(0, stats.taskCount - stats.passedTasks);
          const progress = stats.taskCount
            ? Math.round((stats.passedTasks / stats.taskCount) * 100)
            : 0;
          $('#profileLead').textContent =
            stats.quizCount || stats.scenarioCount
              ? `已完成 ${stats.quizCount} 次答题、${stats.scenarioCount} 次情景训练。最近的记录就在下面。`
              : '还没有学习记录，从一次日常答题开始吧。';
          $('#profileTaskHeading').textContent = pending
            ? `还有 ${pending} 项学习待完成`
            : stats.taskCount
              ? '当前学习任务已达标'
              : '从一次安全学习开始';
          $('#taskCompletionText').textContent = stats.taskCount
            ? `${stats.passedTasks}/${stats.taskCount}`
            : '—';
          $('#taskProgress').setAttribute('aria-valuenow', String(progress));
          $('#taskProgressArc').style.strokeDashoffset = String(100 - progress);
          const link = $('#continueLearning');
          link.href = pending ? 'tasks.html' : 'quiz.html';
          link.textContent = pending ? '继续完成任务' : '开始日常答题';
        }
      }
    }
    async function loadProfile() {
      try {
        fillProfile(await api('profile'));
        clearError();
      } catch (error) {
        showError(error);
        $('#profileName').textContent = '同学';
        $('#profileLead').textContent = '资料暂时未能读取，请稍后重试。';
        const retry = node('button', '重新载入', 'nk-btn outline');
        retry.type = 'button';
        retry.addEventListener('click', loadProfile);
        $('#centerStatus').append(retry);
        $('#profileSave').disabled = true;
      }
    }
    $('#profileForm').addEventListener('submit', async (event) => {
      event.preventDefault();
      if (saving) return;
      saving = true;
      const button = $('#profileSave'),
        status = $('#profileSaveStatus');
      button.disabled = true;
      $('#profileForm').setAttribute('aria-busy', 'true');
      document.querySelectorAll('#profileForm input, #profileForm select').forEach((input) => {
        input.disabled = true;
      });
      status.className = 'center-help';
      status.textContent = '正在保存…';
      try {
        const saved = await api('profile', {
          method: 'PATCH',
          body: JSON.stringify({
            revision,
            gender: $('#profileGender').value,
            studentNumber: $('#profileNumber').value,
          }),
        });
        fillProfile(saved);
        status.textContent = deskDesign ? '已保存。' : '资料已保存，刷新页面或更换设备后仍可查看。';
        status.classList.add('center-success');
        clearError();
        await loadProfile();
        window.dispatchEvent(new CustomEvent('student-notifications-changed'));
      } catch (error) {
        status.textContent = error.message;
        status.classList.add('center-error');
        if (error.status === 409) {
          const reload = node('button', '刷新最新资料', 'nk-btn outline');
          reload.type = 'button';
          reload.addEventListener('click', async () => {
            await loadProfile();
            status.textContent = '';
          });
          status.append(node('br'), reload);
        }
        if (error.status === 401) showError(error);
      } finally {
        saving = false;
        button.disabled = false;
        $('#profileForm').setAttribute('aria-busy', 'false');
        document.querySelectorAll('#profileForm input, #profileForm select').forEach((input) => {
          input.disabled = false;
        });
      }
    });
    async function loadHistory() {
      const sequence = ++historySequence;
      $('#historyPrev').disabled = $('#historyNext').disabled = true;
      empty($('#historyList'), '正在载入学习记录…');
      try {
        const data = await api(`history?page=${historyPage}&type=${$('#historyType').value}`);
        if (sequence !== historySequence) return;
        $('#historyList').replaceChildren();
        if (!data.items.length)
          empty(
            $('#historyList'),
            '还没有这类学习记录。完成安全答题或情景训练后，会自动保存在这里。',
          );
        let lastDate = '';
        for (const item of data.items) {
          if (deskDesign && lastDate !== item.completedAt.slice(0, 10)) {
            $('#historyList').append(dateHeading(item.completedAt));
            lastDate = item.completedAt.slice(0, 10);
          }
          const entry = node('article', undefined, 'center-record'),
            content = node('div');
          entry.dataset.recordType = item.type;
          content.append(
            node('span', item.type === 'quiz' ? '安全答题' : '情景训练', 'nk-pill'),
            node('h3', item.title),
          );
          const time = node('time', timestamp(item.completedAt));
          content.append(time);
          if (item.type === 'quiz')
            content.append(node('p', `答对 ${item.correctCount} / ${item.totalQuestions} 题`));
          else
            content.append(
              node(
                'p',
                '训练身份：' +
                  ({ experiencer: '体验者', helper: '帮助者', observer: '观察者' }[item.role] ||
                    '情景学习'),
              ),
            );
          const result = node(
            'div',
            item.type === 'quiz' ? String(item.score) : '已完成',
            'center-record-score',
          );
          if (item.type === 'quiz') result.append(node('small', ' 分'));
          if (deskDesign) {
            const marker = node('span', undefined, 'record-mark');
            marker.append(icon(item.type === 'quiz' ? 'book' : 'result'));
            entry.append(marker);
          }
          entry.append(content, result);
          $('#historyList').append(entry);
        }
        $('#historyPage').textContent =
          `第 ${data.page} / ${Math.max(1, Math.ceil(data.total / data.pageSize))} 页 · 共 ${data.total} 条`;
        $('#historyPrev').disabled = historyPage <= 1;
        $('#historyNext').disabled = historyPage * data.pageSize >= data.total;
      } catch (error) {
        if (sequence === historySequence) {
          empty($('#historyList'), error.message, loadHistory);
          showError(error);
        }
      }
    }
    $('#historyType').addEventListener('change', () => {
      historyPage = 1;
      loadHistory();
    });
    $('#historyPrev').addEventListener('click', () => {
      historyPage--;
      loadHistory();
    });
    $('#historyNext').addEventListener('click', () => {
      historyPage++;
      loadHistory();
    });
    $('#profileLogout').addEventListener('click', async () => {
      $('#profileLogout').disabled = true;
      try {
        const response = await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'same-origin',
        });
        if (!response.ok) throw new Error('退出未完成，请重试。');
        location.assign('/index.html');
      } catch (error) {
        showError(error);
        $('#profileLogout').disabled = false;
      }
    });
    loadProfile();
    loadHistory();
    api('notifications/unread-count')
      .then((data) => updateBadge(data.unreadCount))
      .catch(() => {});
  }
  if (page === 'notifications.html') {
    let currentPage = 1,
      kind = 'all',
      sequence = 0,
      snapshotId = 0,
      mutating = false;
    const expandedMessages = new Set();
    let firstMessageOpened = false;
    function updateExpandControl() {
      const cards = [...document.querySelectorAll('#messageList details.center-message')];
      const expanded = cards.length > 0 && cards.every((card) => card.open);
      $('#messageExpandAll').disabled = cards.length === 0;
      $('#messageExpandAll').setAttribute('aria-pressed', String(expanded));
      $('#messageExpandLabel').textContent = expanded ? '收起本页' : '展开本页';
    }
    $('#messageExpandAll').addEventListener('click', () => {
      const cards = [...document.querySelectorAll('#messageList details.center-message')];
      const expanded = cards.some((card) => !card.open);
      for (const card of cards) {
        card.open = expanded;
        const id = Number(card.dataset.messageId);
        if (expanded) expandedMessages.add(id);
        else expandedMessages.delete(id);
      }
      updateExpandControl();
    });
    async function loadMessages() {
      const current = ++sequence;
      $('#messagePrev').disabled =
        $('#messageNext').disabled =
        $('#messageReadAll').disabled =
          true;
      $('#messageExpandAll').disabled = true;
      $('#messageList').setAttribute('aria-busy', 'true');
      empty($('#messageList'), '正在载入消息…');
      try {
        const state = $('#messageOnlyUnread').checked ? 'unread' : 'all';
        const data = await api(`notifications?page=${currentPage}&kind=${kind}&state=${state}`);
        if (current !== sequence) return;
        const lastPage = Math.max(1, Math.ceil(data.total / data.pageSize));
        if (currentPage > lastPage) {
          currentPage = lastPage;
          return loadMessages();
        }
        snapshotId = data.snapshotId;
        for (const badge of document.querySelectorAll('[data-message-count]')) {
          const count = data.categoryCounts?.[badge.dataset.messageCount];
          badge.textContent = Number.isSafeInteger(count)
            ? count > 99
              ? '99+'
              : String(count)
            : '—';
          badge.setAttribute(
            'aria-label',
            Number.isSafeInteger(count) ? `${count} 条消息` : '消息数量',
          );
        }
        $('#messageSyncStatus').textContent =
          '更新于 ' +
          new Intl.DateTimeFormat('zh-CN', {
            timeZone: 'Asia/Shanghai',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
          }).format(new Date());
        $('#messageUnread').textContent = data.unreadCount
          ? data.unreadCount + ' 未读'
          : '全部已读';
        if (deskDesign) {
          $('#inboxTitle').textContent = {
            all: '全部消息',
            task: '学习任务',
            result: '学习成果',
            system: '系统提醒',
          }[kind];
          $('#inboxTotal').textContent = data.total + ' 条';
          $('#messageRailSummary').textContent = data.unreadCount
            ? `还有 ${data.unreadCount} 条未读`
            : '消息都看过了';
        }
        updateBadge(data.unreadCount);
        $('#messageList').replaceChildren();
        if (!data.items.length)
          empty(
            $('#messageList'),
            state === 'unread'
              ? '没有未读消息，学习动态都已查看。'
              : '暂无这类消息。有新的学习动态时，会显示在这里。',
          );
        let lastDate = '';
        for (const item of data.items) {
          if (deskDesign && lastDate !== item.createdAt.slice(0, 10)) {
            $('#messageList').append(dateHeading(item.createdAt));
            lastDate = item.createdAt.slice(0, 10);
          }
          const card = node(deskDesign ? 'details' : 'article', undefined, 'center-message'),
            messageIcon = node(
              'span',
              deskDesign ? undefined : { task: '待', result: '✓', system: '信' }[item.kind] || '信',
              'center-message-icon',
            );
          messageIcon.setAttribute('aria-hidden', 'true');
          card.dataset.messageId = String(item.id);
          card.dataset.kind = item.kind;
          card.dataset.read = String(Boolean(item.readAt));
          const content = node('div'),
            header = node('div', undefined, 'center-message-header'),
            title = node('h2', item.title);
          if (!item.readAt) {
            const dot = node('span', undefined, 'center-unread-dot');
            dot.setAttribute('aria-label', '未读');
            title.prepend(dot);
          }
          header.append(title, node('time', timestamp(item.createdAt)));
          const actions = node('div', undefined, 'center-message-meta');
          if (/^\/(?:tasks|profile|scenarios)\.html(?:#[a-zA-Z]+)?$/.test(item.link)) {
            const link = node(
              'a',
              item.kind === 'task'
                ? '查看任务'
                : item.kind === 'result'
                  ? '查看学习记录'
                  : '前往查看',
              'nk-btn alt',
            );
            link.href = item.link;
            link.addEventListener('click', async (event) => {
              if (item.readAt || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
                return;
              event.preventDefault();
              try {
                await post(`notifications/${item.id}/read`, {});
                location.assign(item.link);
              } catch (error) {
                showError(error);
              }
            });
            actions.append(link);
          }
          if (!item.readAt) {
            const readButton = node('button', '标记已读', 'nk-btn outline');
            readButton.type = 'button';
            readButton.addEventListener('click', async () => {
              readButton.disabled = true;
              try {
                await post(`notifications/${item.id}/read`, {});
                await loadMessages();
              } catch (error) {
                readButton.disabled = false;
                showError(error);
              }
            });
            actions.append(readButton);
          }
          actions.append(node('span', item.readAt ? '已读' : '未读', 'center-read-label'));
          if (deskDesign) {
            const summary = node('summary', undefined, 'message-summary'),
              subject = node('div'),
              trailing = node('div');
            messageIcon.append(icon(item.kind));
            title.className = 'message-subject';
            subject.append(title, node('div', item.body, 'message-preview'));
            trailing.append(
              node('time', item.createdAt.slice(11, 16)),
              node('span', '›', 'message-chevron'),
            );
            summary.append(messageIcon, subject, trailing);
            content.className = 'message-expanded';
            content.append(node('p', item.body), actions);
            if (!firstMessageOpened) {
              expandedMessages.add(item.id);
              firstMessageOpened = true;
            }
            card.open = expandedMessages.has(item.id);
            card.addEventListener('toggle', () => {
              if (card.open) expandedMessages.add(item.id);
              else expandedMessages.delete(item.id);
              updateExpandControl();
            });
            card.append(summary, content);
          } else {
            content.append(header, node('p', item.body), actions);
            card.append(messageIcon, content);
          }
          $('#messageList').append(card);
        }
        $('#messagePage').textContent = `第 ${data.page} / ${lastPage} 页 · 共 ${data.total} 条`;
        $('#messagePrev').disabled = currentPage <= 1;
        $('#messageNext').disabled = currentPage >= lastPage;
        $('#messageReadAll').disabled = data.unreadCount === 0 || mutating;
        updateExpandControl();
        clearError();
      } catch (error) {
        if (current === sequence) {
          empty($('#messageList'), error.message, loadMessages);
          showError(error);
        }
      } finally {
        if (current === sequence) $('#messageList').setAttribute('aria-busy', 'false');
      }
    }
    document.querySelectorAll('[data-message-kind]').forEach((button) =>
      button.addEventListener('click', () => {
        kind = button.dataset.messageKind;
        currentPage = 1;
        document
          .querySelectorAll('[data-message-kind]')
          .forEach((tab) => tab.setAttribute('aria-pressed', String(tab === button)));
        loadMessages();
      }),
    );
    $('#messageOnlyUnread').addEventListener('change', () => {
      currentPage = 1;
      loadMessages();
    });
    $('#messageRefresh').addEventListener('click', loadMessages);
    $('#messagePrev').addEventListener('click', () => {
      currentPage--;
      loadMessages();
    });
    $('#messageNext').addEventListener('click', () => {
      currentPage++;
      loadMessages();
    });
    $('#messageReadAll').addEventListener('click', async () => {
      if (mutating) return;
      mutating = true;
      $('#messageReadAll').disabled = true;
      try {
        await post('notifications/read-all', { snapshotId });
        await loadMessages();
      } catch (error) {
        showError(error);
      } finally {
        mutating = false;
        $('#messageReadAll').disabled = $('#messageUnread').textContent === '全部已读';
      }
    });
    loadMessages();
  }
})();
