const form = document.getElementById('entryForm');
const input = document.getElementById('username');
const errorEl = document.getElementById('username-error');
const resumeBox = document.getElementById('resumeBox');
const resumeText = document.getElementById('resumeText');

const savedUser = localStorage.getItem('mentoraUser');
const isOnboarded = localStorage.getItem('mentoraOnboarded') === 'true';

if (savedUser) {
  input.value = savedUser;
  if (isOnboarded) {
    resumeText.textContent = `Local profile: ${savedUser}`;
    resumeBox.hidden = false;
  }
}

input.addEventListener('input', () => {
  if (input.value.trim()) {
    input.removeAttribute('aria-invalid');
    errorEl.textContent = '';
  }
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = input.value.trim();
  if (!name) {
    input.setAttribute('aria-invalid', 'true');
    errorEl.textContent = 'Please enter your name to continue.';
    input.focus();
    return;
  }

  localStorage.setItem('mentoraUser', name);
  if (localStorage.getItem('mentoraOnboarded') === 'true') {
    window.location.href = 'dashboard.html';
  } else {
    window.location.href = 'onboarding.html';
  }
});
