const API = {
  health: '/api/health',
  dashboard: '/api/dashboard',
  tasks: '/api/tasks',
  goals: '/api/goals',
  mood: '/api/mood'
};

const MOOD_MESSAGES = {
  great: 'Great momentum. Keep pushing toward your top priority.',
  good: 'Stable progress. Stay consistent with your daily habits.',
  neutral: 'Neutral state. Pick one concrete task and finish it.',
  low: 'Low energy detected. Focus on one small win today.',
  '😀': 'Great momentum. Keep pushing toward your top priority.',
  '🙂': 'Stable progress. Stay consistent with your daily habits.',
  '😑': 'Neutral state. Pick one concrete task and finish it.',
  '🙁': 'Low energy detected. Focus on one small win today.'
};

const LEGACY_MOOD_MAP = {
  '😀': 'great',
  '🙂': 'good',
  '😑': 'neutral',
  '🙁': 'low'
};

const LESSONS = [
  { t: 'The Power of Micro-Commitments', b: 'Starting small is strategy. Every lasting transformation begins with one tiny, repeated action. The brain responds to proof.' },
  { t: 'Identity Over Goals', b: 'Say "I am someone who shows up daily" rather than "I want to try." Identity-based habits are more durable than outcome-only goals.' },
  { t: 'The 2-Minute Rule', b: 'If a task takes less than 2 minutes, do it immediately. It eliminates decision fatigue and builds action momentum.' },
  { t: 'Eliminate Before You Optimize', b: 'Before adding a new productivity system, remove one distraction consuming your time. Subtraction compounds faster than addition.' },
  { t: 'The Compound Effect', b: 'Small daily improvements compound dramatically over months. Steady consistency outperforms occasional intensity.' },
  { t: 'Rest Is Part of the Plan', b: 'Recovery is discipline, not laziness. Consistent sleep protects focus, judgment, and follow-through.' }
];

const state = {
  tasks: [],
  goals: [],
  userState: {},
  taskFilter: 'all'
};
let profile = {};

document.addEventListener('DOMContentLoaded', () => {
  if (localStorage.getItem('mentoraOnboarded') !== 'true') {
    window.location.href = 'onboarding.html';
    return;
  }

  try {
    profile = JSON.parse(localStorage.getItem('mentoraProfile') || '{}');
  } catch {
    profile = {};
  }

  initGreeting();
  initNav();
  initButtons();
  initDrawer();
  initDialogs();
  initTaskFilters();
  initTableDelegation();
  initMood();
  initPlanSection();
  initInsights();
  initSettings();
  updateReminderBanner();

  checkHealth();
  loadAll();
});

function initGreeting() {
  const name = profile.name || localStorage.getItem('mentoraUser') || '';
  const hour = new Date().getHours();
  const time = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  setText('dash-greeting', name ? `${time}, ${name}` : time);
  setText('sidebar-username', name || 'Command Center');
}

function initNav() {
  document.querySelectorAll('.nav-links a[data-section]').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      navigateTo(link.dataset.section);
      const drawer = document.getElementById('mobile-drawer');
      if (drawer?.open) drawer.close();
    });
  });
}

function initButtons() {
  document.getElementById('retry-load-btn')?.addEventListener('click', refreshData);
  document.querySelectorAll('[data-refresh]').forEach(btn => btn.addEventListener('click', refreshData));
  document.querySelectorAll('[data-open-task]').forEach(btn => btn.addEventListener('click', openAddTask));
  document.querySelectorAll('[data-open-goal]').forEach(btn => btn.addEventListener('click', openAddGoal));
  document.querySelectorAll('[data-goto]').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.goto));
  });
  document.getElementById('reset-onboarding-btn')?.addEventListener('click', resetOnboarding);
  document.getElementById('clear-data-btn')?.addEventListener('click', clearAllData);
}

function navigateTo(id) {
  document.querySelectorAll('main .section').forEach(s => { s.hidden = true; });
  document.querySelectorAll('.nav-links a').forEach(a => a.classList.remove('active'));

  const target = document.getElementById(id);
  if (target) target.hidden = false;

  document.querySelectorAll(`.nav-links a[data-section="${id}"]`).forEach(a => {
    a.classList.add('active');
  });
}

