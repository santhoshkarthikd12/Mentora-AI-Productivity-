let activeSessionId = null;
let sessions = [];
let isSending = false;

const chatBox = document.getElementById('chatBox');
const chatContainer = document.getElementById('chatContainer');
const welcomeState = document.getElementById('welcomeState');
const userInput = document.getElementById('userInput');
const sendBtn = document.getElementById('sendBtn');
const chatForm = document.getElementById('chatForm');

const SESSION_KEY_STORAGE = 'mentoraGeminiKey';

function getSessionGeminiKey() {
  return (sessionStorage.getItem(SESSION_KEY_STORAGE) || '').trim();
}

function getAIHeaders(extra = {}) {
  const headers = { ...extra };
  const key = getSessionGeminiKey();
  if (key) headers['x-gemini-api-key'] = key;
  return headers;
}

document.addEventListener('DOMContentLoaded', () => {
  const userName = localStorage.getItem('mentoraUser');
  if (userName) {
    document.getElementById('mentoraTitle').textContent = `Hey, ${userName}`;
  }

  initDrawer();
  initApiKeyDialog();
  initConfirmDialogFallback();
  initPromptChips();
  initComposer();
  initActions();

  checkAIHealth();
  loadSessions();
});

function initActions() {
  document.getElementById('new-chat-btn')?.addEventListener('click', startNewChat);
  document.getElementById('mobile-new-chat-btn')?.addEventListener('click', () => {
    startNewChat();
    document.getElementById('sessions-drawer')?.close();
  });

  document.getElementById('clear-all-btn')?.addEventListener('click', clearAllSessions);
  document.getElementById('mobile-clear-all-btn')?.addEventListener('click', () => {
    document.getElementById('sessions-drawer')?.close();
    clearAllSessions();
  });
}

function initDrawer() {
  const drawer = document.getElementById('sessions-drawer');
  const openBtn = document.getElementById('drawer-open-btn');
  const closeBtn = document.getElementById('drawer-close-btn');
  if (!drawer || !openBtn) return;

  openBtn.addEventListener('click', () => {
    drawer.showModal();
    openBtn.setAttribute('aria-expanded', 'true');
  });
  closeBtn?.addEventListener('click', () => drawer.close());
  drawer.addEventListener('close', () => openBtn.setAttribute('aria-expanded', 'false'));
}

function initApiKeyDialog() {
  const dialog = document.getElementById('api-key-dialog');
  const openBtn = document.getElementById('api-key-btn');
  const closeBtn = document.getElementById('api-key-close');
  const cancelBtn = document.getElementById('api-key-cancel');
  const clearBtn = document.getElementById('api-key-clear');
  const form = document.getElementById('api-key-form');
  const input = document.getElementById('gemini-key-input');
  const statusEl = document.getElementById('gemini-key-status');
  if (!dialog || !openBtn) return;

  const refreshHint = () => {
    const hasKey = Boolean(getSessionGeminiKey());
    statusEl.textContent = hasKey ? 'A session key is currently active.' : 'No session key set.';
    openBtn.textContent = hasKey ? 'API Key (Set)' : 'API Key';
  };

  openBtn.addEventListener('click', () => {
    input.value = getSessionGeminiKey();
    refreshHint();
    dialog.showModal();
  });

  closeBtn?.addEventListener('click', () => dialog.close());
  cancelBtn?.addEventListener('click', () => dialog.close());

  clearBtn?.addEventListener('click', () => {
    sessionStorage.removeItem(SESSION_KEY_STORAGE);
    input.value = '';
    refreshHint();
    dialog.close();
    checkAIHealth();
    showToast('Session API key cleared.', 'success');
  });

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = input.value.trim();
    if (!val) {
      sessionStorage.removeItem(SESSION_KEY_STORAGE);
      showToast('Session API key cleared.', 'success');
    } else {
      sessionStorage.setItem(SESSION_KEY_STORAGE, val);
      showToast('Gemini API key saved for this browser session.', 'success');
    }
    refreshHint();
    dialog.close();
    checkAIHealth();
  });

  refreshHint();
}

