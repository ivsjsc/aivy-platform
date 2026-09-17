(() => {
  const CHAT_TEXTAREA = '.composer textarea';
  const CHAT_MESSAGES = '.messages';
  const CHAT_ERROR = '.inline-error';
  const LAST_PROMPT_KEY = 'aivy:last-chat-prompt';

  function setReactInputValue(input, value) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
    if (setter) setter.call(input, value);
    else input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function resize(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(Math.max(textarea.scrollHeight, 44), 160)}px`;
    textarea.style.overflowY = textarea.scrollHeight > 160 ? 'auto' : 'hidden';
  }

  function enhanceComposer() {
    const textarea = document.querySelector(CHAT_TEXTAREA);
    if (!(textarea instanceof HTMLTextAreaElement) || textarea.dataset.aivyEnhanced === '1') return;

    textarea.dataset.aivyEnhanced = '1';
    textarea.rows = 1;
    textarea.placeholder = 'Nhập yêu cầu cho Aivy…';
    textarea.setAttribute('aria-label', 'Tin nhắn gửi Aivy');
    resize(textarea);

    textarea.addEventListener('input', () => resize(textarea));
    textarea.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      if (event.shiftKey) return;
      event.preventDefault();
      if (!textarea.value.trim()) return;
      const form = textarea.closest('form');
      if (form instanceof HTMLFormElement) form.requestSubmit();
    });

    const form = textarea.closest('form');
    if (form instanceof HTMLFormElement) {
      form.addEventListener('submit', () => {
        const prompt = textarea.value.trim();
        if (prompt) localStorage.setItem(LAST_PROMPT_KEY, prompt);
        requestAnimationFrame(() => resize(textarea));
      });

      const footer = form.querySelector(':scope > div');
      if (footer && !footer.querySelector('.chat-shortcut')) {
        const shortcut = document.createElement('span');
        shortcut.className = 'chat-shortcut';
        shortcut.textContent = 'Enter để gửi · Shift+Enter xuống dòng';
        footer.prepend(shortcut);
      }
    }
  }

  function enhanceError() {
    const error = document.querySelector(CHAT_ERROR);
    if (!(error instanceof HTMLElement) || error.dataset.aivyEnhanced === '1') return;
    error.dataset.aivyEnhanced = '1';

    const raw = error.textContent?.trim() || '';
    if (/AI provider request failed/i.test(raw)) {
      error.textContent = 'Aivy chưa thể gọi model AI. Hệ thống chat vẫn hoạt động nhưng provider đang từ chối request. Kiểm tra quota/credit, API key hoặc provider dự phòng.';
    }

    if (!error.querySelector('.chat-retry')) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'chat-retry';
      retry.textContent = 'Thử lại';
      retry.addEventListener('click', () => {
        const textarea = document.querySelector(CHAT_TEXTAREA);
        const prompt = localStorage.getItem(LAST_PROMPT_KEY) || '';
        if (!(textarea instanceof HTMLTextAreaElement) || !prompt) return;
        setReactInputValue(textarea, prompt);
        resize(textarea);
        textarea.focus();
      });
      error.appendChild(retry);
    }
  }

  function scrollMessages() {
    const messages = document.querySelector(CHAT_MESSAGES);
    if (!(messages instanceof HTMLElement)) return;
    messages.scrollTop = messages.scrollHeight;
  }

  function injectStyles() {
    if (document.getElementById('aivy-chat-enhancement-styles')) return;
    const style = document.createElement('style');
    style.id = 'aivy-chat-enhancement-styles';
    style.textContent = `
      .message.user{width:fit-content;max-width:min(780px,88%);padding:0;color:inherit;margin-left:auto;align-items:flex-start}
      .message.user .avatar{width:32px;height:32px;flex:0 0 32px!important;text-align:center}
      .message.user>div:last-child{flex:0 1 auto!important;min-width:0;text-align:left}
      .message.user>div:last-child p{width:auto;max-width:100%;overflow-wrap:anywhere}
      .composer textarea{min-height:44px;max-height:160px;line-height:1.5;transition:height .12s ease;padding:2px 0 8px}
      .composer>div{gap:10px;align-items:center}
      .composer>div>span:first-child:not(.chat-shortcut){display:none}
      .chat-shortcut{color:#718697;font-size:9px;line-height:1.4}
      .composer button{transition:transform .12s ease,background .12s ease,opacity .12s ease}
      .composer button:not(:disabled):hover{transform:translateY(-1px);background:#0f536d}
      .inline-error{display:flex;align-items:center;justify-content:space-between;gap:12px;line-height:1.45}
      .chat-retry{flex:0 0 auto;border:1px solid #d7a9af;background:#fff;color:#8b2530;border-radius:7px;padding:5px 9px;font-size:9px;font-weight:700;cursor:pointer}
      .chat-retry:hover{background:#fff7f8}
      @media(max-width:760px){.message.user{max-width:94%}.chat-shortcut{font-size:8px}.composer textarea{font-size:16px}.inline-error{align-items:flex-start;flex-direction:column}}
    `;
    document.head.appendChild(style);
  }

  injectStyles();
  const observer = new MutationObserver(() => {
    enhanceComposer();
    enhanceError();
    scrollMessages();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => {
    enhanceComposer();
    enhanceError();
    scrollMessages();
  });
})();