function initDrawer() {
  const drawer = document.getElementById('mobile-drawer');
  const openBtn = document.getElementById('drawer-open-btn');
  const closeBtn = document.getElementById('drawer-close-btn');
  if (!drawer || !openBtn) return;

  openBtn.addEventListener('click', () => {
    drawer.showModal();
    openBtn.setAttribute('aria-expanded', 'true');
  });

  closeBtn?.addEventListener('click', () => drawer.close());
  drawer.addEventListener('close', () => {
    openBtn.setAttribute('aria-expanded', 'false');
  });
}

function initDialogs() {
  const appModal = document.getElementById('app-modal');
  const confirmModal = document.getElementById('confirm-modal');
  const mobileDrawer = document.getElementById('mobile-drawer');

  document.getElementById('modal-close-btn')?.addEventListener('click', closeModal);
  document.getElementById('confirm-close-btn')?.addEventListener('click', () => confirmModal?.close('cancel'));
  document.getElementById('confirm-cancel-btn')?.addEventListener('click', () => confirmModal?.close('cancel'));

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    [appModal, confirmModal, mobileDrawer].forEach(dialog => {
      if (!dialog) return;
      const outside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e); });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e)) dialog.close('cancel');
      });
    });
  }
}

function showConfirmDialog(title, message, confirmLabel = 'Confirm') {
  const dialog = document.getElementById('confirm-modal');
  if (!dialog) return Promise.resolve(false);

  setText('confirm-title', title);
  setText('confirm-message', message);
  const okBtn = document.getElementById('confirm-ok-btn');
  okBtn.textContent = confirmLabel;

  return new Promise((resolve) => {
    const onOk = () => dialog.close('confirm');
    const onClose = () => {
      okBtn.removeEventListener('click', onOk);
      const result = dialog.returnValue === 'confirm';
      dialog.returnValue = '';
      resolve(result);
    };
    okBtn.addEventListener('click', onOk);
    dialog.addEventListener('close', onClose, { once: true });
    dialog.showModal();
  });
}

async function checkHealth() {
  const dots = [document.getElementById('ai-status-dot'), document.getElementById('mobile-status-dot')];
  const texts = [document.getElementById('ai-status-text'), document.getElementById('mobile-status-text')];
  try {
    const key = (sessionStorage.getItem('mentoraGeminiKey') || '').trim();
    const res = await fetch(API.health, {
      headers: key ? { 'x-gemini-api-key': key } : {}
    });
    if (!res.ok) throw new Error('Health check failed');
    const data = await res.json();
    const online = Boolean(data?.ai?.connected);
    const label = data?.ai?.statusText || (online ? 'AI connected' : 'AI offline');
    dots.forEach(d => {
      if (!d) return;
      d.classList.toggle('online', online);
      d.classList.toggle('offline', !online);
    });
    texts.forEach(t => { if (t) t.textContent = label; });
  } catch {
    dots.forEach(d => {
      if (!d) return;
      d.classList.remove('online');
      d.classList.add('offline');
    });
    texts.forEach(t => { if (t) t.textContent = 'Server unreachable'; });
  }
}

async function loadAll() {
  showLoader(true);
  hideError();
  try {
    const data = await fetchJSON(API.dashboard);
    state.tasks = data.tasks || [];
    state.goals = data.goals || [];
    state.userState = data.userState || {};
    renderAll();
    applyLatestMood(data.latestMood);
  } catch (err) {
    console.error('Load error:', err);
    showError('Cannot reach the Mentora server. Check that the backend is running and try again.');
  }
  showLoader(false);
}

function refreshData() {
  checkHealth();
  loadAll();
}

function renderAll() {
  renderStats();
  renderFilteredTasks();
  renderGoalsTable('goals-tbody', 'goals-count', state.goals, true);
  renderTasksTable('dash-tasks-tbody', 'dash-tasks-count', state.tasks.slice(0, 5), false);
  renderGoalsTable('dash-goals-tbody', 'dash-goals-count', state.goals.filter(g => g.status === 'active').slice(0, 5), false);
  updateReminderBanner();
}

function updateReminderBanner() {
  const banner = document.getElementById('daily-reminder-banner');
  if (!banner) return;
  const enabled = profile?.settings?.remind !== false;
  banner.hidden = !enabled;
}

function renderStats() {
  const s = state.userState;
  setText('stat-consistency', `${s.consistencyScore ?? 0}%`);
  setText('stat-streak', s.streak ?? 0);
  setText('stat-missed', s.failureDays ?? 0);
  setText('stat-active', `${s.totalCompletedDays ?? 0}/30`);
}

