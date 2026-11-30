const TOTAL_PHASES = 9;
let currentPhase = 1;
let habitTableBuilt = false;

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const profile = {
  name: '', age: '', role: '', bio: '',
  screenTime: '', water: '', pages: '', wakeTime: '07:00', problem: '',
  interests: [],
  weeklyHabits: {},
  selectedPlan: '',
  trackerDays: {},
  settings: {}
};

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderDots() {
  const wrap = document.getElementById('phaseDots');
  wrap.innerHTML = '';
  for (let i = 1; i <= TOTAL_PHASES; i++) {
    const d = document.createElement('div');
    d.className = 'dot' + (i < currentPhase ? ' done' : (i === currentPhase ? ' active' : ''));
    wrap.appendChild(d);
  }
  document.getElementById('phaseLabel').textContent = `Phase ${currentPhase} of ${TOTAL_PHASES}`;
}

function showPhase(n) {
  document.querySelectorAll('.stage').forEach(s => { s.hidden = true; });
  const el = document.getElementById('phase-' + n);
  if (el) {
    el.hidden = false;
    const heading = el.querySelector('h1');
    if (heading) heading.focus();
  }
  currentPhase = n;
  renderDots();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function clearPhaseError(p) {
  const err = document.getElementById('err-' + p);
  if (err) err.textContent = '';
}

function setInvalid(id, isInvalid) {
  const el = document.getElementById(id);
  if (!el) return;
  if (isInvalid) el.setAttribute('aria-invalid', 'true');
  else el.removeAttribute('aria-invalid');
}

function validatePhase(p) {
  clearPhaseError(p);
  if (p === 1) {
    const nameEl = document.getElementById('p1-name');
    const ageEl = document.getElementById('p1-age');
    const n = nameEl.value.trim();
    const a = Number.parseInt(ageEl.value.trim(), 10);
    setInvalid('p1-name', !n);
    setInvalid('p1-age', !Number.isInteger(a) || a < 10 || a > 120);

    if (!n) {
      document.getElementById('err-1').textContent = 'Please enter your name.';
      nameEl.focus();
      return false;
    }
    if (!Number.isInteger(a) || a < 10 || a > 120) {
      document.getElementById('err-1').textContent = 'Please enter a valid age between 10 and 120.';
      ageEl.focus();
      return false;
    }
  }
  if (p === 2) {
    const screen = document.getElementById('p2-screen').value;
    if (screen !== '' && (Number(screen) < 0 || Number(screen) > 24)) {
      setInvalid('p2-screen', true);
      document.getElementById('err-2').textContent = 'Screen time must be between 0 and 24 hours.';
      document.getElementById('p2-screen').focus();
      return false;
    }
    setInvalid('p2-screen', false);
  }
  if (p === 6 && !profile.selectedPlan) {
    document.getElementById('err-6').textContent = 'Please select a 30-day plan to continue.';
    return false;
  }
  return true;
}

function collectPhase(p) {
  if (p === 1) {
    profile.name = document.getElementById('p1-name').value.trim();
    profile.age = document.getElementById('p1-age').value.trim();
    profile.role = document.getElementById('p1-role').value;
    profile.bio = document.getElementById('p1-bio').value.trim();
  }
  if (p === 2) {
    profile.screenTime = document.getElementById('p2-screen').value;
    profile.water = document.getElementById('p2-water').value;
    profile.pages = document.getElementById('p2-pages').value;
    profile.wakeTime = document.getElementById('p2-wake').value || '07:00';
    profile.problem = document.getElementById('p2-problem').value;
  }
  if (p === 3) {
    profile.interests = [...document.querySelectorAll('#interest-chips .chip.selected')].map(c => c.dataset.val);
  }
  if (p === 4) {
    DAYS.forEach(day => {
      profile.weeklyHabits[day] = {
        wake: document.getElementById('ht-wake-' + day)?.value || '',
        study: document.getElementById('ht-study-' + day)?.value || '',
        workout: document.getElementById('ht-workout-' + day)?.value || '',
        free: document.getElementById('ht-free-' + day)?.value || ''
      };
    });
  }
  if (p === 9) {
    profile.settings = {
      adaptive: document.getElementById('tog-adaptive').checked,
      strict: document.getElementById('tog-strict').checked,
      remind: document.getElementById('tog-remind').checked
    };
  }
}

function nextPhase(from) {
  if (!validatePhase(from)) return;
  collectPhase(from);
  if (from === 1) prepPhase4();
  if (from === 4) prepPhase5();
  if (from === 6) prepPhase7();
  if (from === 7) prepPhase8();
  if (from === 8) prepPhase9();
  showPhase(from + 1);
}

function prevPhase(from) {
  collectPhase(from);
  showPhase(from - 1);
}

function prepPhase4() {
  if (habitTableBuilt) return;
  const tbody = document.getElementById('habitTableBody');
  tbody.innerHTML = DAYS.map(day => `
    <tr>
      <td class="day-label">${day.slice(0, 3)}</td>
      <td><input id="ht-wake-${day}" type="time" value="${escHtml(profile.wakeTime || '07:00')}" aria-label="${day} wake time" /></td>
      <td><input id="ht-study-${day}" type="number" placeholder="2" min="0" max="16" aria-label="${day} study hours" /></td>
      <td><input id="ht-workout-${day}" type="text" placeholder="30 min" aria-label="${day} workout" /></td>
      <td><input id="ht-free-${day}" type="text" placeholder="2h" aria-label="${day} free time" /></td>
    </tr>
  `).join('');
  habitTableBuilt = true;
}

function prepPhase5() {
  collectPhase(3);
  const screen = Number.parseInt(profile.screenTime, 10) || 6;
  const water = Number.parseInt(profile.water, 10) || 3;
  const pages = Number.parseInt(profile.pages, 10) || 0;

  const oldItems = [
    `Screen time: ${screen}h daily`,
    `Water intake: ${water} glasses/day`,
    `Reading: ${pages} pages/day`,
    profile.problem ? `Bottleneck: ${profile.problem}` : 'No structured direction yet',
    'Inconsistent daily execution'
  ];
  const newItems = [
    `Screen time under ${Math.max(2, screen - 2)}h`,
    '8+ glasses of water daily',
    '20+ pages read every day',
    'Clear, tracked daily goals',
    `Consistent wake time: ${profile.wakeTime || '07:00'}`
  ];

  document.getElementById('old-you-list').innerHTML = oldItems
    .map(t => `<div class="transform-item"><span>-</span><span>${escHtml(t)}</span></div>`)
    .join('');
  document.getElementById('new-you-list').innerHTML = newItems
    .map(t => `<div class="transform-item positive"><span>+</span><span>${escHtml(t)}</span></div>`)
    .join('');

  const quotes = [
    'Discipline is choosing what you want most over what you want now.',
    'You do not rise to the level of your goals. You fall to the level of your systems.',
    'The cost of discipline is always less than the pain of regret.',
    'Consistency compounds faster than occasional intensity.'
  ];
  document.getElementById('transform-quote').textContent = quotes[Math.floor(Math.random() * quotes.length)];
  document.getElementById('transform-sub').textContent = `${profile.name || 'Friend'}, your baseline is set. Now the daily work begins.`;
}

function selectPlan(card) {
  document.querySelectorAll('.plan-card').forEach(c => {
    c.classList.remove('selected');
    c.setAttribute('aria-pressed', 'false');
  });
  card.classList.add('selected');
  card.setAttribute('aria-pressed', 'true');
  profile.selectedPlan = card.dataset.plan;
  clearPhaseError(6);
}

function prepPhase7() {
  const grid = document.getElementById('trackerGrid');
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('mentora_tracker') || '{}'); } catch { saved = {}; }
  profile.trackerDays = saved;
  grid.innerHTML = '';

  for (let i = 1; i <= 30; i++) {
    const key = 'day' + i;
    const el = document.createElement('button');
    el.type = 'button';
    const state = saved[key];
    el.className = 'tracker-day' + (state === 'done' ? ' completed' : state === 'missed' ? ' missed' : '') + (i === 1 ? ' today' : '');
    el.setAttribute('aria-label', `Day ${i}${state ? ' (' + state + ')' : ''}`);
    el.textContent = state === 'done' ? 'Done' : state === 'missed' ? 'Miss' : String(i);
    el.addEventListener('click', () => {
      const cur = profile.trackerDays[key];
      if (!cur) profile.trackerDays[key] = 'done';
      else if (cur === 'done') profile.trackerDays[key] = 'missed';
      else delete profile.trackerDays[key];
      localStorage.setItem('mentora_tracker', JSON.stringify(profile.trackerDays));
      prepPhase7();
    });
    grid.appendChild(el);
  }
}