function initConfirmDialogFallback() {
  const confirmDialog = document.getElementById('chat-confirm-dialog');
  const apiKeyDialog = document.getElementById('api-key-dialog');
  const drawer = document.getElementById('sessions-drawer');

  document.getElementById('chat-confirm-close')?.addEventListener('click', () => confirmDialog?.close('cancel'));
  document.getElementById('chat-confirm-cancel')?.addEventListener('click', () => confirmDialog?.close('cancel'));

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    [confirmDialog, apiKeyDialog, drawer].forEach(dialog => {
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

function confirmAction(title, message, okLabel = 'Delete') {
  const dialog = document.getElementById('chat-confirm-dialog');
  if (!dialog) return Promise.resolve(false);

  document.getElementById('chat-confirm-title').textContent = title;
  document.getElementById('chat-confirm-message').textContent = message;
  const okBtn = document.getElementById('chat-confirm-ok');
  okBtn.textContent = okLabel;

  return new Promise((resolve) => {
    const onOk = () => dialog.close('confirm');
    const onClose = () => {
      okBtn.removeEventListener('click', onOk);
      const ok = dialog.returnValue === 'confirm';
      dialog.returnValue = '';
      resolve(ok);
    };
    okBtn.addEventListener('click', onOk);
    dialog.addEventListener('close', onClose, { once: true });
    dialog.showModal();
  });
}

function initPromptChips() {
  document.querySelectorAll('.prompt-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      userInput.value = chip.dataset.prompt || '';
      updateSendState();
      sendMessage();
    });
  });
}

function initComposer() {
  userInput.addEventListener('input', () => {
    autoResizeTextarea();
    updateSendState();
  });

  userInput.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage();
  });
}

function autoResizeTextarea() {
  userInput.style.height = 'auto';
  userInput.style.height = Math.min(userInput.scrollHeight, 160) + 'px';
}

function updateSendState() {
  sendBtn.disabled = isSending || !userInput.value.trim();
}

async function checkAIHealth() {
  const dot = document.getElementById('chat-ai-dot');
  const txt = document.getElementById('chat-ai-status');
  try {
    const res = await fetch('/api/health', { headers: getAIHeaders() });
    if (!res.ok) throw new Error();
    const data = await res.json();
    const online = Boolean(data?.ai?.connected);
    dot.classList.toggle('online', online);
    dot.classList.toggle('offline', !online);
    txt.textContent = data?.ai?.statusText || (online ? 'AI connected' : 'AI offline');
  } catch {
    dot.classList.remove('online');
    dot.classList.add('offline');
    txt.textContent = 'Server unreachable';
  }
}

async function loadSessions() {
  try {
    const res = await fetch('/api/chat/sessions');
    if (!res.ok) throw new Error();
    sessions = await res.json();
    renderSessions();
  } catch {
    showToast('Could not load chat history.', 'error');
  }
}

function renderSessions() {
  const desktopList = document.getElementById('desktop-session-list');
  const mobileList = document.getElementById('mobile-session-list');
  const countLabel = document.getElementById('session-count-label');
  if (countLabel) countLabel.textContent = `${sessions.length} ${sessions.length === 1 ? 'chat' : 'chats'}`;

  [desktopList, mobileList].forEach(list => {
    if (!list) return;
    if (sessions.length === 0) {
      list.innerHTML = '<li class="sessions-empty">No past conversations yet.</li>';
      return;
    }

    list.innerHTML = '';
    sessions.forEach(s => {
      const li = document.createElement('li');
      li.className = 'session-item' + (s.id === activeSessionId ? ' active' : '');

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'session-select';

      const titleSpan = document.createElement('span');
      titleSpan.className = 'session-title';
      titleSpan.textContent = s.title || `Chat #${s.id}`;

      const metaSpan = document.createElement('span');
      metaSpan.className = 'session-meta';
      const count = s.message_count ?? 0;
      metaSpan.textContent = `${count} ${count === 1 ? 'message' : 'messages'}`;

      selectBtn.appendChild(titleSpan);
      selectBtn.appendChild(metaSpan);
      selectBtn.addEventListener('click', () => {
        loadSessionMessages(s.id);
        document.getElementById('sessions-drawer')?.close();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'session-del';
      delBtn.setAttribute('aria-label', `Delete chat ${s.title || s.id}`);
      delBtn.textContent = 'Del';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteSession(s.id);
      });

      li.appendChild(selectBtn);
      li.appendChild(delBtn);
      list.appendChild(li);
    });
  });
}