function initTaskFilters() {
  document.querySelectorAll('[data-task-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-task-filter]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.taskFilter = btn.dataset.taskFilter;
      renderFilteredTasks();
    });
  });
}

function renderFilteredTasks() {
  let filtered = state.tasks;
  if (state.taskFilter === 'pending') {
    filtered = state.tasks.filter(t => t.status !== 'done' && t.status !== 'archived');
  } else if (state.taskFilter === 'done') {
    filtered = state.tasks.filter(t => t.status === 'done');
  }
  renderTasksTable('tasks-tbody', 'tasks-count', filtered, true);
}

function renderTasksTable(tbodyId, countId, tasks, showDue) {
  const tbody = document.getElementById(tbodyId);
  const count = document.getElementById(countId);
  if (!tbody) return;
  if (count) count.textContent = tasks.length;

  if (tasks.length === 0) {
    const cols = showDue ? 5 : 4;
    tbody.innerHTML = `<tr><td colspan="${cols}"><div class="empty-state">No tasks found. Add a task to start tracking execution.</div></td></tr>`;
    return;
  }

  tbody.innerHTML = tasks.map(t => `
    <tr>
      <td class="cell-title">
        <div>${escHtml(t.title)}</div>
        ${t.description ? `<div class="cell-desc">${escHtml(t.description)}</div>` : ''}
      </td>
      <td>${statusBadge(t.status)}</td>
      <td>${priorityBadge(t.priority)}</td>
      ${showDue ? `<td class="cell-muted">${escHtml(fmtDate(t.due_date))}</td>` : ''}
      <td>
        <div class="row-actions">
          <button type="button" class="btn-action" data-action="toggle-task" data-id="${t.id}" data-status="${escHtml(t.status)}">
            ${t.status === 'done' ? 'Undo' : 'Done'}
          </button>
          <button type="button" class="btn-action danger" data-action="delete-task" data-id="${t.id}" aria-label="Delete task">Delete</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function renderGoalsTable(tbodyId, countId, goals, showStatus) {
  const tbody = document.getElementById(tbodyId);
  const count = document.getElementById(countId);
  if (!tbody) return;
  if (count) count.textContent = goals.length;

  if (goals.length === 0) {
    const cols = showStatus ? 5 : 4;
    tbody.innerHTML = `<tr><td colspan="${cols}"><div class="empty-state">No goals or habits yet. Add one to build daily momentum.</div></td></tr>`;
    return;
  }

  tbody.innerHTML = goals.map(g => {
    const scheduleText = g.type === 'habit'
      ? (g.frequency || 'daily')
      : (g.target_date ? fmtDate(g.target_date) : '--');

    return `
      <tr>
        <td class="cell-title">
          <div>${escHtml(g.title)}</div>
          ${g.description ? `<div class="cell-desc">${escHtml(g.description)}</div>` : ''}
        </td>
        <td>${typeBadge(g.type)}</td>
        <td class="cell-muted cell-schedule">${escHtml(scheduleText)}</td>
        ${showStatus ? `<td>${statusBadge(g.status)}</td>` : ''}
        <td>
          <div class="row-actions">
            ${g.status === 'active'
              ? `<button type="button" class="btn-action" data-action="complete-goal" data-id="${g.id}">Done</button>`
              : `<button type="button" class="btn-action" data-action="activate-goal" data-id="${g.id}">Reactivate</button>`}
            ${g.type === 'habit' && g.status === 'active'
              ? `<button type="button" class="btn-action accent" data-action="log-habit" data-id="${g.id}">Log</button>`
              : ''}
            <button type="button" class="btn-action danger" data-action="delete-goal" data-id="${g.id}" aria-label="Delete goal">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function initTableDelegation() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = Number.parseInt(btn.dataset.id, 10);
    if (!id) return;

    if (action === 'toggle-task') toggleTask(id, btn.dataset.status);
    else if (action === 'delete-task') deleteTask(id);
    else if (action === 'complete-goal') updateGoalStatus(id, 'completed', 'Goal marked completed.');
    else if (action === 'activate-goal') updateGoalStatus(id, 'active', 'Goal reactivated.');
    else if (action === 'log-habit') logHabit(id);
    else if (action === 'delete-goal') deleteGoal(id);
  });
}