function prepPhase8() {
  const lessons = [
    { t: 'The Power of Micro-Commitments', b: 'Starting small is strategy. Every lasting change begins with one tiny, repeated action that builds proof.' },
    { t: 'Identity Over Goals', b: 'Identity-based habits outlast outcome-based goals. Focus on becoming the person who shows up daily.' },
    { t: 'The 2-Minute Rule', b: 'If a task takes less than 2 minutes, do it immediately to eliminate decision fatigue.' },
    { t: 'Eliminate Before You Optimize', b: 'Before adding a new system, remove one distraction that consumes your attention.' }
  ];
  const l = lessons[Math.floor(Math.random() * lessons.length)];
  document.getElementById('lesson-title').textContent = l.t;
  document.getElementById('lesson-body').textContent = l.b;

  const screen = Number.parseInt(profile.screenTime, 10) || 0;
  if (screen > 6) {
    document.getElementById('pattern-title').textContent = 'High digital consumption detected';
    document.getElementById('pattern-body').textContent = `${screen}h of daily screen time is your biggest bottleneck. Replace 1h with focused deep work.`;
  } else {
    document.getElementById('pattern-title').textContent = 'Solid starting baseline';
    document.getElementById('pattern-body').textContent = 'Your baseline habits give you room to build steady momentum over the next 30 days.';
  }
}

