(function () {
  "use strict";

  const root = document.getElementById("scenarioStudioRoot");
  if (!root || !window.NKScenarioScripts) return;

  const Scripts = window.NKScenarioScripts;
  const ROLE_META = {
    experiencer: {
      key: "experiencer",
      name: "体验者",
      tagline: "自己遇上了",
      desc: "事情正好发生在你手头，先看清眼前状况，再决定下一步怎么处理。"
    },
    helper: {
      key: "helper",
      name: "帮助者",
      tagline: "劝住身边人",
      desc: "室友或同伴正在犯糊涂，怎么开口他才不逆反、怎么陪他把隐患收干净。"
    },
    observer: {
      key: "observer",
      name: "观察者",
      tagline: "事后看全貌",
      desc: "翻看整件事的前后经过，找出最早露头的危险细节和最省力的打断时机。"
    }
  };

  const TYPE_ORDER = ["全部", "消防安全", "反诈骗", "网络安全", "实验室安全", "交通安全", "治安安全"];

  const state = {
    userKey: "guest",
    dataSource: "loading",
    cases: [],
    scriptsById: {},
    view: "hall", // hall | briefing | stage | ending
    filterType: "全部",
    searchQuery: "",
    onlyUnfinished: false,
    timedModeEnabled: true,
    store: {
      collectedEndings: {}, // { [caseId]: { experiencer: [], helper: [], observer: [] } }
      runLogs: {},
      drafts: {}, // { [caseId]: { [role]: { ... } } }
      settings: { timedModeEnabled: true }
    },
    activeCaseId: "",
    activeRole: "experiencer",
    run: null,
    endingSummary: null,
    modalLogCaseId: "",
    modalRunIndex: 0
  };

  let revealTimer = null;
  let clockInterval = null;
  let lastRenderedView = "";

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  }

  function showStudioToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(showStudioToast._timer);
    showStudioToast._timer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function storageKey() {
    return "nsg_scenario_studio_v2:" + state.userKey;
  }

  function loadLocalStore() {
    try {
      const raw = localStorage.getItem(storageKey());
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        state.store.collectedEndings = parsed.collectedEndings || {};
        state.store.runLogs = parsed.runLogs || {};
        state.store.drafts = parsed.drafts || {};
        state.store.settings = parsed.settings || { timedModeEnabled: true };
        if (typeof state.store.settings.timedModeEnabled === "boolean") {
          state.timedModeEnabled = state.store.settings.timedModeEnabled;
        }
      }
    } catch {
      // Ignore malformed local storage
    }
  }

  function saveLocalStore() {
    try {
      state.store.settings = { timedModeEnabled: state.timedModeEnabled };
      localStorage.setItem(storageKey(), JSON.stringify(state.store));
    } catch {
      // Ignore storage quota errors
    }
  }

  function ensureCaseEndingsBucket(caseId) {
    if (!state.store.collectedEndings[caseId] || typeof state.store.collectedEndings[caseId] !== "object") {
      state.store.collectedEndings[caseId] = { experiencer: [], helper: [], observer: [] };
    }
    for (const r of ["experiencer", "helper", "observer"]) {
      if (!Array.isArray(state.store.collectedEndings[caseId][r])) {
        state.store.collectedEndings[caseId][r] = [];
      }
    }
    return state.store.collectedEndings[caseId];
  }

  function recordCollectedEnding(caseId, role, endingKey) {
    if (!caseId || !role || !endingKey) return;
    const bucket = ensureCaseEndingsBucket(caseId);
    if (!bucket[role].includes(endingKey)) {
      bucket[role].push(endingKey);
    }
  }

  function demoPriority(item) {
    if (item.id === "fire-dorm-electric-001" || item.campusScene === "宿舍用电") return 0;
    if (item.id === "fire-lab-electrical-smoke-002") return 1;
    if (item.id === "fire-evacuation-blocked-003") return 2;
    if (item.safetyType === "消防安全") return 3;
    return 4;
  }

  function isStaticHosting() {
    return location.protocol === "file:" || location.hostname.endsWith(".github.io");
  }

  async function initData() {
    if (!isStaticHosting()) {
      try {
        const meRes = await fetch("/api/auth/me", { cache: "no-store" });
        if (meRes.ok) {
          const meData = await meRes.json();
          if (meData?.user?.feishuUserId) {
            state.userKey = meData.user.feishuUserId;
          }
        }
      } catch {
        // Fallback to guest namespace
      }
    }

    loadLocalStore();

    let loadedCases = [];
    let fromServer = false;
    if (!isStaticHosting()) {
      try {
        const res = await fetch("/api/cases?status=approved", { cache: "no-store" });
        if (res.ok) {
          const payload = await res.json();
          const items = Array.isArray(payload?.cases) ? payload.cases : Array.isArray(payload) ? payload : [];
          const approved = items.filter((item) => (item.reviewStatus || "approved") === "approved");
          if (approved.length) {
            loadedCases = approved;
            fromServer = true;
          }
        }
      } catch {
        // Fallback below
      }
    }

    if (!loadedCases.length) {
      try {
        const fallbackRes = await fetch("data/safety-cases.json", { cache: "no-store" });
        if (fallbackRes.ok) {
          const fallbackData = await fallbackRes.json();
          loadedCases = (fallbackData.cases || []).filter((item) => item.reviewStatus === "approved");
          state.dataSource = isStaticHosting() ? "static" : "fallback";
        }
      } catch {
        loadedCases = [];
      }
    } else {
      state.dataSource = "server";
    }

    if (!fromServer && !loadedCases.length) {
      state.dataSource = "empty";
    }

    const deduped = new Map();
    for (const item of loadedCases) {
      const key = item.id || `${item.safetyType || ""}::${item.campusScene || ""}::${item.title || ""}`;
      if (!deduped.has(key)) deduped.set(key, item);
    }

    state.cases = [...deduped.values()].sort((a, b) => demoPriority(a) - demoPriority(b));
    state.scriptsById = {};
    for (const item of state.cases) {
      const script = Scripts.getScriptForCase(item);
      state.scriptsById[script.id] = script;
    }

    if (!isStaticHosting()) {
      try {
        const progRes = await fetch("/api/learning/progress", { cache: "no-store" });
        if (progRes.ok) {
          const progData = await progRes.json();
          const records = Array.isArray(progData?.records) ? progData.records : [];
          for (const rec of records) {
            if (rec.caseId && rec.role && rec.endingKey) {
              recordCollectedEnding(rec.caseId, rec.role, rec.endingKey);
            }
          }
          saveLocalStore();
        }
      } catch {
        // Silent downgrade
      }
    }
  }

  function countPossibleEndings(script) {
    if (!script) return 0;
    return ["experiencer", "helper", "observer"].reduce((sum, r) => {
      const endings = script.roles?.[r]?.endings || {};
      return sum + Object.keys(endings).length;
    }, 0);
  }

  function countRoleCollected(caseId, role, script) {
    const valid = script?.roles?.[role]?.endings || {};
    const unlocked = state.store.collectedEndings[caseId]?.[role] || [];
    return unlocked.filter((k) => Boolean(valid[k])).length;
  }

  function countCaseCollected(caseId, script) {
    return ["experiencer", "helper", "observer"].reduce((sum, r) => sum + countRoleCollected(caseId, r, script), 0);
  }

  function isRoleCompleted(caseId, role, script) {
    return countRoleCollected(caseId, role, script) > 0;
  }

  function isCaseCompleted(caseId, script) {
    return isRoleCompleted(caseId, "experiencer", script)
      || isRoleCompleted(caseId, "helper", script)
      || isRoleCompleted(caseId, "observer", script);
  }

  function isCaseAllRolesCompleted(caseId, script) {
    return isRoleCompleted(caseId, "experiencer", script)
      && isRoleCompleted(caseId, "helper", script)
      && isRoleCompleted(caseId, "observer", script);
  }

  function hasCaseSGrade(caseId, script) {
    return ["experiencer", "helper", "observer"].some((r) => {
      const valid = script?.roles?.[r]?.endings || {};
      const unlocked = state.store.collectedEndings[caseId]?.[r] || [];
      return unlocked.some((k) => valid[k]?.grade === "S");
    });
  }

  function computeGlobalStats() {
    const totalCases = state.cases.length;
    let clearedCases = 0;
    let allRoleCases = 0;
    let sGradeCases = 0;
    let collectedEndings = 0;
    let totalEndings = 0;

    for (const c of state.cases) {
      const script = state.scriptsById[c.id];
      totalEndings += countPossibleEndings(script);
      collectedEndings += countCaseCollected(c.id, script);
      if (isCaseCompleted(c.id, script)) clearedCases += 1;
      if (isCaseAllRolesCompleted(c.id, script)) allRoleCases += 1;
      if (hasCaseSGrade(c.id, script)) sGradeCases += 1;
    }
    return { totalCases, clearedCases, allRoleCases, sGradeCases, collectedEndings, totalEndings };
  }

  function clearTimers() {
    if (revealTimer) {
      clearTimeout(revealTimer);
      revealTimer = null;
    }
    if (clockInterval) {
      clearInterval(clockInterval);
      clockInterval = null;
    }
  }

  function formatSeconds(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  function clampMeter(val) {
    return Math.max(0, Math.min(100, Math.round(val)));
  }

  function getChoiceOrder(run, nodeId, count) {
    if (!run.choiceOrders || typeof run.choiceOrders !== "object") {
      run.choiceOrders = {};
    }
    const existing = run.choiceOrders[nodeId];
    if (
      Array.isArray(existing) &&
      existing.length === count &&
      existing.every((v) => Number.isInteger(v) && v >= 0 && v < count)
    ) {
      return existing;
    }
    const indices = Array.from({ length: count }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }
    run.choiceOrders[nodeId] = indices;
    return indices;
  }

  function coverStyle(script) {
    if (script.coverUrl) {
      return `background-image: linear-gradient(180deg, rgba(16,24,40,.08) 0%, rgba(16,24,40,.62) 100%), url('${escapeHtml(script.coverUrl)}')`;
    }
    const palette = {
      "消防安全": "linear-gradient(135deg, #4b1d1d 0%, #8f2d2d 100%)",
      "反诈骗": "linear-gradient(135deg, #1b2f4b 0%, #2d5584 100%)",
      "网络安全": "linear-gradient(135deg, #172743 0%, #37417a 100%)",
      "实验室安全": "linear-gradient(135deg, #163b38 0%, #246862 100%)",
      "交通安全": "linear-gradient(135deg, #3c2f19 0%, #6d5324 100%)",
      "治安安全": "linear-gradient(135deg, #2b213f 0%, #523b72 100%)"
    }[script.safetyType] || "linear-gradient(135deg, #273449 0%, #445878 100%)";
    return `background: ${palette}`;
  }

  function renderHall() {
    clearTimers();
    const stats = computeGlobalStats();
    const typesPresent = new Set(state.cases.map((c) => c.safetyType));
    const filters = TYPE_ORDER.filter((t) => t === "全部" || typesPresent.has(t));

    const query = state.searchQuery.trim().toLowerCase();
    const visibleCases = state.cases.filter((item) => {
      const script = state.scriptsById[item.id];
      if (state.filterType !== "全部" && item.safetyType !== state.filterType) return false;
      if (state.onlyUnfinished && isCaseCompleted(item.id, script)) return false;
      if (query) {
        const hay = [item.title, item.subtitle, item.safetyType, item.campusScene, item.hook].join(" ").toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const cardsHtml = visibleCases.length
      ? visibleCases.map((item, idx) => {
          const script = state.scriptsById[item.id];
          const possible = countPossibleEndings(script);
          const collected = countCaseCollected(item.id, script);
          const hasDraft = Boolean(
            state.store.drafts[item.id]?.experiencer ||
            state.store.drafts[item.id]?.helper ||
            state.store.drafts[item.id]?.observer
          );
          const logs = state.store.runLogs[item.id] || [];
          const cleared = isCaseCompleted(item.id, script);
          const allRoles = isCaseAllRolesCompleted(item.id, script);

          let statusBadge = `<span class="ss-badge is-idle">未开始</span>`;
          if (hasDraft) statusBadge = `<span class="ss-badge is-draft">有存档 · 可续练</span>`;
          else if (allRoles) statusBadge = `<span class="ss-badge is-s-grade">三视角全通 · ${collected}/${possible}</span>`;
          else if (cleared) statusBadge = `<span class="ss-badge is-done">已体验 · 结局 ${collected}/${possible}</span>`;

          const roleButtonsHtml = ["experiencer", "helper", "observer"].map((r) => {
            const done = isRoleCompleted(item.id, r, script);
            const hasRoleDraft = Boolean(state.store.drafts[item.id]?.[r]);
            const roleTotal = Object.keys(script.roles?.[r]?.endings || {}).length;
            const roleDone = countRoleCollected(item.id, r, script);
            const cls = done ? "is-done" : hasRoleDraft ? "is-draft" : "";
            const prefix = done ? "已通 · " : hasRoleDraft ? "继续 · " : "";
            return `
              <button type="button" class="ss-role-quick-btn ${cls}" data-action="quick-role" data-case-id="${escapeHtml(item.id)}" data-role="${r}" title="以「${escapeHtml(ROLE_META[r].name)}」开始（${escapeHtml(ROLE_META[r].tagline)}）">
                <span>${prefix}${escapeHtml(ROLE_META[r].name)}</span>
                <small>${roleDone}/${roleTotal}</small>
              </button>
            `;
          }).join("");

          return `
            <article class="ss-case-card" data-case-id="${escapeHtml(item.id)}">
              <div class="ss-case-cover" style="${coverStyle(script)}">
                <span class="ss-type-tag">${escapeHtml(script.safetyType)} · ${escapeHtml(script.campusScene)}</span>
                <span class="ss-case-num">${String(idx + 1).padStart(2, "0")}</span>
              </div>
              <div class="ss-case-body">
                <div class="ss-case-meta-row">
                  ${statusBadge}
                  <span class="ss-duration">约 ${escapeHtml(script.duration)}</span>
                </div>
                <h3 class="ss-case-title">${escapeHtml(script.title)}</h3>
                <p class="ss-case-sub">${escapeHtml(script.subtitle)}</p>
                <p class="ss-case-hook">${escapeHtml(script.hook)}</p>
                <div class="ss-case-roles" aria-label="快速切换角色开始">${roleButtonsHtml}</div>
                <div class="ss-case-actions">
                  <button type="button" class="ss-btn ss-btn-primary" data-action="open-briefing" data-case-id="${escapeHtml(item.id)}">${hasDraft ? "选视角 / 继续" : "查看详情 / 选视角"}</button>
                  ${logs.length ? `<button type="button" class="ss-btn ss-btn-ghost" data-action="open-logs" data-case-id="${escapeHtml(item.id)}">记录 (${logs.length})</button>` : ""}
                </div>
              </div>
            </article>
          `;
        }).join("")
      : `<div class="ss-empty-box"><strong>没有找到匹配的案例</strong><p>试试清空搜索词，或者切回“全部”安全分类。</p></div>`;

    root.innerHTML = `
      <div class="ss-hall">
        <div class="ss-stats-bar">
          <div class="ss-stats-copy">
            <span class="ss-kicker">案例库</span>
            <h2>选择案例开始训练</h2>
            <p>每个案例支持切换体验者、帮助者、观察者三种角度，点击下方对应按钮可直接进入。</p>
          </div>
          <div class="ss-stats-metrics">
            <div class="ss-stat-pill"><span>已体验案例</span><strong>${stats.clearedCases} / ${stats.totalCases}</strong></div>
            <div class="ss-stat-pill"><span>已解锁结局</span><strong>${stats.collectedEndings} / ${stats.totalEndings}</strong></div>
            <div class="ss-stat-pill"><span>三视角全通</span><strong>${stats.allRoleCases} 案</strong></div>
            <div class="ss-stat-pill"><span>稳妥处置 (S)</span><strong>${stats.sGradeCases} 案</strong></div>
          </div>
        </div>

        <div class="ss-filter-toolbar">
          <div class="ss-type-pills" role="tablist" aria-label="安全分类筛选">
            ${filters.map((type) => `<button type="button" class="ss-filter-pill ${state.filterType === type ? "active" : ""}" data-filter-type="${escapeHtml(type)}">${escapeHtml(type)}</button>`).join("")}
          </div>
          <div class="ss-filter-right">
            <label class="ss-checkbox-label" title="关键决策限时 20 秒作答（途中随时可以暂停）">
              <input type="checkbox" id="ssTimedModeSwitch" ${state.timedModeEnabled ? "checked" : ""}/> 关键节点限时 20 秒
            </label>
            <label class="ss-checkbox-label"><input type="checkbox" id="ssOnlyUnfinished" ${state.onlyUnfinished ? "checked" : ""}/> 仅看未体验</label>
            <input type="search" class="ss-search-input" id="ssCaseSearch" value="${escapeHtml(state.searchQuery)}" placeholder="搜索标题、地点或关键词…" aria-label="搜索案例"/>
          </div>
        </div>

        <div class="ss-case-grid">
          ${cardsHtml}
        </div>
      </div>
    `;

    root.querySelectorAll("[data-filter-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filterType = btn.dataset.filterType;
        renderHall();
      });
    });

    const searchInput = root.querySelector("#ssCaseSearch");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        state.searchQuery = searchInput.value;
        const pos = searchInput.selectionStart || state.searchQuery.length;
        renderHall();
        const restored = root.querySelector("#ssCaseSearch");
        if (restored) {
          restored.focus();
          restored.setSelectionRange(pos, pos);
        }
      });
    }

    root.querySelector("#ssTimedModeSwitch")?.addEventListener("change", (e) => {
      state.timedModeEnabled = e.target.checked;
      saveLocalStore();
      showStudioToast(state.timedModeEnabled ? "已开启关键节点 20 秒限时" : "已关闭限时倒计时");
    });

    root.querySelector("#ssOnlyUnfinished")?.addEventListener("change", (e) => {
      state.onlyUnfinished = e.target.checked;
      renderHall();
    });

    root.querySelectorAll("[data-action='quick-role']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const caseId = btn.dataset.caseId;
        const role = btn.dataset.role;
        if (state.store.drafts[caseId]?.[role]) {
          resumeDraft(caseId, role);
        } else {
          startNewRun(caseId, role);
        }
      });
    });

    root.querySelectorAll("[data-action='open-briefing']").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeCaseId = btn.dataset.caseId;
        state.view = "briefing";
        render();
      });
    });

    root.querySelectorAll("[data-action='open-logs']").forEach((btn) => {
      btn.addEventListener("click", () => openLogModal(btn.dataset.caseId));
    });
  }

  function renderBriefing() {
    clearTimers();
    const script = state.scriptsById[state.activeCaseId];
    if (!script) {
      state.view = "hall";
      renderHall();
      return;
    }

    const possible = countPossibleEndings(script);
    const collected = countCaseCollected(script.id, script);
    const drafts = state.store.drafts[script.id] || {};
    const activeDraft = drafts[state.activeRole];
    const logs = state.store.runLogs[script.id] || [];

    const roleCardsHtml = ["experiencer", "helper", "observer"].map((roleKey) => {
      const meta = ROLE_META[roleKey];
      const totalForRole = Object.keys(script.roles[roleKey]?.endings || {}).length;
      const doneForRole = countRoleCollected(script.id, roleKey, script);
      const isSelected = state.activeRole === roleKey;
      const hasDraft = Boolean(drafts[roleKey]);

      return `
        <button type="button" class="ss-role-card ${isSelected ? "selected" : ""}" data-select-role="${roleKey}">
          <div class="ss-role-card-head">
            <strong>${escapeHtml(meta.name)}</strong>
            <span class="ss-role-tag">${escapeHtml(meta.tagline)}</span>
          </div>
          <p>${escapeHtml(meta.desc)}</p>
          <div class="ss-role-card-foot">
            <span>已解结局 ${doneForRole}/${totalForRole}</span>
            ${hasDraft ? `<span class="ss-mini-draft">有未完进度</span>` : doneForRole > 0 ? `<span class="ss-mini-done">已体验</span>` : `<span>未开始</span>`}
          </div>
        </button>
      `;
    }).join("");

    root.innerHTML = `
      <div class="ss-briefing">
        <div class="ss-briefing-top">
          <button type="button" class="ss-btn ss-btn-ghost" id="ssBackHall">← 返回案例列表</button>
          <span class="ss-briefing-progress">本案全部结局进度：<strong>${collected} / ${possible}</strong></span>
        </div>

        <div class="ss-briefing-grid">
          <div class="ss-briefing-info">
            <div class="ss-briefing-cover" style="${coverStyle(script)}">
              <div class="ss-briefing-cover-copy">
                <span class="ss-type-tag">${escapeHtml(script.safetyType)} · ${escapeHtml(script.campusScene)}</span>
                <h2>${escapeHtml(script.title)}</h2>
                <p>${escapeHtml(script.subtitle)}</p>
              </div>
            </div>
            <div class="ss-briefing-facts">
              <div class="ss-fact-block">
                <span>事情经过概览</span>
                <p>${escapeHtml(script.hook)}</p>
              </div>
              <div class="ss-fact-meta">
                <div><small>参考来源</small><strong>${escapeHtml(script.sourceName)}</strong></div>
                <div><small>隐私处理</small><strong>${escapeHtml(script.desensitization)}</strong></div>
              </div>
              ${logs.length ? `<button type="button" class="ss-btn ss-btn-ghost" id="ssBriefingLogs">查看本案练习记录 (${logs.length})</button>` : ""}
            </div>
          </div>

          <div class="ss-briefing-roles">
            <h3>选一个视角开始</h3>
            <p class="ss-briefing-hint">三个视角的故事和查证方式各自独立，建议都走一遍。</p>
            <div class="ss-role-list">${roleCardsHtml}</div>
            ${state.activeRole !== "observer" ? `
              <label class="ss-timed-toggle">
                <input type="checkbox" id="ssTimedMode" ${state.timedModeEnabled ? "checked" : ""}/>
                <span>开启 20 秒限时作答（演练途中可随时点暂停思考）</span>
              </label>
            ` : `<div class="ss-observer-tip">观察者视角没有倒计时限制，重在辨别危险苗头、最佳打断时机和上报要写清的内容。</div>`}
            <div class="ss-briefing-cta">
              ${activeDraft ? `<button type="button" class="ss-btn ss-btn-primary" id="ssResumeRun">继续上次进度</button>` : ""}
              <button type="button" class="ss-btn ${activeDraft ? "ss-btn-secondary" : "ss-btn-primary"}" id="ssStartFreshRun">${activeDraft ? "重新开始本视角" : `以「${escapeHtml(ROLE_META[state.activeRole].name)}」进入场景`}</button>
            </div>
          </div>
        </div>
      </div>
    `;

    root.querySelector("#ssBackHall").addEventListener("click", () => {
      state.view = "hall";
      render();
    });

    root.querySelector("#ssBriefingLogs")?.addEventListener("click", () => openLogModal(script.id));

    root.querySelectorAll("[data-select-role]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeRole = btn.dataset.selectRole;
        renderBriefing();
      });
    });

    root.querySelector("#ssTimedMode")?.addEventListener("change", (e) => {
      state.timedModeEnabled = e.target.checked;
      saveLocalStore();
    });

    root.querySelector("#ssResumeRun")?.addEventListener("click", () => {
      resumeDraft(script.id, state.activeRole);
    });

    root.querySelector("#ssStartFreshRun")?.addEventListener("click", () => {
      startNewRun(script.id, state.activeRole);
    });
  }

  function startNewRun(caseId, role) {
    const script = state.scriptsById[caseId];
    const roleDef = script?.roles?.[role];
    if (!script || !roleDef) return;

    state.activeCaseId = caseId;
    state.activeRole = role;

    if (role === "observer") {
      state.run = {
        caseId,
        role,
        mode: "observer",
        act: 1,
        actTitle: roleDef.stage1ClueHunt.title,
        meter: roleDef.initialMeter || 0,
        elapsedSec: 0,
        isPaused: false,
        skipTyping: false,
        observerStage: 1,
        foundRedFlags: [],
        wrongPicks: [],
        stage1Feedback: null,
        selectedIntervention: "",
        stage2Feedback: null,
        selectedReportOpts: [],
        stage3Submitted: false,
        stage3Summary: null,
        choiceOrders: {},
        decisionTrail: [],
        runLog: [
          { type: "system", text: `以【观察者】视角打开《${script.title}》记录` }
        ]
      };
    } else {
      const startNode = roleDef.nodes[roleDef.start];
      state.run = {
        caseId,
        role,
        mode: "narrative",
        nodeId: roleDef.start,
        act: startNode?.act || 1,
        actTitle: startNode?.actTitle || "第一幕",
        meter: roleDef.initialMeter ?? 35,
        elapsedSec: 0,
        isPaused: false,
        skipTyping: false,
        revealedCount: 0,
        conversation: [],
        verifiedClues: [],
        intelOverrides: {},
        choiceOrders: {},
        forkSnapshots: [],
        decisionTrail: [],
        runLog: [
          { type: "system", text: `以【${ROLE_META[role].name}】视角进入《${script.title}》` }
        ],
        lastFeedback: "",
        lastFeedbackTone: "neutral",
        decisionRemaining: null,
        clueVerifyCount: 0,
        decisionCount: 0
      };
      enqueueNodeLines(state.run, startNode);
    }

    saveCurrentDraft();
    state.view = "stage";
    render();
  }

  function resumeDraft(caseId, role) {
    const draft = state.store.drafts[caseId]?.[role];
    if (!draft) {
      startNewRun(caseId, role);
      return;
    }
    state.activeCaseId = caseId;
    state.activeRole = role;
    state.run = JSON.parse(JSON.stringify(draft));
    state.run.isPaused = false;
    state.run.revealedCount = state.run.conversation ? state.run.conversation.length : 0;
    if (!Array.isArray(state.run.decisionTrail)) state.run.decisionTrail = [];
    if (!state.run.choiceOrders || typeof state.run.choiceOrders !== "object") state.run.choiceOrders = {};
    state.view = "stage";
    render();
  }

  function saveCurrentDraft() {
    if (!state.run) return;
    if (!state.store.drafts[state.run.caseId]) state.store.drafts[state.run.caseId] = {};
    state.store.drafts[state.run.caseId][state.run.role] = state.run;
    saveLocalStore();
  }

  function clearCurrentDraft(caseId, role) {
    if (state.store.drafts[caseId]) {
      delete state.store.drafts[caseId][role];
      saveLocalStore();
    }
  }

  function enqueueNodeLines(run, node) {
    if (!node) return;
    run.act = node.act || run.act;
    run.actTitle = node.actTitle || run.actTitle;
    const prevLen = run.conversation.length;
    const lines = Array.isArray(node.lines) ? node.lines : [];
    for (const line of lines) {
      run.conversation.push({
        speaker: line.speaker,
        text: line.text,
        kind: line.kind || "other"
      });
      run.runLog.push({
        type: "dialogue",
        speaker: line.speaker,
        text: line.text,
        kind: line.kind || "other"
      });
    }
    run.revealedCount = run.skipTyping ? run.conversation.length : Math.min(prevLen + 1, run.conversation.length);
    if (node.type === "decision" && node.timedSeconds && state.timedModeEnabled) {
      run.decisionRemaining = node.timedSeconds;
    } else {
      run.decisionRemaining = null;
    }
  }

  function meterPercentAndClass(roleDef, value) {
    const v = clampMeter(value);
    if (roleDef.meterTone === "risk") {
      const cls = v >= 65 ? "is-danger" : v >= 40 ? "is-warn" : "is-safe";
      return { v, cls };
    }
    if (roleDef.meterTone === "trust") {
      const cls = v >= 65 ? "is-safe" : v >= 35 ? "is-warn" : "is-danger";
      return { v, cls };
    }
    const cls = v >= 70 ? "is-safe" : v >= 40 ? "is-warn" : "is-neutral";
    return { v, cls };
  }

  function renderIntelColumn(script, roleDef, run) {
    const intel = roleDef.intelPanel || { title: "现场情况", badge: script.safetyType, actorName: "现场", actorRole: "", fields: [] };
    const verifiedSet = new Set(run.verifiedClues || []);
    const overrides = run.intelOverrides || {};

    const fieldsHtml = (intel.fields || []).map((f) => {
      const unlocked = !f.lockedUntilClue || verifiedSet.has(f.lockedUntilClue) || Object.prototype.hasOwnProperty.call(overrides, f.id);
      const val = Object.prototype.hasOwnProperty.call(overrides, f.id) ? overrides[f.id] : f.value;
      const tone = unlocked && f.lockedUntilClue ? "safe" : f.tone || "neutral";
      return `
        <div class="ss-intel-row ${unlocked ? "" : "is-locked"}">
          <span class="ss-intel-label">${escapeHtml(f.label)}</span>
          <strong class="ss-intel-val tone-${escapeHtml(tone)}">${escapeHtml(val)}</strong>
        </div>
      `;
    }).join("");

    return `
      <aside class="ss-intel-col" aria-label="现场情况栏">
        <div class="ss-intel-visual" style="${coverStyle(script)}">
          <div class="ss-intel-visual-badges">
            <span>${escapeHtml(ROLE_META[run.role].name)}</span>
            <span>${escapeHtml(intel.badge || script.safetyType)}</span>
          </div>
          <div class="ss-intel-actor">
            <strong>${escapeHtml(intel.actorName || script.title)}</strong>
            <small>${escapeHtml(intel.actorRole || script.campusScene)}</small>
          </div>
        </div>
        <div class="ss-intel-card">
          <div class="ss-intel-card-head">
            <h4>${escapeHtml(intel.title || "现场详情")}</h4>
            <span>${run.mode === "narrative" ? `已查看 ${(run.verifiedClues || []).length}/3` : `第 ${run.observerStage}/3 步`}</span>
          </div>
          <div class="ss-intel-list">
            ${fieldsHtml}
          </div>
        </div>
      </aside>
    `;
  }

  function renderNarrativeStage(script, roleDef, run) {
    const node = roleDef.nodes[run.nodeId];
    if (!node) return "";
    const allRevealed = run.revealedCount >= run.conversation.length;

    const bubblesHtml = run.conversation.slice(0, run.revealedCount).map((msg, idx) => {
      const isNew = idx === run.revealedCount - 1 && !allRevealed;
      return `
        <div class="ss-bubble kind-${escapeHtml(msg.kind)} ${isNew ? "is-entering" : ""}">
          <span class="ss-bubble-speaker">${escapeHtml(msg.speaker)}</span>
          <p class="ss-bubble-text">${escapeHtml(msg.text)}</p>
        </div>
      `;
    }).join("");

    let actionAreaHtml = "";
    if (!allRevealed) {
      actionAreaHtml = `
        <div class="ss-revealing-bar">
          <span>正在展开对话（点击聊天框可全部显示）</span>
          <button type="button" class="ss-btn ss-btn-secondary" id="ssRevealNow">直接显示全部</button>
        </div>
      `;
    } else if (node.type === "clue_check") {
      const verifiedSet = new Set(run.verifiedClues || []);
      const verifiedCount = node.clues.filter((c) => verifiedSet.has(c.id)).length;
      const canContinue = verifiedCount >= 2;
      const clueCardsHtml = node.clues.map((c, idx) => {
        const done = verifiedSet.has(c.id);
        const badgeLabel = c.icon || String(idx + 1).padStart(2, "0");
        return `
          <article class="ss-clue-card ${done ? "is-verified" : ""}">
            <div class="ss-clue-icon" aria-hidden="true">${escapeHtml(badgeLabel)}</div>
            <h4>${escapeHtml(c.title)}</h4>
            <p class="ss-clue-summary">${escapeHtml(c.summary)}</p>
            ${done
              ? `<div class="ss-clue-result"><strong>已查看</strong><p>${escapeHtml(c.verifyDetail)}</p></div>`
              : `<button type="button" class="ss-btn ss-btn-primary ss-clue-btn" data-verify-clue="${escapeHtml(c.id)}">查看详情</button>`
            }
          </article>
        `;
      }).join("");

      const continueText = !canContinue
        ? "请先核查至少 2 处细节再继续"
        : verifiedCount < node.clues.length
          ? `已核查 ${verifiedCount}/${node.clues.length} 处，直接做决定 →`
          : "3 处细节已查清，继续 →";

      actionAreaHtml = `
        <div class="ss-clue-panel">
          <div class="ss-clue-head">
            <div>
              <span class="ss-clue-kicker">现场查证</span>
              <h3>${escapeHtml(node.title)}</h3>
              <p>${escapeHtml(node.prompt)}</p>
            </div>
            <span class="ss-clue-counter">${verifiedCount} / ${node.clues.length} 已查</span>
          </div>
          <div class="ss-clue-grid">${clueCardsHtml}</div>
          <div class="ss-clue-footer">
            <button type="button" class="ss-btn ss-btn-primary ss-btn-lg" id="ssContinueAfterClues" ${canContinue ? "" : "disabled"}>
              ${escapeHtml(continueText)}
            </button>
          </div>
        </div>
      `;
    } else if (node.type === "decision") {
      const hasTimer = state.timedModeEnabled && Number.isFinite(run.decisionRemaining) && node.timedSeconds;
      const pct = hasTimer ? Math.max(0, Math.round((run.decisionRemaining / node.timedSeconds) * 100)) : 100;
      const urgent = hasTimer && run.decisionRemaining <= 6;
      const order = getChoiceOrder(run, run.nodeId, node.choices.length);

      const choicesHtml = order.map((origIdx, displayIdx) => {
        const ch = node.choices[origIdx];
        return `
          <button type="button" class="ss-choice-btn" data-choice-index="${origIdx}">
            <span class="ss-choice-idx">${String.fromCharCode(65 + displayIdx)}</span>
            <span class="ss-choice-copy">
              <strong>${escapeHtml(ch.text)}</strong>
            </span>
          </button>
        `;
      }).join("");

      actionAreaHtml = `
        <div class="ss-decision-box">
          ${hasTimer ? `
            <div class="ss-timer-wrap ${urgent ? "is-urgent" : ""}">
              <div class="ss-timer-label">
                <span>限时 20 秒作答</span>
                <strong id="ssDecisionCountdown">${run.decisionRemaining} 秒</strong>
              </div>
              <div class="ss-timer-track"><div class="ss-timer-fill" id="ssDecisionFill" style="width:${pct}%"></div></div>
            </div>
          ` : ""}
          <p class="ss-decision-prompt">${escapeHtml(node.prompt)}</p>
          <div class="ss-choices-list">${choicesHtml}</div>
        </div>
      `;
    }

    const lowTrustAlert = run.role === "helper" && run.meter < 35
      ? `<div class="ss-feedback-banner tone-danger">同伴目前比较抵触（${run.meter}%），先顺着感受和具体细节聊，别上来指责。</div>`
      : "";

    return `
      <div class="ss-stage-main-col">
        ${lowTrustAlert}
        ${run.lastFeedback ? `<div class="ss-feedback-banner tone-${escapeHtml(run.lastFeedbackTone)}">${escapeHtml(run.lastFeedback)}</div>` : ""}
        <div class="ss-dialogue-box" id="ssDialogueBox" aria-label="剧情对话记录">
          ${bubblesHtml}
        </div>
        ${actionAreaHtml}
      </div>
    `;
  }

  function renderObserverStepper(stage) {
    const steps = [
      { n: 1, label: "1. 挑出异常细节" },
      { n: 2, label: "2. 判断介入时机" },
      { n: 3, label: "3. 核对上报信息" }
    ];
    return `
      <div class="ss-obs-stepper" aria-label="观察者步骤">
        ${steps.map((s) => {
          const cls = stage > s.n ? "is-done" : stage === s.n ? "is-active" : "";
          return `<div class="ss-obs-step ${cls}">${escapeHtml(s.label)}</div>`;
        }).join("")}
      </div>
    `;
  }

  function renderObserverStage(script, roleDef, run) {
    const s1 = roleDef.stage1ClueHunt;
    const s2 = roleDef.stage2Intervention;
    const s3 = roleDef.stage3ReportCheck;
    const stepperHtml = renderObserverStepper(run.observerStage);

    if (run.observerStage === 1) {
      const totalFlags = s1.logs.filter((l) => l.isRedFlag).length;
      const foundSet = new Set(run.foundRedFlags || []);
      const wrongSet = new Set(run.wrongPicks || []);
      const allFound = foundSet.size >= totalFlags;

      const logsHtml = s1.logs.map((log) => {
        const isFound = foundSet.has(log.id);
        const isWrong = wrongSet.has(log.id);
        const cls = isFound ? "is-redflag" : isWrong ? "is-false-alarm" : "";
        return `
          <button type="button" class="ss-obs-log-card ${cls}" data-obs-log="${escapeHtml(log.id)}" ${isFound || isWrong ? "disabled" : ""}>
            <div class="ss-obs-log-top">
              <span class="ss-obs-time">${escapeHtml(log.time)} · ${escapeHtml(log.speaker)}</span>
              <span class="ss-obs-mark">${isFound ? "已挑出" : isWrong ? "非关键异常" : "点击挑出"}</span>
            </div>
            <p>${escapeHtml(log.text)}</p>
            ${(isFound || isWrong) ? `<small class="ss-obs-reason">${escapeHtml(log.reason)}</small>` : ""}
          </button>
        `;
      }).join("");

      return `
        <div class="ss-stage-main-col">
          <div class="ss-obs-panel">
            ${stepperHtml}
            <div class="ss-obs-head">
              <div>
                <span class="ss-clue-kicker">事后复盘 · 第一步</span>
                <h3>${escapeHtml(s1.title)}</h3>
                <p>${escapeHtml(s1.instruction)}</p>
              </div>
              <span class="ss-clue-counter">已挑出 ${foundSet.size} / ${totalFlags} 处</span>
            </div>
            ${run.stage1Feedback ? `<div class="ss-feedback-banner tone-${run.stage1Feedback.ok ? "safe" : "warn"}">${escapeHtml(run.stage1Feedback.text)}</div>` : ""}
            <div class="ss-obs-log-list">${logsHtml}</div>
            <div class="ss-clue-footer">
              <button type="button" class="ss-btn ss-btn-primary ss-btn-lg" id="ssObsToStage2" ${allFound ? "" : "disabled"}>
                ${allFound ? "全挑出来了，进入第二步 →" : `请继续挑出全部 ${totalFlags} 处异常细节`}
              </button>
            </div>
          </div>
        </div>
      `;
    }

    if (run.observerStage === 2) {
      const chosen = run.selectedIntervention;
      const nodeOrder = getChoiceOrder(run, "obs_s2", s2.nodes.length);
      const nodesHtml = nodeOrder.map((origIdx) => {
        const node = s2.nodes[origIdx];
        const picked = chosen === node.id;
        const cls = picked ? (node.isBest ? "is-best" : "is-sub") : "";
        return `
          <button type="button" class="ss-obs-node-card ${cls}" data-obs-node="${escapeHtml(node.id)}" ${chosen ? "disabled" : ""}>
            <strong>${escapeHtml(node.label)}</strong>
            <p>${escapeHtml(node.desc)}</p>
            ${picked ? `<small class="ss-obs-reason">${escapeHtml(node.feedback)}</small>` : ""}
          </button>
        `;
      }).join("");

      return `
        <div class="ss-stage-main-col">
          <div class="ss-obs-panel">
            ${stepperHtml}
            <div class="ss-obs-head">
              <div>
                <span class="ss-clue-kicker">事后复盘 · 第二步</span>
                <h3>${escapeHtml(s2.title)}</h3>
                <p>${escapeHtml(s2.instruction)}</p>
              </div>
            </div>
            ${run.stage2Feedback ? `<div class="ss-feedback-banner tone-${run.stage2Feedback.ok ? "safe" : "warn"}">${escapeHtml(run.stage2Feedback.text)}</div>` : ""}
            <div class="ss-obs-node-list">${nodesHtml}</div>
            <div class="ss-clue-footer">
              <button type="button" class="ss-btn ss-btn-primary ss-btn-lg" id="ssObsToStage3" ${chosen ? "" : "disabled"}>
                ${chosen ? "进入第三步：核对上报信息 →" : "请先选出最合适的时间点"}
              </button>
            </div>
          </div>
        </div>
      `;
    }

    const pickedSet = new Set(run.selectedReportOpts || []);
    const submitted = Boolean(run.stage3Submitted);
    const optOrder = getChoiceOrder(run, "obs_s3", s3.options.length);
    const optsHtml = optOrder.map((origIdx) => {
      const opt = s3.options[origIdx];
      const checked = pickedSet.has(opt.id);
      let stateCls = checked ? "is-checked" : "";
      let badgeHtml = "";
      if (submitted) {
        if (checked && opt.required) {
          stateCls = "is-opt-correct";
          badgeHtml = `<span class="ss-obs-opt-badge is-good">选对了</span>`;
        } else if (checked && !opt.required) {
          stateCls = "is-opt-wrong";
          badgeHtml = `<span class="ss-obs-opt-badge is-bad">误选了</span>`;
        } else if (!checked && opt.required) {
          stateCls = "is-opt-missed";
          badgeHtml = `<span class="ss-obs-opt-badge is-warn">漏选了</span>`;
        } else {
          stateCls = "is-opt-excluded";
          badgeHtml = `<span class="ss-obs-opt-badge is-muted">正确排除</span>`;
        }
      }
      return `
        <button type="button" class="ss-obs-opt-card ${stateCls}" data-obs-opt="${escapeHtml(opt.id)}" ${submitted ? "disabled" : ""}>
          <span class="ss-check-box">${checked ? "✓" : ""}</span>
          <span class="ss-obs-opt-copy">
            <span class="ss-obs-opt-head">
              <span>${escapeHtml(opt.text)}</span>
              ${badgeHtml}
            </span>
            ${submitted && opt.feedback ? `<small class="ss-obs-opt-fb">${escapeHtml(opt.feedback)}</small>` : ""}
          </span>
        </button>
      `;
    }).join("");

    return `
      <div class="ss-stage-main-col">
        <div class="ss-obs-panel">
          ${stepperHtml}
          <div class="ss-obs-head">
            <div>
              <span class="ss-clue-kicker">事后复盘 · 第三步</span>
              <h3>${escapeHtml(s3.title)}</h3>
              <p>${escapeHtml(s3.instruction)}</p>
            </div>
            <span class="ss-clue-counter">${submitted ? "已核对完成" : `已选 ${pickedSet.size} / 4`}</span>
          </div>
          ${submitted && run.stage3Summary ? `<div class="ss-feedback-banner tone-${run.stage3Summary.ok ? "safe" : "warn"}">${escapeHtml(run.stage3Summary.text)}</div>` : ""}
          <div class="ss-obs-opt-grid">${optsHtml}</div>
          <div class="ss-clue-footer">
            ${submitted
              ? `<button type="button" class="ss-btn ss-btn-primary ss-btn-lg" id="ssObsToEnding">查看复盘结局 →</button>`
              : `<button type="button" class="ss-btn ss-btn-primary ss-btn-lg" id="ssObsFinish" ${pickedSet.size === 4 ? "" : "disabled"}>${pickedSet.size === 4 ? "核对所选 4 项 →" : "请勾选 4 项最核心的信息"}</button>`
            }
          </div>
        </div>
      </div>
    `;
  }

  function renderStage() {
    clearTimers();
    const run = state.run;
    const script = run && state.scriptsById[run.caseId];
    if (!run || !script) {
      state.view = "hall";
      renderHall();
      return;
    }
    const roleDef = script.roles[run.role];
    const meter = meterPercentAndClass(roleDef, run.meter);
    const logs = state.store.runLogs[script.id] || [];

    const mainColHtml = run.mode === "observer"
      ? renderObserverStage(script, roleDef, run)
      : renderNarrativeStage(script, roleDef, run);

    const intelColHtml = renderIntelColumn(script, roleDef, run);

    root.innerHTML = `
      <div class="ss-stage">
        <div class="ss-hud-bar">
          <div class="ss-hud-left">
            <span class="ss-hud-case-title" title="${escapeHtml(script.title)}">${escapeHtml(script.title)}</span>
            <span class="ss-role-pill role-${escapeHtml(run.role)}">${escapeHtml(ROLE_META[run.role].name)}</span>
            <span class="ss-act-pill">${escapeHtml(run.actTitle)}</span>
            <div class="ss-meter-card">
              <div class="ss-meter-top">
                <span>${escapeHtml(roleDef.meterLabel)}</span>
                <strong>${meter.v}%</strong>
              </div>
              <div class="ss-meter-track">
                <div class="ss-meter-fill ${meter.cls}" style="width:${meter.v}%"></div>
              </div>
            </div>
          </div>
          <div class="ss-hud-controls">
            <span class="ss-clock" id="ssStageClock" title="当前用时">用时 ${formatSeconds(run.elapsedSec)}</span>
            <button type="button" class="ss-hud-btn" id="ssTogglePause">${run.isPaused ? "继续" : "暂停"}</button>
            ${run.mode === "narrative" ? `<button type="button" class="ss-hud-btn ${run.skipTyping ? "is-active" : ""}" id="ssToggleFast">${run.skipTyping ? "已开快进" : "快进"}</button>` : ""}
            <button type="button" class="ss-hud-btn" id="ssStageLogs">记录${logs.length ? ` (${logs.length})` : ""}</button>
            <button type="button" class="ss-hud-btn is-exit" id="ssSaveExit">保存并退出</button>
          </div>
        </div>

        <div class="ss-stage-grid">
          ${mainColHtml}
          ${intelColHtml}
        </div>

        ${run.isPaused ? `
          <div class="ss-pause-overlay" role="dialog" aria-modal="true" aria-label="练习已暂停">
            <div class="ss-pause-card">
              <span class="ss-clue-kicker">已暂停</span>
              <h3>先歇一会儿</h3>
              <p>用时和倒计时都已停住。${run.mode === "narrative" ? `当前关键节点限时 20 秒：<strong>${state.timedModeEnabled ? "已开启" : "已关闭"}</strong>。` : "观察者模式没有倒计时，可随时继续。"}</p>
              <div class="ss-pause-actions">
                <button type="button" class="ss-btn ss-btn-primary" id="ssResumeFromPause">继续</button>
                <button type="button" class="ss-btn ss-btn-secondary" id="ssSaveExitFromPause">保存进度并返回</button>
              </div>
            </div>
          </div>
        ` : ""}
      </div>
    `;

    bindStageEvents(script, roleDef, run);
  }

  function bindStageEvents(script, roleDef, run) {
    root.querySelector("#ssTogglePause")?.addEventListener("click", () => {
      run.isPaused = !run.isPaused;
      renderStage();
    });
    root.querySelector("#ssResumeFromPause")?.addEventListener("click", () => {
      run.isPaused = false;
      renderStage();
    });
    root.querySelector("#ssSaveExit")?.addEventListener("click", () => {
      saveCurrentDraft();
      showStudioToast("进度已保存，随时可以回来接着练");
      state.view = "hall";
      render();
    });
    root.querySelector("#ssSaveExitFromPause")?.addEventListener("click", () => {
      run.isPaused = false;
      saveCurrentDraft();
      showStudioToast("进度已保存");
      state.view = "hall";
      render();
    });
    root.querySelector("#ssStageLogs")?.addEventListener("click", () => {
      openCurrentRunLogModal();
    });
    root.querySelector("#ssToggleFast")?.addEventListener("click", () => {
      run.skipTyping = !run.skipTyping;
      if (run.skipTyping) run.revealedCount = run.conversation.length;
      renderStage();
    });

    if (run.mode === "narrative") {
      const box = root.querySelector("#ssDialogueBox");
      if (box) {
        box.scrollTop = box.scrollHeight;
        box.addEventListener("click", () => {
          if (run.revealedCount < run.conversation.length) {
            run.revealedCount = run.conversation.length;
            renderStage();
          }
        });
      }
      root.querySelector("#ssRevealNow")?.addEventListener("click", () => {
        run.revealedCount = run.conversation.length;
        renderStage();
      });

      if (!run.isPaused && run.revealedCount < run.conversation.length) {
        revealTimer = setTimeout(() => {
          run.revealedCount += 1;
          renderStage();
        }, 520);
      }

      root.querySelectorAll("[data-verify-clue]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const clueId = btn.dataset.verifyClue;
          const node = roleDef.nodes[run.nodeId];
          const clue = node?.clues?.find((c) => c.id === clueId);
          if (!clue || run.verifiedClues.includes(clueId)) return;
          run.verifiedClues.push(clueId);
          run.clueVerifyCount = (run.clueVerifyCount || 0) + 1;
          run.meter = clampMeter(run.meter + (clue.riskDelta || 0));
          if (clue.intelKey) run.intelOverrides[clue.intelKey] = clue.intelValue;
          run.lastFeedback = `已查看「${clue.title}」：${clue.verifyDetail}`;
          run.lastFeedbackTone = "safe";
          run.runLog.push({
            type: "clue",
            title: clue.title,
            text: clue.verifyDetail
          });
          saveCurrentDraft();
          renderStage();
        });
      });

      root.querySelector("#ssContinueAfterClues")?.addEventListener("click", () => {
        const node = roleDef.nodes[run.nodeId];
        if (!node || !node.next) return;
        const nextNode = roleDef.nodes[node.next];
        if (!nextNode) return;
        run.nodeId = node.next;
        run.lastFeedback = "";
        enqueueNodeLines(run, nextNode);
        saveCurrentDraft();
        renderStage();
      });

      root.querySelectorAll("[data-choice-index]").forEach((btn) => {
        btn.addEventListener("click", () => {
          applyDecisionChoice(Number(btn.dataset.choiceIndex), false);
        });
      });
    } else {
      bindObserverEvents(script, roleDef, run);
    }

    if (!run.isPaused && !state.modalLogCaseId) {
      clockInterval = setInterval(() => {
        run.elapsedSec = (run.elapsedSec || 0) + 1;
        const clockEl = root.querySelector("#ssStageClock");
        if (clockEl) clockEl.textContent = "用时 " + formatSeconds(run.elapsedSec);

        if (run.mode === "narrative" && state.timedModeEnabled) {
          const node = roleDef.nodes[run.nodeId];
          const allRevealed = run.revealedCount >= run.conversation.length;
          if (node?.type === "decision" && node.timedSeconds && allRevealed && Number.isFinite(run.decisionRemaining)) {
            run.decisionRemaining = Math.max(0, run.decisionRemaining - 1);
            const cdEl = root.querySelector("#ssDecisionCountdown");
            const fillEl = root.querySelector("#ssDecisionFill");
            if (cdEl) cdEl.textContent = run.decisionRemaining + " 秒";
            if (fillEl) fillEl.style.width = Math.round((run.decisionRemaining / node.timedSeconds) * 100) + "%";
            if (run.decisionRemaining <= 6) {
              root.querySelector(".ss-timer-wrap")?.classList.add("is-urgent");
            }
            if (run.decisionRemaining <= 0) {
              clearTimers();
              let timeoutIdx = node.timeoutChoiceIndex ?? 1;
              if (node.choices[timeoutIdx]?.isOptimal) {
                const fallback = node.choices.findIndex((c) => !c.isOptimal);
                if (fallback >= 0) timeoutIdx = fallback;
              }
              applyDecisionChoice(timeoutIdx, true);
            }
          }
        }
      }, 1000);
    }
  }

  function applyDecisionChoice(choiceIndex, isTimeout) {
    const run = state.run;
    const script = run && state.scriptsById[run.caseId];
    if (!run || !script) return;
    const roleDef = script.roles[run.role];
    const node = roleDef.nodes[run.nodeId];
    if (!node || node.type !== "decision") return;
    const choice = node.choices[choiceIndex] || node.choices[0];
    if (!choice) return;

    run.forkSnapshots.push({
      nodeId: run.nodeId,
      act: run.act,
      actTitle: run.actTitle,
      meter: run.meter,
      verifiedClues: [...(run.verifiedClues || [])],
      intelOverrides: { ...(run.intelOverrides || {}) },
      choiceOrders: { ...(run.choiceOrders || {}) },
      conversation: run.conversation.map((m) => ({ ...m })),
      runLog: run.runLog.map((l) => ({ ...l })),
      decisionTrail: run.decisionTrail.map((d) => ({ ...d })),
      clueVerifyCount: run.clueVerifyCount || 0,
      decisionCount: run.decisionCount || 0,
      choiceText: choice.text,
      choiceTag: choice.tag,
      isOptimal: Boolean(choice.isOptimal)
    });

    run.decisionCount = (run.decisionCount || 0) + 1;
    run.meter = clampMeter(run.meter + (choice.riskDelta || 0));
    const goodDelta = roleDef.meterTone === "risk" ? (choice.riskDelta || 0) <= 0 : (choice.riskDelta || 0) >= 0;
    run.decisionTrail.push({
      act: run.act,
      choiceText: choice.text,
      tag: isTimeout ? "超时自动选了 · " + (choice.tag || "") : choice.tag || "关键决定",
      isOptimal: Boolean(choice.isOptimal) && !isTimeout,
      isRisky: !goodDelta,
      delta: choice.riskDelta || 0
    });

    const chosenLabel = isTimeout ? `（超时未选，犹豫耽误）${choice.text}` : choice.text;
    run.conversation.push({ speaker: "我", text: chosenLabel, kind: "self" });
    run.runLog.push({ type: "choice", text: chosenLabel, tag: choice.tag || "" });

    run.lastFeedback = choice.feedback || "";
    run.lastFeedbackTone = choice.isOptimal ? "safe" : goodDelta ? "neutral" : "warn";
    if (choice.feedback) {
      run.runLog.push({ type: "system", text: choice.feedback });
    }

    if (roleDef.endings[choice.next]) {
      finishRun(choice.next);
      return;
    }

    const nextNode = roleDef.nodes[choice.next];
    if (!nextNode) {
      finishRun(Object.keys(roleDef.endings)[0]);
      return;
    }

    run.nodeId = choice.next;
    enqueueNodeLines(run, nextNode);
    saveCurrentDraft();
    renderStage();
  }

  function bindObserverEvents(script, roleDef, run) {
    const s1 = roleDef.stage1ClueHunt;
    const s2 = roleDef.stage2Intervention;
    const s3 = roleDef.stage3ReportCheck;

    root.querySelectorAll("[data-obs-log]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const logId = btn.dataset.obsLog;
        const log = s1.logs.find((l) => l.id === logId);
        if (!log) return;
        if (log.isRedFlag) {
          if (!run.foundRedFlags.includes(logId)) {
            run.foundRedFlags.push(logId);
            run.meter = clampMeter(run.meter + 15);
            run.stage1Feedback = { ok: true, text: log.reason };
            run.runLog.push({ type: "clue", title: "挑出异常细节", text: `${log.text} —— ${log.reason}` });
          }
        } else {
          if (!run.wrongPicks.includes(logId)) {
            run.wrongPicks.push(logId);
            run.meter = clampMeter(run.meter - 4);
            run.stage1Feedback = { ok: false, text: log.reason };
          }
        }
        saveCurrentDraft();
        renderStage();
      });
    });

    root.querySelector("#ssObsToStage2")?.addEventListener("click", () => {
      const wrongCount = (run.wrongPicks || []).length;
      run.decisionTrail.push({
        act: 1,
        tag: wrongCount === 0 ? "第一步 · 一次挑准全部异常" : `第一步 · 多点错了 ${wrongCount} 处`,
        choiceText: `挑出全部 ${run.foundRedFlags.length} 处异常细节`,
        isOptimal: wrongCount === 0,
        isRisky: wrongCount >= 2
      });
      run.observerStage = 2;
      run.act = 2;
      run.actTitle = s2.title;
      saveCurrentDraft();
      renderStage();
    });

    root.querySelectorAll("[data-obs-node]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nodeId = btn.dataset.obsNode;
        const node = s2.nodes.find((n) => n.id === nodeId);
        if (!node || run.selectedIntervention) return;
        run.selectedIntervention = nodeId;
        run.meter = clampMeter(run.meter + (node.isBest ? 25 : 8));
        run.stage2Feedback = { ok: node.isBest, text: node.feedback };
        run.decisionTrail.push({
          act: 2,
          tag: node.isBest ? "第二步 · 选对最佳时机" : "第二步 · 时机偏晚",
          choiceText: node.label,
          isOptimal: Boolean(node.isBest),
          isRisky: !node.isBest
        });
        run.runLog.push({ type: "choice", text: node.label, tag: node.isBest ? "最佳时机" : "偏晚节点" });
        saveCurrentDraft();
        renderStage();
      });
    });

    root.querySelector("#ssObsToStage3")?.addEventListener("click", () => {
      run.observerStage = 3;
      run.act = 3;
      run.actTitle = s3.title;
      saveCurrentDraft();
      renderStage();
    });

    root.querySelectorAll("[data-obs-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (run.stage3Submitted) return;
        const optId = btn.dataset.obsOpt;
        const idx = run.selectedReportOpts.indexOf(optId);
        if (idx >= 0) {
          run.selectedReportOpts.splice(idx, 1);
        } else if (run.selectedReportOpts.length < 4) {
          run.selectedReportOpts.push(optId);
        } else {
          showStudioToast("最多勾 4 项上报信息");
          return;
        }
        saveCurrentDraft();
        renderStage();
      });
    });

    root.querySelector("#ssObsFinish")?.addEventListener("click", () => {
      if (run.stage3Submitted) return;
      const picked = new Set(run.selectedReportOpts || []);
      let correctCount = 0;
      const summaryTexts = [];
      for (const opt of s3.options) {
        if (picked.has(opt.id)) {
          summaryTexts.push(opt.text);
          if (opt.required) correctCount += 1;
        }
      }
      const delta = correctCount === 4 ? 30 : correctCount * 6;
      run.meter = clampMeter(run.meter + delta);
      run.decisionCount = 3;
      run.clueVerifyCount = run.foundRedFlags.length;
      run.decisionTrail.push({
        act: 3,
        tag: `第三步 · 选对 ${correctCount}/4 项重点`,
        choiceText: summaryTexts.join("；"),
        isOptimal: correctCount === 4,
        isRisky: correctCount < 3
      });
      run.runLog.push({
        type: "choice",
        text: `勾选上报组合（选对 ${correctCount}/4 项重点）：${summaryTexts.join("；")}`,
        tag: "第三步提交"
      });
      run.stage3Submitted = true;
      run.stage3Summary = {
        ok: correctCount === 4,
        text: correctCount === 4
          ? "4 项核心要素全部选对！下面每张卡片附有详细说明，核对后可查看复盘结局。"
          : `命中 ${correctCount}/4 项核心信息。下方已标出误选与漏选原因，核对后可查看复盘结局。`
      };
      saveCurrentDraft();
      renderStage();
    });

    root.querySelector("#ssObsToEnding")?.addEventListener("click", () => {
      const endingKey = run.meter >= 80 ? "observer_excellent" : "observer_good";
      finishRun(endingKey);
    });
  }

  function finishRun(endingKey) {
    clearTimers();
    const run = state.run;
    const script = state.scriptsById[run.caseId];
    const roleDef = script.roles[run.role];
    const endingKeys = Object.keys(roleDef.endings);
    let resolvedKey = roleDef.endings[endingKey] ? endingKey : endingKeys[0];
    let ending = roleDef.endings[resolvedKey];
    let downgradeNote = "";

    if (run.mode === "narrative" && ending?.grade === "S") {
      const hasRiskyStep = (run.decisionTrail || []).some((step) => step.isRisky);
      const missedClues = (run.verifiedClues || []).length < 3;
      if (hasRiskyStep || missedClues) {
        const secondaryKey =
          endingKeys.find((k) => roleDef.endings[k]?.outcome === "warning") ||
          endingKeys.find((k) => roleDef.endings[k]?.grade !== "S" && roleDef.endings[k]?.outcome !== "danger") ||
          endingKeys.find((k) => roleDef.endings[k]?.grade !== "S");
        if (secondaryKey) {
          resolvedKey = secondaryKey;
          ending = roleDef.endings[resolvedKey];
          if (hasRiskyStep && missedClues) {
            downgradeNote = "最后一步收尾稳妥，但前面做过冒险尝试且现场细节只核查了一部分，因此本局未评定为 S 级。";
          } else if (hasRiskyStep) {
            downgradeNote = "最后一步收尾稳妥，但过程中有过偏冒险或犹豫拖延的决定，因此本局未评定为 S 级。";
          } else {
            downgradeNote = "收尾措施是对的，但现场关键细节漏查了一项，未能掌握全貌，因此未评定为 S 级。";
          }
        }
      }
    }

    recordCollectedEnding(script.id, run.role, resolvedKey);

    const logEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      caseId: script.id,
      title: script.title,
      role: run.role,
      endingKey: resolvedKey,
      endingTitle: ending.title,
      outcome: ending.outcome,
      grade: ending.grade,
      meter: run.meter,
      elapsedSec: run.elapsedSec,
      timestamp: new Date().toLocaleString("zh-CN", { hour12: false }),
      entries: run.runLog
    };

    if (!state.store.runLogs[script.id]) state.store.runLogs[script.id] = [];
    state.store.runLogs[script.id].unshift(logEntry);
    state.store.runLogs[script.id] = state.store.runLogs[script.id].slice(0, 15);

    clearCurrentDraft(script.id, run.role);
    saveLocalStore();

    state.endingSummary = {
      caseId: script.id,
      role: run.role,
      endingKey: resolvedKey,
      ending,
      downgradeNote,
      meter: run.meter,
      meterLabel: roleDef.meterLabel,
      elapsedSec: run.elapsedSec,
      clueVerifyCount: run.clueVerifyCount || (run.verifiedClues?.length || 0),
      decisionCount: run.decisionCount || 0,
      decisionTrail: run.decisionTrail || [],
      forkSnapshots: run.forkSnapshots || [],
      lastLog: logEntry
    };

    state.view = "ending";
    render();

    if (!isStaticHosting()) {
      fetch("/api/learning/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId: script.id,
          scenarioTitle: script.title,
          role: run.role,
          endingKey: resolvedKey
        })
      }).catch(() => {});
    }
  }

  function renderEnding() {
    clearTimers();
    const sum = state.endingSummary;
    const script = sum && state.scriptsById[sum.caseId];
    if (!sum || !script) {
      state.view = "hall";
      renderHall();
      return;
    }

    const e = sum.ending;
    const roleDef = script.roles[sum.role];
    const endingsMap = roleDef?.endings || {};
    const unlockedForRole = state.store.collectedEndings[script.id]?.[sum.role] || [];
    const roleCollected = countRoleCollected(script.id, sum.role, script);
    const rolePossible = Object.keys(endingsMap).length;

    const rewindTargetIndex = sum.forkSnapshots.findIndex((snap) => !snap.isOptimal);
    const canRewind = sum.role !== "observer" && sum.forkSnapshots.length > 0;
    const targetSnapIndex = rewindTargetIndex >= 0 ? rewindTargetIndex : Math.max(0, sum.forkSnapshots.length - 1);

    const trailHtml = sum.decisionTrail.length
      ? `<div class="ss-trail-box">
          <h4>${sum.role === "observer" ? "你的三步复盘路径" : "本局关键决定回放"}</h4>
          <ol class="ss-trail-list">
            ${sum.decisionTrail.map((step, i) => `
              <li class="${step.isOptimal ? "is-opt" : step.isRisky ? "is-risk" : "is-mid"}">
                <span class="ss-trail-dot"></span>
                <div>
                  <small>${sum.role === "observer" ? escapeHtml(step.tag) : `第 ${step.act || i + 1} 幕 · ${escapeHtml(step.tag)}`}</small>
                  <strong>${escapeHtml(step.choiceText)}</strong>
                </div>
              </li>
            `).join("")}
          </ol>
        </div>`
      : "";

    const galleryHtml = Object.entries(endingsMap).map(([key, def]) => {
      const unlocked = unlockedForRole.includes(key);
      const isCurrent = key === sum.endingKey;
      const cls = isCurrent ? "is-current" : unlocked ? "is-unlocked" : "is-locked";
      return `
        <div class="ss-gallery-item ${cls}">
          <div class="ss-gallery-top">
            <span class="ss-gallery-grade outcome-${escapeHtml(def.outcome)}">${unlocked ? escapeHtml(def.grade || "A") + " 级" : "未解锁"}</span>
            <strong>${unlocked ? escapeHtml(def.badge) : "未解锁结局"}</strong>
            ${isCurrent ? `<em class="ss-gallery-now">本次达成</em>` : ""}
          </div>
          <p>${unlocked ? escapeHtml(def.title) : "换个关键选择试试就能解开这个结局"}</p>
        </div>
      `;
    }).join("");

    const otherRolesHtml = ["experiencer", "helper", "observer"].map((r) => {
      const rTotal = Object.keys(script.roles?.[r]?.endings || {}).length;
      const rDone = countRoleCollected(script.id, r, script);
      const done = rDone > 0;
      const isCur = r === sum.role;
      return `
        <button type="button" class="ss-switch-role-btn ${isCur ? "is-current" : ""}" data-switch-role="${r}">
          <span>${done ? "已通 · " : ""}${escapeHtml(ROLE_META[r].name)}</span>
          <small>结局 ${rDone}/${rTotal}</small>
        </button>
      `;
    }).join("");

    root.innerHTML = `
      <div class="ss-ending outcome-${escapeHtml(e.outcome)}">
        <div class="ss-ending-grid">
          <div class="ss-ending-main">
            <div class="ss-ending-top">
              <span class="ss-grade-badge outcome-${escapeHtml(e.outcome)}">${escapeHtml(e.grade || "A")} 级 · ${escapeHtml(e.badge)}</span>
              <span class="ss-ending-role">${escapeHtml(ROLE_META[sum.role].name)}视角结局</span>
            </div>
            <h2>${escapeHtml(e.title)}</h2>
            <p class="ss-ending-summary">${escapeHtml(e.summary)}</p>
            ${sum.downgradeNote ? `<div class="ss-downgrade-note">${escapeHtml(sum.downgradeNote)}</div>` : ""}

            <div class="ss-review-card">
              <div class="ss-review-block">
                <strong>复盘要点</strong>
                <p>${escapeHtml(e.review)}</p>
              </div>
              <div class="ss-advice-block">
                <strong>遇上这事怎么防</strong>
                <ul>${(e.advice || []).map((a) => `<li>${escapeHtml(a)}</li>`).join("")}</ul>
              </div>
            </div>

            ${trailHtml}

            <div class="ss-key-actions">
              <span>记住这几条：</span>
              <div class="ss-key-tags">${(e.keyActions || []).map((k) => `<span>${escapeHtml(k)}</span>`).join("")}</div>
            </div>

            <div class="ss-ending-buttons">
              ${canRewind ? `<button type="button" class="ss-btn ${rewindTargetIndex >= 0 ? "ss-btn-primary" : "ss-btn-secondary"}" id="ssRewindFork">${rewindTargetIndex >= 0 ? "回到关键分叉点重选" : "回到分叉点试试其他选法"}</button>` : ""}
              <button type="button" class="ss-btn ${canRewind && rewindTargetIndex >= 0 ? "ss-btn-secondary" : "ss-btn-primary"}" id="ssReplayRole">重新练这一视角</button>
              <button type="button" class="ss-btn ss-btn-ghost" id="ssOpenEndingLog">回看本局记录</button>
              <button type="button" class="ss-btn ss-btn-ghost" id="ssEndingToHall">返回案例列表</button>
            </div>
          </div>

          <aside class="ss-ending-side">
            <div class="ss-ending-visual" style="${coverStyle(script)}">
              <span>${escapeHtml(script.safetyType)} · ${escapeHtml(script.campusScene)}</span>
              <strong>${escapeHtml(script.title)}</strong>
            </div>
            <div class="ss-ending-stats">
              <div><span>最终${escapeHtml(sum.meterLabel)}</span><strong>${sum.meter}%</strong></div>
              <div><span>查证与排查</span><strong>${sum.clueVerifyCount} 项</strong></div>
              <div><span>关键抉择</span><strong>${sum.decisionCount} 次</strong></div>
              <div><span>用时</span><strong>${formatSeconds(sum.elapsedSec)}</strong></div>
            </div>
            <div class="ss-ending-gallery">
              <div class="ss-gallery-head">
                <h4>${escapeHtml(ROLE_META[sum.role].name)}视角全部结局</h4>
                <span>已解锁 ${roleCollected} / ${rolePossible}</span>
              </div>
              <div class="ss-gallery-list">${galleryHtml}</div>
            </div>
            <div class="ss-ending-role-switch">
              <h4>切换本案其他视角</h4>
              <div class="ss-switch-role-grid">${otherRolesHtml}</div>
            </div>
          </aside>
        </div>
      </div>
    `;

    root.querySelector("#ssRewindFork")?.addEventListener("click", () => {
      const snap = sum.forkSnapshots[targetSnapIndex];
      if (!snap) return;
      const node = roleDef.nodes[snap.nodeId];
      state.run = {
        caseId: script.id,
        role: sum.role,
        mode: "narrative",
        nodeId: snap.nodeId,
        act: snap.act,
        actTitle: snap.actTitle,
        meter: snap.meter,
        elapsedSec: sum.elapsedSec,
        isPaused: false,
        skipTyping: true,
        revealedCount: snap.conversation.length,
        conversation: snap.conversation.map((m) => ({ ...m })),
        verifiedClues: [...snap.verifiedClues],
        intelOverrides: { ...snap.intelOverrides },
        choiceOrders: { ...(snap.choiceOrders || {}) },
        forkSnapshots: sum.forkSnapshots.slice(0, targetSnapIndex),
        decisionTrail: snap.decisionTrail.map((d) => ({ ...d })),
        runLog: [...snap.runLog, { type: "system", text: "已退回前面那个关键分叉点，换个选法试试" }],
        lastFeedback: "已退回刚才那个分叉口，换个选项看看结果有什么不同。",
        lastFeedbackTone: "neutral",
        decisionRemaining: node?.timedSeconds && state.timedModeEnabled ? node.timedSeconds : null,
        clueVerifyCount: snap.clueVerifyCount,
        decisionCount: snap.decisionCount
      };
      saveCurrentDraft();
      state.view = "stage";
      render();
    });

    root.querySelector("#ssReplayRole")?.addEventListener("click", () => {
      startNewRun(script.id, sum.role);
    });

    root.querySelector("#ssOpenEndingLog")?.addEventListener("click", () => {
      openLogModal(script.id, 0);
    });

    root.querySelector("#ssEndingToHall")?.addEventListener("click", () => {
      state.view = "hall";
      render();
    });

    root.querySelectorAll("[data-switch-role]").forEach((btn) => {
      btn.addEventListener("click", () => {
        startNewRun(script.id, btn.dataset.switchRole);
      });
    });
  }

  function openCurrentRunLogModal() {
    if (!state.run) return;
    clearTimers();
    state.modalLogCaseId = "__active_run__";
    renderLogModalContent({
      title: state.scriptsById[state.run.caseId]?.title || "当前练习",
      runs: [{
        role: state.run.role,
        endingTitle: "进行中",
        timestamp: "实时记录",
        entries: state.run.runLog
      }],
      selectedIdx: 0,
      isLive: true
    });
  }

  function openLogModal(caseId, runIdx = 0) {
    clearTimers();
    const script = state.scriptsById[caseId];
    const runs = state.store.runLogs[caseId] || [];
    state.modalLogCaseId = caseId;
    state.modalRunIndex = Math.max(0, Math.min(runIdx, Math.max(0, runs.length - 1)));
    renderLogModalContent({
      title: script?.title || "练习记录",
      runs,
      selectedIdx: state.modalRunIndex,
      isLive: false,
      caseId
    });
  }

  function renderLogModalContent({ title, runs, selectedIdx, isLive, caseId }) {
    let modal = document.getElementById("ssLogModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "ssLogModal";
      modal.className = "ss-modal-backdrop";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      document.body.append(modal);
    }

    const current = runs[selectedIdx];
    const tabsHtml = runs.length > 1
      ? `<div class="ss-log-tabs">${runs.map((r, i) => `
          <button type="button" class="ss-log-tab ${i === selectedIdx ? "active" : ""}" data-log-idx="${i}">
            ${escapeHtml(ROLE_META[r.role]?.name || r.role)} · ${escapeHtml(r.endingTitle || "完成")}
          </button>
        `).join("")}</div>`
      : "";

    const entriesHtml = current
      ? current.entries.map((e) => {
          if (e.type === "choice") {
            return `<div class="ss-log-item is-choice"><strong>你的决定${e.tag ? `（${escapeHtml(e.tag)}）` : ""}</strong><p>${escapeHtml(e.text)}</p></div>`;
          }
          if (e.type === "clue") {
            return `<div class="ss-log-item is-clue"><strong>查证 · ${escapeHtml(e.title || "现场细节")}</strong><p>${escapeHtml(e.text)}</p></div>`;
          }
          if (e.type === "dialogue") {
            return `<div class="ss-log-item"><span>${escapeHtml(e.speaker)}</span><p>${escapeHtml(e.text)}</p></div>`;
          }
          return `<div class="ss-log-item is-sys"><p>${escapeHtml(e.text)}</p></div>`;
        }).join("")
      : `<p class="ss-log-empty">暂无练习记录。</p>`;

    modal.hidden = false;
    modal.innerHTML = `
      <div class="ss-modal-card">
        <div class="ss-modal-head">
          <div>
            <span>回看练习记录</span>
            <h3>${escapeHtml(title)}</h3>
          </div>
          <button type="button" class="ss-modal-close" id="ssCloseLogModal" aria-label="关闭弹窗">×</button>
        </div>
        ${tabsHtml}
        ${current ? `<div class="ss-log-meta"><span>视角：${escapeHtml(ROLE_META[current.role]?.name || "")}</span><span>结果：${escapeHtml(current.endingTitle)}</span><span>${escapeHtml(current.timestamp)}</span></div>` : ""}
        <div class="ss-log-body">${entriesHtml}</div>
        <div class="ss-modal-foot">
          ${!isLive && runs.length ? `<button type="button" class="ss-btn ss-btn-ghost" id="ssClearCaseLogs">清空本案本地记录</button>` : "<span></span>"}
          <button type="button" class="ss-btn ss-btn-primary" id="ssCloseLogBtn">关闭</button>
        </div>
      </div>
    `;

    const close = () => {
      modal.hidden = true;
      state.modalLogCaseId = "";
      if (state.view === "stage") renderStage();
    };

    modal.querySelector("#ssCloseLogModal").addEventListener("click", close);
    modal.querySelector("#ssCloseLogBtn").addEventListener("click", close);
    modal.addEventListener("click", (ev) => {
      if (ev.target === modal) close();
    });
    modal.querySelectorAll("[data-log-idx]").forEach((btn) => {
      btn.addEventListener("click", () => openLogModal(caseId, Number(btn.dataset.logIdx)));
    });
    modal.querySelector("#ssClearCaseLogs")?.addEventListener("click", () => {
      delete state.store.runLogs[caseId];
      saveLocalStore();
      close();
      if (state.view === "hall") renderHall();
      showStudioToast("已清空本案记录");
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const modal = document.getElementById("ssLogModal");
    if (modal && !modal.hidden) {
      modal.hidden = true;
      state.modalLogCaseId = "";
      if (state.view === "stage") renderStage();
      return;
    }
    if (state.view === "stage" && state.run) {
      state.run.isPaused = !state.run.isPaused;
      renderStage();
    }
  });

  function render() {
    const prevView = lastRenderedView;
    lastRenderedView = state.view;
    if (document.body) {
      document.body.dataset.scenarioView = state.view;
    }
    if (state.view === "hall") renderHall();
    else if (state.view === "briefing") renderBriefing();
    else if (state.view === "stage") renderStage();
    else if (state.view === "ending") renderEnding();
    if (prevView && prevView !== state.view && typeof root.scrollIntoView === "function") {
      const rect = root.getBoundingClientRect();
      if (rect.top < 0 || rect.top > window.innerHeight * 0.65) {
        root.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  initData().then(() => {
    render();
  });
})();