function openAddTask() {
  setText('modal-title', 'New Task');
  document.getElementById('modal-body').innerHTML = `
    <form id="add-task-form" class="modal-form" novalidate>
      <div class="form-group">
        <label class="form-label" for="f-task-title">Title <span aria-hidden="true">*</span></label>
        <input id="f-task-title" class="input" placeholder="e.g. Complete project report" maxlength="200" required autofocus />
        <div id="f-task-error" class="form-error" role="alert"></div>
      </div>
      <div class="form-group">
        <label class="form-label" for="f-task-desc">Description</label>
        <textarea id="f-task-desc" class="textarea" placeholder="Optional details..." maxlength="1000"></textarea>
      </div>
      <div class="form-row-2">
        <div class="form-group">
          <label class="form-label" for="f-task-priority">Priority</label>
          <select id="f-task-priority" class="select">
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="low">Low</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="f-task-due">Due Date</label>
          <input id="f-task-due" class="input" type="date" />
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="modal-cancel-btn">Cancel</button>
        <button type="submit" class="btn btn-primary" id="task-submit-btn">Add Task</button>
      </div>
    </form>`;

  openModal();
  document.getElementById('modal-cancel-btn')?.addEventListener('click', closeModal);
  document.getElementById('add-task-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await submitAddTask();
  });
}

async function submitAddTask() {
  const titleEl = document.getElementById('f-task-title');
  const errorEl = document.getElementById('f-task-error');
  const title = titleEl?.value.trim();
  const desc = document.getElementById('f-task-desc')?.value.trim();
  const priority = document.getElementById('f-task-priority')?.value;
  const due_date = document.getElementById('f-task-due')?.value;

  if (!title) {
    titleEl?.setAttribute('aria-invalid', 'true');
    if (errorEl) errorEl.textContent = 'Please enter a task title.';
    titleEl?.focus();
    return;
  }

  const btn = document.getElementById('task-submit-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Adding...'; }

  try {
    const res = await fetch(API.tasks, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description: desc || null, priority, due_date: due_date || null })
    });
    if (!res.ok) throw new Error(await res.text());
    closeModal();
    toast('Task added.', 'success');
    await loadAll();
  } catch {
    toast('Failed to add task.', 'error');
    if (btn) { btn.disabled = false; btn.textContent = 'Add Task'; }
  }
}

function openAddGoal() {
  setText('modal-title', 'New Goal / Habit');
  document.getElementById('modal-body').innerHTML = `
    <form id="add-goal-form" class="modal-form" novalidate>
      <div class="form-group">
        <label class="form-label" for="f-goal-title">Title <span aria-hidden="true">*</span></label>
        <input id="f-goal-title" class="input" placeholder="e.g. Exercise every morning" maxlength="200" required autofocus />
        <div id="f-goal-error" class="form-error" role="alert"></div>
      </div>
      <div class="form-group">
        <label class="form-label" for="f-goal-desc">Description</label>
        <textarea id="f-goal-desc" class="textarea" placeholder="Optional details..." maxlength="1000"></textarea>
      </div>
      <div class="form-row-2">
        <div class="form-group">
          <label class="form-label" for="f-goal-type">Type</label>
          <select id="f-goal-type" class="select">
            <option value="goal">Goal</option>
            <option value="habit">Habit</option>
          </select>
        </div>
        <div class="form-group" id="f-freq-group" hidden>
          <label class="form-label" for="f-goal-freq">Frequency</label>
          <select id="f-goal-freq" class="select">
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>
        <div class="form-group" id="f-date-group">
          <label class="form-label" for="f-goal-date">Target Date</label>
          <input id="f-goal-date" class="input" type="date" />
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="modal-cancel-btn">Cancel</button>
        <button type="submit" class="btn btn-primary" id="goal-submit-btn">Add Goal</button>
      </div>
    </form>`;

  openModal();
  document.getElementById('modal-cancel-btn')?.addEventListener('click', closeModal);
  const typeSelect = document.getElementById('f-goal-type');
  typeSelect?.addEventListener('change', () => {
    const isHabit = typeSelect.value === 'habit';
    document.getElementById('f-freq-group').hidden = !isHabit;
    document.getElementById('f-date-group').hidden = isHabit;
  });

  document.getElementById('add-goal-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await submitAddGoal();
  });
}