function prepPhase9() {
  const strengths = [];
  const weaknesses = [];
  if (profile.interests.length >= 4) strengths.push('Broad curiosity');
  if ((Number.parseInt(profile.water, 10) || 0) >= 6) strengths.push('Good hydration');
  if ((Number.parseInt(profile.pages, 10) || 0) >= 5) strengths.push('Existing reading habit');
  if (profile.wakeTime && profile.wakeTime <= '07:30') strengths.push('Early riser schedule');
  if (strengths.length === 0) strengths.push('Clean slate ready to build');

  if ((Number.parseInt(profile.screenTime, 10) || 0) > 5) weaknesses.push('High screen time');
  if ((Number.parseInt(profile.water, 10) || 0) < 5) weaknesses.push('Low water intake');
  if ((Number.parseInt(profile.pages, 10) || 0) < 3) weaknesses.push('Minimal daily reading');
  if (profile.problem) weaknesses.push(profile.problem);
  if (weaknesses.length === 0) weaknesses.push('Build consistent daily tracking');

  document.getElementById('strengths-list').innerHTML = strengths
    .map(s => `<div class="sw-item">${escHtml(s)}</div>`).join('');
  document.getElementById('weaknesses-list').innerHTML = weaknesses
    .map(w => `<div class="sw-item">${escHtml(w)}</div>`).join('');
}

async function finishOnboarding() {
  collectPhase(9);
  clearPhaseError(9);

  const finishBtn = document.getElementById('finish-btn');
  finishBtn.disabled = true;
  finishBtn.textContent = 'Setting up workspace...';

  localStorage.setItem('mentoraUser', profile.name);
  localStorage.setItem('mentoraProfile', JSON.stringify(profile));
  localStorage.setItem('mentoraOnboarded', 'true');

  const goalMap = {
    'Learning': { title: 'Daily Learning Block', type: 'habit', frequency: 'daily' },
    'Workout': { title: 'Daily Workout', type: 'habit', frequency: 'daily' },
    'Reading': { title: 'Read 20 pages/day', type: 'habit', frequency: 'daily' },
    'Journaling': { title: 'Evening Journaling', type: 'habit', frequency: 'daily' },
    'Meditation': { title: 'Morning Meditation', type: 'habit', frequency: 'daily' },
    'Coding': { title: '1hr Deep Coding Session', type: 'habit', frequency: 'daily' },
    'Finance': { title: 'Track Daily Expenses', type: 'habit', frequency: 'daily' }
  };

  const goalsToCreate = profile.interests.filter(i => goalMap[i]).map(i => goalMap[i]);

  try {
    if (goalsToCreate.length > 0) {
      const existingRes = await fetch('/api/goals');
      const existingGoals = existingRes.ok ? await existingRes.json() : [];
      const existingTitles = new Set(existingGoals.map(g => g.title.toLowerCase()));

      await Promise.all(
        goalsToCreate
          .filter(g => !existingTitles.has(g.title.toLowerCase()))
          .map(g => fetch('/api/goals', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(g)
          }))
      );
    }
    window.location.href = 'dashboard.html';
  } catch (err) {
    console.error('Goal creation warning:', err);
    window.location.href = 'dashboard.html';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('#interest-chips .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const selected = chip.classList.toggle('selected');
      chip.setAttribute('aria-pressed', String(selected));
    });
  });

  document.querySelectorAll('.plan-card').forEach(card => {
    card.addEventListener('click', () => selectPlan(card));
  });

  document.querySelectorAll('[data-next]').forEach(btn => {
    btn.addEventListener('click', () => nextPhase(Number.parseInt(btn.dataset.next, 10)));
  });

  document.querySelectorAll('[data-prev]').forEach(btn => {
    btn.addEventListener('click', () => prevPhase(Number.parseInt(btn.dataset.prev, 10)));
  });

  document.getElementById('finish-btn')?.addEventListener('click', finishOnboarding);

  const existingName = localStorage.getItem('mentoraUser');
  if (existingName) {
    document.getElementById('p1-name').value = existingName;
  }

  renderDots();
  prepPhase4();
  showPhase(1);
});
