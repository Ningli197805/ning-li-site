(function () {
  'use strict';

  const FORMAT = 'ning-li-zone';
  const VERSION = 1;
  const AAD_PREFIX = 'ning-li-zone:v1:';
  const STORAGE_KEY = 'ning-li-zone-key-v1';

  function takeEntryUsername() {
    try {
      const url = new URL(window.location.href);
      if (!url.searchParams.has('username') && !url.searchParams.has('password')) return '';
      const username = (url.searchParams.get('username') || '').trim();
      url.searchParams.delete('username');
      url.searchParams.delete('password');
      try {
        window.history.replaceState(window.history.state, '', url.href);
      } catch {}
      return username;
    } catch {
      return '';
    }
  }

  const entryUsername = takeEntryUsername();
  const language = document.querySelector('[data-zone-lang]')?.dataset.zoneLang === 'en' ? 'en' : 'zh';
  const copy = {
    zh: {
      verifying: '正在验证…',
      invalid: '用户名或密码不正确，请重新输入。',
      missingUsername: '请输入用户名。',
      missingPassword: '请输入密码。',
      unavailable: '暂时无法完成验证，请稍后重试。',
      unsupported: '当前浏览器不支持安全解锁，请使用较新版本的浏览器。',
      show: '显示',
      hide: '隐藏',
      showLabel: '显示密码',
      hideLabel: '隐藏密码',
    },
    en: {
      verifying: 'Checking…',
      invalid: 'The username or password is incorrect. Please try again.',
      missingUsername: 'Enter your username.',
      missingPassword: 'Enter your password.',
      unavailable: 'Verification is temporarily unavailable. Please try again.',
      unsupported: 'This browser cannot unlock the private area. Please use a current browser.',
      show: 'Show',
      hide: 'Hide',
      showLabel: 'Show password',
      hideLabel: 'Hide password',
    },
  }[language];

  const gate = document.querySelector('[data-zone-gate]');
  const form = document.querySelector('[data-zone-form]');
  const unlocked = document.querySelector('[data-zone-unlocked]');
  const usernameField = document.querySelector('#zone-username');
  const passwordField = document.querySelector('#zone-password');
  const toggle = document.querySelector('[data-password-toggle]');
  const submit = document.querySelector('[data-zone-submit]');
  const submitLabel = submit?.querySelector('[data-submit-label]');
  const status = document.querySelector('#zone-status');
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });

  function fromBase64Url(value) {
    if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid base64url value.');
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    return Uint8Array.from(binary, char => char.charCodeAt(0));
  }

  function toBase64Url(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function setStatus(message = '') {
    if (!status) return;
    status.textContent = message;
    status.hidden = !message;
  }

  function markInvalid(field, invalid) {
    if (!field) return;
    if (invalid) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
  }

  function setBusy(busy) {
    if (!submit) return;
    submit.disabled = busy;
    submit.setAttribute('aria-busy', String(busy));
    if (submitLabel) submitLabel.textContent = busy ? copy.verifying : submit.dataset.label;
  }

  async function loadEnvelope() {
    const envelope = window.NING_ZONE_ENVELOPE;
    if (
      envelope?.format !== FORMAT ||
      envelope?.version !== VERSION ||
      envelope?.kdf?.name !== 'PBKDF2' ||
      envelope?.kdf?.hash !== 'SHA-256' ||
      !Number.isInteger(envelope?.kdf?.iterations) ||
      envelope.kdf.iterations < 100000 ||
      envelope?.cipher?.name !== 'AES-GCM' ||
      envelope?.cipher?.tagLength !== 128 ||
      typeof envelope?.cipher?.ciphertext !== 'string'
    ) {
      throw new Error('Zone envelope unavailable.');
    }
    return envelope;
  }

  async function deriveKey(username, password, salt, iterations, extractable = false) {
    const material = encoder.encode(`${username.trim()}\u0000${password}`);
    const baseKey = await crypto.subtle.importKey('raw', material, 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        hash: 'SHA-256',
        salt,
        iterations,
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      extractable,
      ['decrypt']
    );
  }

  async function decryptPayload(key, envelope) {
    const iv = fromBase64Url(envelope.cipher.iv);
    const ciphertext = fromBase64Url(envelope.cipher.ciphertext);
    const additionalData = encoder.encode(`${AAD_PREFIX}${envelope.kdf.iterations}`);
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData, tagLength: 128 },
      key,
      ciphertext
    );
    const payload = JSON.parse(decoder.decode(plaintext));
    if (typeof payload?.[language] !== 'string' || !payload[language].trim()) {
      throw new Error('Zone payload is missing this language.');
    }
    return payload;
  }

  function showUnlocked(payload) {
    if (!unlocked) return;
    unlocked.innerHTML = payload[language];
    unlocked.hidden = false;
    if (gate) gate.hidden = true;
    form?.reset();
    if (passwordField) passwordField.type = 'password';
    if (toggle) {
      toggle.textContent = copy.show;
      toggle.setAttribute('aria-label', copy.showLabel);
      toggle.setAttribute('aria-pressed', 'false');
    }
    setStatus('');
    document.documentElement.dataset.zoneState = 'unlocked';
    unlocked.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  async function restoreSession() {
    if (!window.crypto?.subtle) return false;
    let stored;
    try {
      stored = window.sessionStorage.getItem(STORAGE_KEY);
    } catch {
      return false;
    }
    if (!stored) return false;
    try {
      const rawKey = fromBase64Url(stored);
      if (rawKey.byteLength !== 32) throw new Error('Unexpected key length.');
      const key = await crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, true, ['decrypt']);
      const envelope = await loadEnvelope();
      const payload = await decryptPayload(key, envelope);
      showUnlocked(payload);
      return true;
    } catch {
      try {
        window.sessionStorage.removeItem(STORAGE_KEY);
      } catch {}
      return false;
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submit?.disabled) return;
    setStatus('');
    markInvalid(usernameField, false);
    markInvalid(passwordField, false);

    const username = usernameField?.value || '';
    const password = passwordField?.value || '';
    if (!username.trim()) {
      markInvalid(usernameField, true);
      setStatus(copy.missingUsername);
      usernameField?.focus();
      return;
    }
    if (!password) {
      markInvalid(passwordField, true);
      setStatus(copy.missingPassword);
      passwordField?.focus();
      return;
    }

    setBusy(true);
    let envelope;
    try {
      envelope = await loadEnvelope();
    } catch {
      setBusy(false);
      setStatus(copy.unavailable);
      return;
    }

    try {
      const salt = fromBase64Url(envelope.kdf.salt);
      const key = await deriveKey(username, password, salt, envelope.kdf.iterations, true);
      const payload = await decryptPayload(key, envelope);
      try {
        const rawKey = await crypto.subtle.exportKey('raw', key);
        window.sessionStorage.setItem(STORAGE_KEY, toBase64Url(rawKey));
      } catch {}
      setBusy(false);
      showUnlocked(payload);
    } catch {
      setBusy(false);
      markInvalid(usernameField, true);
      markInvalid(passwordField, true);
      setStatus(copy.invalid);
      passwordField?.focus();
      passwordField?.select();
    }
  }

  function bindPasswordToggle() {
    if (!toggle || !passwordField) return;
    toggle.addEventListener('click', () => {
      const reveal = passwordField.type === 'password';
      passwordField.type = reveal ? 'text' : 'password';
      toggle.textContent = reveal ? copy.hide : copy.show;
      toggle.setAttribute('aria-label', reveal ? copy.hideLabel : copy.showLabel);
      toggle.setAttribute('aria-pressed', String(reveal));
      passwordField.focus({ preventScroll: true });
    });
  }

  function clearFieldError(event) {
    markInvalid(event.currentTarget, false);
    if (status?.hidden === false) setStatus('');
  }

  function initNavigation() {
    const nav = document.querySelector('.site-nav');
    const navToggle = nav?.querySelector('.nav__toggle');
    if (!nav || !navToggle) return;
    const bars = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    const cross = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 4l10 10M14 4L4 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    const setOpen = open => {
      nav.classList.toggle('is-open', open);
      document.body.classList.toggle('nav-locked', open);
      navToggle.setAttribute('aria-expanded', String(open));
      navToggle.innerHTML = open ? cross : bars;
    };
    navToggle.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
    nav.addEventListener('click', event => {
      if (nav.classList.contains('is-open') && event.target.closest?.('a[href]')) setOpen(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        setOpen(false);
        navToggle.focus();
      }
    });
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = event => {
      if (event.matches) setOpen(false);
    };
    if (desktop.addEventListener) desktop.addEventListener('change', closeOnDesktop);
  }

  async function init() {
    initNavigation();
    if (entryUsername && usernameField && !usernameField.value) usernameField.value = entryUsername;
    if (!form || !usernameField || !passwordField || !gate || !unlocked || !submit || !submitLabel) return;
    submit.dataset.label = submitLabel.textContent || '';
    form.addEventListener('submit', handleSubmit);
    usernameField.addEventListener('input', clearFieldError);
    passwordField.addEventListener('input', clearFieldError);
    bindPasswordToggle();

    if (!window.crypto?.subtle) {
      form.querySelectorAll('input, button').forEach(control => {
        control.disabled = true;
      });
      setStatus(copy.unsupported);
      return;
    }
    await restoreSession();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