async function submitAddGoal() {
  const titleEl = document.getElementById('f-goal-title');
  const errorEl = document.getElementById('f-goal-error');
  const title = titleEl?.value.trim();
  const desc = document.getElementById('f-goal-desc')?.value.trim();
  const type = document.getElementById('f-goal-type')?.value;
  const frequency = type === 'habit' ? document.getElementById('f-goal-freq')?.value : null;
  const target_date = type !== 'habit' ? document.getElementById('f-goal-date')?.value : null;

  if (!title) {
    titleEl?.setAttribute('aria-invalid', 'true');
    if (errorEl) errorEl.textContent = 'Please enter a title.';
    titleEl?.focus();
    return;
  }

  const btn = document.getElementById('goal-submit-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Adding...'; }

  try {
    const res = await fetch(API.goals, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description: desc || null, type, frequency, target_date: target_date || null })
    });
    if (!res.ok) throw new Error(await res.text());
    closeModal();
    toast('Goal added.', 'success');
    await loadAll();
  } catch {
    toast('Failed to add goal.', 'error');
    if (btn) { btn.disabled = false; btn.textContent = 'Add Goal'; }
  }
}

async function toggleTask(id, current) {
  const newStatus = current === 'done' ? 'pending' : 'done';
  try {
    const res = await fetch(`${API.tasks}/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });
    if (!res.ok) throw new Error();
    toast(newStatus === 'done' ? 'Task completed.' : 'Task marked pending.', 'success');
    await loadAll();
  } catch {
    toast('Failed to update task.', 'error');
  }
}

async function deleteTask(id) {
  const confirmed = await showConfirmDialog('Delete Task', 'Are you sure you want to delete this task? This cannot be undone.', 'Delete');
  if (!confirmed) return;

  try {
    const res = await fetch(`${API.tasks}/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error();
    toast('Task deleted.', 'success');
    await loadAll();
  } catch {
    toast('Failed to delete task.', 'error');
  }
}

async function updateGoalStatus(id, status, successMsg) {
  try {
    const res = await fetch(`${API.goals}/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    if (!res.ok) throw new Error();
    toast(successMsg, 'success');
    await loadAll();
  } catch {
    toast('Failed to update goal.', 'error');
  }
}

async function deleteGoal(id) {
  const confirmed = await showConfirmDialog('Delete Goal / Habit', 'Delete this item and its habit log history?', 'Delete');
  if (!confirmed) return;

  try {
    const res = await fetch(`${API.goals}/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error();
    toast('Goal deleted.', 'success');
    await loadAll();
  } catch {
    toast('Failed to delete goal.', 'error');
  }
}

async function logHabit(id) {
  try {
    const res = await fetch(`${API.goals}/${id}/log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: '' })
    });
    if (!res.ok) throw new Error();
    toast('Habit logged for today.', 'success');
    await loadAll();
  } catch {
    toast('Failed to log habit.', 'error');
  }
}

function initMood() {
  document.querySelectorAll('.mood-btn').forEach(btn => {
    btn.addEventListener('click', () => selectMood(btn));
  });
}

function applyLatestMood(latest) {
  if (!latest || !latest.mood) return;
  const normalized = LEGACY_MOOD_MAP[latest.mood] || latest.mood;
  const matchingBtn = [...document.querySelectorAll('.mood-btn')].find(b => b.dataset.mood === normalized);
  if (matchingBtn) {
    document.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('selected'));
    matchingBtn.classList.add('selected');
  }
  const el = document.getElementById('mood-response');
  if (el && MOOD_MESSAGES[latest.mood]) {
    el.textContent = MOOD_MESSAGES[latest.mood];
    el.hidden = false;
  }
}

async function selectMood(btn) {
  const mood = btn.dataset.mood;
  document.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  const el = document.getElementById('mood-response');
  if (el) {
    el.textContent = MOOD_MESSAGES[mood] || '';
    el.hidden = false;
  }
  try {
    const res = await fetch(API.mood, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mood })
    });
    if (!res.ok) throw new Error();
    toast('Mood saved.', 'success');
  } catch {
    toast('Could not save mood to server.', 'error');
  }
}

function initPlanSection() {
  const plan = profile.selectedPlan || 'easy';
  const planMeta = {
    easy: { label: 'Foundation (Easy)', desc: 'Build core habits gently. One new habit per week with sustainable pacing.' },
    intermediate: { label: 'Momentum (Intermediate)', desc: 'Run 3 habits simultaneously with structured daily blocks and check-ins.' },
    advanced: { label: 'Transformation (Advanced)', desc: 'Full routine overhaul with strict daily accountability and high output.' }
  };
  const meta = planMeta[plan] || planMeta.easy;
  setText('plan-badge-label', meta.label);
  setText('plan-description', meta.desc);

  const grid = document.getElementById('plan-tracker');
  if (!grid) return;

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('mentora_tracker') || '{}'); } catch { saved = {}; }

  grid.innerHTML = '';
  let doneCount = 0;
  let missedCount = 0;

  for (let i = 1; i <= 30; i++) {
    const key = 'day' + i;
    const val = saved[key];
    if (val === 'done') doneCount++;
    if (val === 'missed') missedCount++;

    const el = document.createElement('button');
    el.type = 'button';
    el.className = 't-day' + (val === 'done' ? ' done' : val === 'missed' ? ' missed' : '') + (i === 1 ? ' today' : '');
    el.setAttribute('aria-label', `Day ${i}${val ? ' (' + val + ')' : ''}`);
    el.textContent = val === 'done' ? 'Done' : val === 'missed' ? 'Miss' : String(i);
    el.addEventListener('click', () => {
      const cur = saved[key];
      if (!cur) saved[key] = 'done';
      else if (cur === 'done') saved[key] = 'missed';
      else delete saved[key];
      localStorage.setItem('mentora_tracker', JSON.stringify(saved));
      initPlanSection();
    });
    grid.appendChild(el);
  }

  setText('plan-tracker-summary', `${doneCount} done / ${missedCount} missed / ${30 - doneCount - missedCount} remaining`);
}

function initInsights() {
  const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
  const lesson = LESSONS[dayOfYear % LESSONS.length];
  setText('insight-title', lesson.t);
  setText('insight-body', lesson.b);

  const strengths = [];
  const weaknesses = [];
  if (profile.interests?.length >= 4) strengths.push('Broad curiosity');
  if (Number.parseInt(profile.water || 0, 10) >= 6) strengths.push('Good hydration habits');
  if (Number.parseInt(profile.pages || 0, 10) >= 5) strengths.push('Consistent reading habit');
  if (profile.wakeTime && profile.wakeTime <= '07:30') strengths.push('Early riser routine');
  if (profile.selectedPlan === 'advanced') strengths.push('High ambition level');
  if (strengths.length === 0) strengths.push('Clean slate ready to build from scratch');

  if (Number.parseInt(profile.screenTime || 0, 10) > 5) weaknesses.push(`High screen time (${profile.screenTime}h/day)`);
  if (Number.parseInt(profile.water || 0, 10) < 5) weaknesses.push('Below optimal water intake');
  if (Number.parseInt(profile.pages || 0, 10) < 3) weaknesses.push('Minimal daily reading');
  if (profile.problem) weaknesses.push(profile.problem);
  if (weaknesses.length === 0) weaknesses.push('Continue daily tracking to identify trends');

  const sEl = document.getElementById('insight-strengths');
  const wEl = document.getElementById('insight-weaknesses');
  if (sEl) sEl.innerHTML = strengths.map(s => `<div class="sw-item">${escHtml(s)}</div>`).join('');
  if (wEl) wEl.innerHTML = weaknesses.map(w => `<div class="sw-item">${escHtml(w)}</div>`).join('');

  const screenTime = Number.parseInt(profile.screenTime || 0, 10);
  setText('pattern-dash-title', screenTime > 6 ? 'High digital consumption detected' : 'Baseline established');
  setText(
    'pattern-dash-body',
    screenTime > 6
      ? `${screenTime}h of screen time is your largest bottleneck. Replace 1 hour of passive scrolling with focused execution each day.`
      : 'Your starting baseline is manageable. Complete tasks and log habits daily so Mentora can track your streaks.'
  );
}

function initSettings() {
  const settings = profile.settings || {};
  const adaptive = document.getElementById('ds-adaptive');
  const strict = document.getElementById('ds-strict');
  const remind = document.getElementById('ds-remind');

  if (adaptive) adaptive.checked = settings.adaptive !== false;
  if (strict) strict.checked = settings.strict === true;
  if (remind) remind.checked = settings.remind !== false;

  [adaptive, strict, remind].forEach(el => {
    el?.addEventListener('change', saveSettings);
  });

  const profEl = document.getElementById('settings-profile');
  if (profEl && profile.name) {
    const items = [
      { label: 'Name', value: profile.name },
      profile.age ? { label: 'Age', value: profile.age } : null,
      profile.role ? { label: 'Role', value: profile.role } : null,
      profile.selectedPlan ? { label: 'Plan', value: profile.selectedPlan.charAt(0).toUpperCase() + profile.selectedPlan.slice(1) } : null,
      profile.interests?.length ? { label: 'Interests', value: profile.interests.join(', ') } : null
    ].filter(Boolean);

    profEl.innerHTML = items.map(item => `
      <div class="profile-item">
        <span>${escHtml(item.label)}</span>
        <strong>${escHtml(item.value)}</strong>
      </div>
    `).join('');
  } else if (profEl) {
    profEl.innerHTML = '<span class="profile-empty">No local profile data. <a href="onboarding.html" class="profile-link">Run onboarding</a></span>';
  }

  const keyForm = document.getElementById('settings-gemini-form');
  const keyInput = document.getElementById('settings-gemini-key');
  const keyClearBtn = document.getElementById('settings-gemini-clear');
  if (keyInput) keyInput.value = sessionStorage.getItem('mentoraGeminiKey') || '';

  keyForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = keyInput?.value.trim() || '';
    if (!val) {
      sessionStorage.removeItem('mentoraGeminiKey');
      toast('Session API key cleared.', 'success');
    } else {
      sessionStorage.setItem('mentoraGeminiKey', val);
      toast('Gemini API key saved for this session.', 'success');
    }
    checkHealth();
  });

  keyClearBtn?.addEventListener('click', () => {
    sessionStorage.removeItem('mentoraGeminiKey');
    if (keyInput) keyInput.value = '';
    toast('Session API key cleared.', 'success');
    checkHealth();
  });
}

function saveSettings() {
  profile.settings = {
    adaptive: document.getElementById('ds-adaptive')?.checked,
    strict: document.getElementById('ds-strict')?.checked,
    remind: document.getElementById('ds-remind')?.checked
  };
  localStorage.setItem('mentoraProfile', JSON.stringify(profile));
  updateReminderBanner();
  toast('Settings saved.', 'success');
}

async function resetOnboarding() {
  const confirmed = await showConfirmDialog(
    'Redo Onboarding',
    'Restart the onboarding wizard? Your tasks and goals stored in the database will be kept.',
    'Restart'
  );
  if (!confirmed) return;
  localStorage.removeItem('mentoraOnboarded');
  localStorage.removeItem('mentoraProfile');
  localStorage.removeItem('mentora_tracker');
  window.location.href = 'onboarding.html';
}

async function clearAllData() {
  const confirmed = await showConfirmDialog(
    'Clear Local Profile',
    'Clear your local profile and 30-day board from this browser? Database tasks and goals remain intact.',
    'Clear Data'
  );
  if (!confirmed) return;
  localStorage.clear();
  window.location.href = 'index.html';
}

function openModal() {
  const dialog = document.getElementById('app-modal');
  if (dialog && !dialog.open) dialog.showModal();
}

function closeModal() {
  const dialog = document.getElementById('app-modal');
  if (dialog?.open) dialog.close();
}

let toastTimer;
function toast(msg, type = '') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.className = `toast ${type} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
}

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

function showLoader(v) {
  const el = document.getElementById('loading-bar');
  if (el) el.hidden = !v;
}

function showError(msg) {
  const el = document.getElementById('dash-error');
  const txt = document.getElementById('dash-error-text');
  if (el && txt) {
    txt.textContent = msg;
    el.hidden = false;
  }
}

function hideError() {
  const el = document.getElementById('dash-error');
  if (el) el.hidden = true;
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val ?? '--';
}

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtDate(d) {
  if (!d) return '--';
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return String(d);
  return parsed.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
}

function statusBadge(s) {
  const m = { pending: 'badge-pending', done: 'badge-done', in_progress: 'badge-progress', active: 'badge-active', completed: 'badge-completed' };
  const label = (s || '--').replace('_', ' ');
  return `<span class="badge ${m[s] || 'badge-low'}">${escHtml(label)}</span>`;
}

function priorityBadge(p) {
  const m = { high: 'badge-high', medium: 'badge-medium', low: 'badge-low' };
  return `<span class="badge ${m[p] || 'badge-low'}">${escHtml(p || '--')}</span>`;
}

function typeBadge(t) {
  const m = { goal: 'badge-goal', habit: 'badge-habit' };
  return `<span class="badge ${m[t] || 'badge-low'}">${escHtml(t || '--')}</span>`;
}
