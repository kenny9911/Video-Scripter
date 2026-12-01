// Pieces shared by the app and the admin page: theme and language buttons, and the
// show / hide toggle on password fields.

import { t, lang, setLang } from './i18n.js';
import { icon } from './icons.js';

/** theme.js applies the saved choice before first paint; this wires the button that changes it. */
export function wireTheme(btn) {
  const root = document.documentElement;
  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
  const label = () => {
    const text = t(isDark() ? 'Switch to light mode' : 'Switch to dark mode');
    btn.replaceChildren(icon(isDark() ? 'sun' : 'moon'));
    btn.setAttribute('aria-label', text);
    btn.title = text;
  };
  btn.addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    try {
      localStorage.setItem('video-scripter.theme', root.dataset.theme);
    } catch {}
    label();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', label);
  label();
}

export function wireLang(btn) {
  btn.textContent = lang === 'zh' ? 'English' : '中文';
  btn.addEventListener('click', () => setLang(lang === 'zh' ? 'en' : 'zh'));
}

function setShown(input, show) {
  const btn = input.parentElement.querySelector('.pw-toggle');
  input.type = show ? 'text' : 'password';
  btn.replaceChildren(icon(show ? 'eyeOff' : 'eye', 18));
  btn.setAttribute('aria-label', t(show ? 'Hide password' : 'Show password'));
  btn.title = btn.getAttribute('aria-label');
  btn.setAttribute('aria-pressed', String(show));
}

/**
 * Give every password field an eye button that shows or hides what was typed.
 * Safe to call again after adding fields; a field is only enhanced once.
 */
export function enhancePasswords(root = document) {
  for (const input of root.querySelectorAll('input[type="password"]:not([data-reveal], [data-secret])')) {
    input.dataset.reveal = '';
    const wrap = document.createElement('span');
    wrap.className = 'pw-wrap';
    input.replaceWith(wrap);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pw-toggle';
    btn.addEventListener('click', () => (setShown(input, input.type === 'password'), input.focus()));
    wrap.append(input, btn);
    setShown(input, false);
  }
}

/** Keep a saved credential out of the editable field, so viewing it cannot change a draft or save it to another gateway. */
export function wireSecretActions(input, { label, hasSaved, getSaved, onError }) {
  input.dataset.secret = '';
  const wrap = document.createElement('span');
  wrap.className = 'secret-field';
  const row = document.createElement('span');
  row.className = 'secret-row';
  const preview = document.createElement('code');
  preview.className = 'secret-preview';
  const notice = document.createElement('span');
  notice.className = 'hint';
  notice.setAttribute('role', 'status');
  const button = (name, title) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'icon-btn';
    btn.append(icon(name, 18));
    btn.title = title;
    btn.setAttribute('aria-label', title);
    return btn;
  };
  const show = button('eye', t('Show {label}', { label }));
  const copy = button('copy', t('Copy {label}', { label }));
  input.replaceWith(wrap);
  row.append(input, show, copy);
  wrap.append(row, preview, notice);

  let version = 0;
  const visible = () => input.type === 'text' || !preview.hidden;
  function refresh() {
    show.disabled = copy.disabled = !input.value && !hasSaved();
    show.title = t(visible() ? 'Hide {label}' : 'Show {label}', { label });
    show.setAttribute('aria-label', show.title);
    show.setAttribute('aria-pressed', String(visible()));
    show.replaceChildren(icon(visible() ? 'eyeOff' : 'eye', 18));
  }
  function reset() {
    version++;
    input.type = 'password';
    preview.hidden = true;
    preview.textContent = notice.textContent = '';
    refresh();
  }
  input.addEventListener('input', () => {
    if (!preview.hidden || !input.value) return reset();
    version++;
    notice.textContent = '';
    refresh();
  });

  async function act(copying) {
    if (!copying && visible()) return reset();
    const request = ++version;
    show.disabled = copy.disabled = true;
    notice.textContent = '';
    const current = input.value || preview.textContent;
    const read = async () => {
      const value = current || await getSaved();
      if (request !== version) throw new DOMException('Canceled', 'AbortError');
      if (!value) throw new Error(t('No saved value for {label}.', { label }));
      return value;
    };
    try {
      if (copying) {
        if (!navigator.clipboard) throw new Error(t('Copy failed: select the text and copy manually'));
        // Start the clipboard write during the click even when the saved value still needs fetching.
        if (!current && typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
          const text = read().then((value) => new Blob([value], { type: 'text/plain' }));
          await Promise.all([text, navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })])]);
        } else {
          await navigator.clipboard.writeText(current || await read());
        }
        if (request === version) notice.textContent = t('Copied');
      } else if (input.value) {
        input.type = 'text';
      } else {
        const value = await read();
        if (request === version) {
          preview.textContent = value;
          preview.hidden = false;
        }
      }
    } catch (err) {
      if (request === version) onError(err.name === 'NotAllowedError' ? new Error(t('Copy failed: select the text and copy manually')) : err);
    } finally {
      if (request === version) refresh();
    }
  }
  show.addEventListener('click', () => act(false));
  copy.addEventListener('click', () => act(true));
  reset();
  return reset;
}

/** Show a revealed field's content (used after generating a password, so it can be copied). */
export const revealPassword = (input) => setShown(input, true);
/** Put a revealed field back to dots. A browser only offers to save a field that is a password field when the form is sent. */
export const concealPassword = (input) => setShown(input, false);

// A dialog that closes hides its passwords again, so nothing stays readable on screen.
document.addEventListener('close', (e) => e.target.querySelectorAll?.('input[data-reveal]').forEach((i) => setShown(i, false)), true);