function startNewChat() {
  activeSessionId = null;
  clearMessages();
  welcomeState.hidden = false;
  document.getElementById('activeSessionIndicator').textContent = 'New conversation';
  renderSessions();
  userInput.focus();
}

async function loadSessionMessages(sessionId) {
  try {
    const res = await fetch(`/api/chat/sessions/${sessionId}/messages`);
    if (!res.ok) throw new Error();
    const messages = await res.json();

    activeSessionId = sessionId;
    clearMessages();
    welcomeState.hidden = messages.length > 0;

    messages.forEach(m => {
      appendMessage(m.role === 'user' ? 'user' : 'assistant', m.content);
    });

    const session = sessions.find(s => s.id === sessionId);
    document.getElementById('activeSessionIndicator').textContent = session?.title || `Session #${sessionId}`;
    renderSessions();
    scrollToBottom();
  } catch {
    showToast('Failed to load conversation.', 'error');
  }
}

async function deleteSession(sessionId) {
  const ok = await confirmAction('Delete Chat', 'Delete this conversation permanently?');
  if (!ok) return;

  try {
    const res = await fetch(`/api/chat/sessions/${sessionId}`, { method: 'DELETE' });
    if (!res.ok) throw new Error();
    if (activeSessionId === sessionId) startNewChat();
    await loadSessions();
    showToast('Conversation deleted.', 'success');
  } catch {
    showToast('Failed to delete conversation.', 'error');
  }
}

async function clearAllSessions() {
  if (sessions.length === 0) return;
  const ok = await confirmAction('Clear All History', 'Delete all saved chat conversations? This cannot be undone.', 'Clear All');
  if (!ok) return;

  try {
    const res = await fetch('/api/chat/sessions', { method: 'DELETE' });
    if (!res.ok) throw new Error();
    startNewChat();
    await loadSessions();
    showToast('Chat history cleared.', 'success');
  } catch {
    showToast('Failed to clear chat history.', 'error');
  }
}

function clearMessages() {
  chatContainer.querySelectorAll('.msg-row').forEach(el => el.remove());
}

function appendMessage(role, text, isError = false) {
  welcomeState.hidden = true;

  const row = document.createElement('div');
  row.className = `msg-row ${role}${isError ? ' error' : ''}`;

  const meta = document.createElement('div');
  meta.className = 'msg-meta';
  meta.textContent = role === 'user' ? 'You' : 'Mentora';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.textContent = text;

  row.appendChild(meta);
  row.appendChild(bubble);
  chatContainer.appendChild(row);
  scrollToBottom();
  return row;
}

function appendThinking() {
  welcomeState.hidden = true;

  const row = document.createElement('div');
  row.className = 'msg-row assistant';

  const meta = document.createElement('div');
  meta.className = 'msg-meta';
  meta.textContent = 'Mentora';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.innerHTML = '<div class="thinking-dots" aria-label="Mentora is thinking"><span></span><span></span><span></span></div>';

  row.appendChild(meta);
  row.appendChild(bubble);
  chatContainer.appendChild(row);
  scrollToBottom();
  return row;
}

function scrollToBottom() {
  chatBox.scrollTop = chatBox.scrollHeight;
}

async function sendMessage() {
  const message = userInput.value.trim();
  if (!message || isSending) return;

  isSending = true;
  userInput.value = '';
  autoResizeTextarea();
  updateSendState();

  appendMessage('user', message);
  const thinkingRow = appendThinking();

  try {
    const res = await fetch('/chat', {
      method: 'POST',
      headers: getAIHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        message,
        session_id: activeSessionId
      })
    });

    const data = await res.json().catch(() => ({}));
    thinkingRow.remove();

    if (!res.ok) {
      appendMessage('assistant', data.reply || data.error || 'Mentora could not process that request.', true);
    } else {
      if (data.session_id) {
        activeSessionId = data.session_id;
        document.getElementById('activeSessionIndicator').textContent = `Session #${activeSessionId}`;
      }
      appendMessage('assistant', data.reply || 'No response received.', Boolean(data.ai_unavailable));
      await loadSessions();
    }
  } catch {
    thinkingRow.remove();
    appendMessage('assistant', 'Cannot reach the Mentora server. Check that it is running and try again.', true);
  } finally {
    isSending = false;
    updateSendState();
    userInput.focus();
  }
}

let toastTimer;
function showToast(msg, type = '') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.className = `toast ${type} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
}
