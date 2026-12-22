(function () {
  'use strict';

  const FORMAT = 'ning-li-zone-bundle';
  const VERSION = 2;
  const AAD_PREFIX = 'ning-li-zone:v2:';
  const STORAGE_KEY = 'ning-li-zone-key-v2';
  const SCRIPT_BASE = new URL('./', document.currentScript?.src || window.location.href);

  class AssetLoadError extends Error {}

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
      unlocking: '正在安全解密专区内容…',
      invalid: '用户名或密码不正确，请重新输入。',
      missingUsername: '请输入用户名。',
      missingPassword: '请输入密码。',
      unavailable: '专区资源暂时无法加载，请稍后重试。',
      unsupported: '当前浏览器不支持安全解锁，请使用较新版本的浏览器。',
      show: '显示',
      hide: '隐藏',
      showLabel: '显示密码',
      hideLabel: '隐藏密码',
      zoneLabel: '专区',
      directoryTitle: '专区内容',
      directoryLead: '这里汇总专区内的页面与资料。',
      tableContent: '内容',
      tableIntro: '介绍',
      tableAccess: '入口',
      entryMeta: '双语演示 · 20 页 · 含两个开场视频',
      entryDescription: 'HRSSC 的通用介绍',
      openLabel: '打开页面',
      backLabel: '返回目录',
      experienceTitle: 'HRSSC 标准介绍',
      frameTitle: '专区演示页面：HRSSC 标准介绍',
      signOut: '退出专区',
      mobileHint: '演示为 16:9 横屏版；手机竖屏时可横屏或使用电脑查看。',
    },
    en: {
      verifying: 'Checking…',
      unlocking: 'Decrypting private content…',
      invalid: 'The username or password is incorrect. Please try again.',
      missingUsername: 'Enter your username.',
      missingPassword: 'Enter your password.',
      unavailable: 'Private content is temporarily unavailable. Please try again.',
      unsupported: 'This browser cannot unlock the private area. Please use a current browser.',
      show: 'Show',
      hide: 'Hide',
      showLabel: 'Show password',
      hideLabel: 'Hide password',
      zoneLabel: 'Private',
      directoryTitle: 'Private content',
      directoryLead: 'Pages and materials collected in the private area.',
      tableContent: 'Content',
      tableIntro: 'Introduction',
      tableAccess: 'Access',
      entryMeta: 'Bilingual presentation · 20 slides · Two opening videos',
      entryDescription: 'General introduction to HRSSC',
      openLabel: 'Open page',
      backLabel: 'Back to index',
      experienceTitle: 'HRSSC standard briefing',
      frameTitle: 'Private presentation: HRSSC standard briefing',
      signOut: 'Sign out',
      mobileHint: 'This is a 16:9 presentation. Rotate your phone or use a computer for a larger view.',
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

  let bundle = null;
  let activeKey = null;
  let activePageHtml = '';
  let activeFrame = null;
  let frameGeneration = 0;
  const pendingVideoLoads = new Map();
  const sentVideos = new Set();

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

  function setBusy(busy, label) {
    if (!submit) return;
    submit.disabled = busy;
    submit.setAttribute('aria-busy', String(busy));
    if (submitLabel) submitLabel.textContent = busy ? (label || copy.verifying) : submit.dataset.label;
  }

  function loadBundle() {
    const value = window.NING_ZONE_BUNDLE;
    if (
      value?.format !== FORMAT ||
      value?.version !== VERSION ||
      value?.kdf?.name !== 'PBKDF2' ||
      value?.kdf?.hash !== 'SHA-256' ||
      !Number.isInteger(value?.kdf?.iterations) ||
      value.kdf.iterations < 100000 ||
      value?.assets?.page?.kind !== 'html' ||
      value?.assets?.['video-cn']?.kind !== 'video' ||
      value?.assets?.['video-en']?.kind !== 'video'
    ) {
      throw new Error('Zone bundle unavailable.');
    }
    return value;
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

  function loadCiphertext(id, meta) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL(meta.script, SCRIPT_BASE).href;
      script.async = true;
      script.dataset.zoneAsset = id;
      script.addEventListener('load', () => {
        const encoded = window.NING_ZONE_CIPHERTEXT?.[id];
        if (typeof encoded === 'string' && encoded.length) resolve({ encoded, script });
        else {
          script.remove();
          reject(new AssetLoadError(`Ciphertext ${id} missing.`));
        }
      }, { once: true });
      script.addEventListener('error', () => {
        script.remove();
        reject(new AssetLoadError(`Ciphertext ${id} failed to load.`));
      }, { once: true });
      document.head.append(script);
    });
  }

  async function decryptAsset(id, key, currentBundle) {
    const meta = currentBundle.assets[id];
    if (!meta) throw new Error(`Unknown zone asset ${id}.`);
    let loaded;
    try {
      loaded = await loadCiphertext(id, meta);
    } catch (error) {
      if (error instanceof AssetLoadError) throw error;
      throw new AssetLoadError(`Ciphertext ${id} failed to load.`);
    }
    try {
      const ciphertext = fromBase64Url(loaded.encoded);
      const iv = fromBase64Url(meta.iv);
      const additionalData = encoder.encode(`${AAD_PREFIX}${currentBundle.kdf.iterations}:${id}`);
      return await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv, additionalData, tagLength: 128 },
        key,
        ciphertext
      );
    } finally {
      if (window.NING_ZONE_CIPHERTEXT) delete window.NING_ZONE_CIPHERTEXT[id];
      loaded.script.remove();
    }
  }

  const EMBED_STYLE = [
    '<style id="ning-zone-embed-adjust">',
    '@media (max-width:760px){#notes{display:none!important}}',
    '#zone-vid-status{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:31;',
    'display:none;padding:12px 18px;border-radius:999px;background:rgba(7,8,10,.92);',
    'border:1px solid rgba(134,188,37,.55);color:#86BC25;font:700 15px/1.4 Arial,sans-serif;',
    'text-align:center;pointer-events:none}',
    '</style>',
  ].join('');

  const VIDEO_BRIDGE_SCRIPT = [
    '<script>',
    '(function(){',
    'var urls={},pending=null;',
    'window.__zoneVideoUrls=urls;',
    'function statusEl(){var el=document.getElementById("zone-vid-status");if(!el){el=document.createElement("div");el.id="zone-vid-status";document.body.appendChild(el);}return el;}',
    'function setStatus(text){var el=statusEl();el.textContent=text||"";el.style.display=text?"block":"none";}',
    'function isEnglish(){return document.body.classList.contains("lang-en");}',
    'window.__VIDS=["video-cn","video-en"];',
    'window.__openVid=function(i){',
    'var id=i===1?"video-en":"video-cn";var v=document.getElementById("vid-player");if(!v)return;',
    'document.body.classList.add("show-vid");',
    'if(urls[id]){if(v.getAttribute("src")!==urls[id])v.setAttribute("src",urls[id]);v.currentTime=0;v.play().catch(function(){});return;}',
    'if(pending===id)return;pending=id;v.pause();v.removeAttribute("src");v.load();',
    'setStatus(isEnglish()?"Decrypting video securely…":"正在安全解密视频…");',
    'window.parent.postMessage({source:"ning-zone-frame",type:"video-request",id:id},"*");',
    '};',
    'window.__closeVid=function(){var v=document.getElementById("vid-player");if(v)v.pause();document.body.classList.remove("show-vid");pending=null;setStatus("");};',
    'window.addEventListener("message",function(event){',
    'if(event.source!==window.parent)return;var msg=event.data||{};if(msg.source!=="ning-zone-parent")return;',
    'if(msg.type==="video-data"){var id=msg.id;if(!id||!msg.buffer)return;urls[id]=URL.createObjectURL(new Blob([msg.buffer],{type:msg.mime||"video/mp4"}));',
    'if(pending===id){pending=null;setStatus("");var v=document.getElementById("vid-player");if(v&&document.body.classList.contains("show-vid")){v.setAttribute("src",urls[id]);v.currentTime=0;v.play().catch(function(){});}}return;}',
    'if(msg.type==="video-error"&&pending===msg.id){pending=null;setStatus(isEnglish()?"Unable to decrypt this video. Please try again.":"视频解密失败，请重试。");}',
    '});',
    '})();',
    '</script>',
  ].join('');

  function prepareEmbeddedPage(source) {
    let html = source;
    const videoStart = html.indexOf('<script>window.__VIDS=');
    if (videoStart !== -1) {
      const videoEnd = html.indexOf('</script>', videoStart);
      if (videoEnd !== -1) {
        html = html.slice(0, videoStart) + VIDEO_BRIDGE_SCRIPT + html.slice(videoEnd + '</script>'.length);
      }
    }
    html = html.replace(
      "localStorage.getItem('sk-lang')",
      "(function(){try{return localStorage.getItem('sk-lang')}catch(e){return null}})()"
    );
    html = html.replace(
      "localStorage.setItem('sk-lang',l);",
      "try{localStorage.setItem('sk-lang',l)}catch(e){}"
    );
    html = html.replace(
      "history.replaceState(null,'','#'+(cur+1));",
      "try{history.replaceState(null,'','#'+(cur+1))}catch(e){}"
    );
    if (html.includes('</head>')) html = html.replace('</head>', `${EMBED_STYLE}</head>`);
    return html;
  }

  function postVideoError(id) {
    try {
      activeFrame?.contentWindow?.postMessage({ source: 'ning-zone-parent', type: 'video-error', id }, '*');
    } catch {}
  }

  async function pushVideo(id) {
    if (!activeKey || !bundle?.assets?.[id] || !activeFrame?.contentWindow) throw new Error('Video is not available.');
    if (sentVideos.has(id)) return;
    if (pendingVideoLoads.has(id)) return pendingVideoLoads.get(id);
    const generation = frameGeneration;
    const frame = activeFrame;
    const job = (async () => {
      try {
        const buffer = await decryptAsset(id, activeKey, bundle);
        if (generation !== frameGeneration || frame !== activeFrame || !frame?.contentWindow) return;
        frame.contentWindow.postMessage(
          { source: 'ning-zone-parent', type: 'video-data', id, mime: bundle.assets[id].mime, buffer },
          '*',
          [buffer]
        );
        sentVideos.add(id);
      } catch (error) {
        console.warn('zone: video decrypt', error);
        postVideoError(id);
      }
    })();
    pendingVideoLoads.set(id, job);
    try {
      await job;
    } finally {
      pendingVideoLoads.delete(id);
    }
  }

  function handleFrameMessage(event) {
    if (!activeFrame || event.source !== activeFrame.contentWindow) return;
    const message = event.data || {};
    if (message.source !== 'ning-zone-frame') return;
    if (message.type === 'video-request' && (message.id === 'video-cn' || message.id === 'video-en')) {
      pushVideo(message.id).catch(() => postVideoError(message.id));
    }
  }

  function warmVideos() {
    window.setTimeout(() => {
      if (!activeKey || document.documentElement.dataset.zoneState !== 'unlocked' || document.documentElement.dataset.zoneView !== 'content') return;
      pushVideo('video-cn')
        .then(() => pushVideo('video-en'))
        .catch(() => {});
    }, 250);
  }

  function resetVideoState() {
    frameGeneration++;
    activeFrame = null;
    sentVideos.clear();
    pendingVideoLoads.clear();
  }

  function clearSession() {
    activeKey = null;
    activePageHtml = '';
    resetVideoState();
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {}
  }

  function finishUnlockView() {
    if (gate) gate.hidden = true;
    unlocked.hidden = false;
    form?.reset();
    if (passwordField) passwordField.type = 'password';
    if (toggle) {
      toggle.textContent = copy.show;
      toggle.setAttribute('aria-label', copy.showLabel);
      toggle.setAttribute('aria-pressed', 'false');
    }
    setStatus('');
    document.documentElement.dataset.zoneState = 'unlocked';
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function renderDirectory() {
    if (!unlocked) return;
    resetVideoState();
    unlocked.innerHTML = [
      '<section class="zone-directory" aria-labelledby="zone-directory-title">',
      '  <div class="zone-directory__head">',
      '    <p class="t-label">' + copy.zoneLabel + '</p>',
      '    <h1 id="zone-directory-title">' + copy.directoryTitle + '</h1>',
      '    <p class="zone-directory__lead">' + copy.directoryLead + '</p>',
      '  </div>',
      '  <div class="zone-table-wrap">',
      '    <table class="zone-table">',
      '      <thead><tr><th scope="col">' + copy.tableContent + '</th><th scope="col">' + copy.tableIntro + '</th><th scope="col">' + copy.tableAccess + '</th></tr></thead>',
      '      <tbody>',
      '        <tr>',
      '          <td data-label="' + copy.tableContent + '"><strong class="zone-table__title">' + copy.experienceTitle + '</strong><span class="zone-table__meta">' + copy.entryMeta + '</span></td>',
      '          <td data-label="' + copy.tableIntro + '"><p class="zone-table__desc">' + copy.entryDescription + '</p></td>',
      '          <td data-label="' + copy.tableAccess + '"><a class="btn btn--primary zone-open" href="#hrssc-briefing" data-zone-open="hrssc-briefing"><span>' + copy.openLabel + '</span><svg class="m-arrow" viewBox="0 0 12 12" aria-hidden="true"><path class="m-arrow__stem" d="M1 6h8"/><path class="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5"/></svg></a></td>',
      '        </tr>',
      '      </tbody>',
      '    </table>',
      '  </div>',
      '</section>',
    ].join('');
    document.documentElement.dataset.zoneView = 'directory';
    finishUnlockView();
    unlocked.focus({ preventScroll: true });
  }

  function renderContent() {
    if (!unlocked) return;
    if (!activePageHtml) {
      renderDirectory();
      return;
    }
    resetVideoState();
    unlocked.innerHTML = [
      '<div class="zone-experience">',
      '  <div class="zone-experience__bar">',
      '    <div class="zone-experience__id"><button class="zone-back" type="button" data-zone-back>&larr; ' + copy.backLabel + '</button><span class="zone-experience__sep" aria-hidden="true">/</span><span class="zone-experience__title">' + copy.experienceTitle + '</span></div>',
      '    <button class="zone-exit" type="button" data-zone-exit>' + copy.signOut + '</button>',
      '  </div>',
      '  <p class="zone-experience__hint">' + copy.mobileHint + '</p>',
      '  <iframe class="zone-frame" data-zone-frame title="' + copy.frameTitle + '" allow="autoplay; fullscreen" sandbox="allow-scripts allow-same-origin allow-presentation"></iframe>',
      '</div>',
    ].join('');
    activeFrame = unlocked.querySelector('[data-zone-frame]');
    activeFrame.addEventListener('load', warmVideos, { once: true });
    activeFrame.srcdoc = prepareEmbeddedPage(activePageHtml);
    document.documentElement.dataset.zoneView = 'content';
    finishUnlockView();
    unlocked.focus({ preventScroll: true });
  }

  async function unlockWithKey(key, currentBundle) {
    const pageBuffer = await decryptAsset('page', key, currentBundle);
    const pageHtml = decoder.decode(pageBuffer);
    activeKey = key;
    bundle = currentBundle;
    activePageHtml = pageHtml;
    renderDirectory();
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
      const currentBundle = loadBundle();
      await unlockWithKey(key, currentBundle);
      return true;
    } catch {
      clearSession();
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

    setBusy(true, copy.verifying);
    let currentBundle;
    try {
      currentBundle = loadBundle();
    } catch {
      setBusy(false);
      setStatus(copy.unavailable);
      return;
    }

    try {
      const salt = fromBase64Url(currentBundle.kdf.salt);
      const key = await deriveKey(username, password, salt, currentBundle.kdf.iterations, true);
      if (submitLabel) submitLabel.textContent = copy.unlocking;
      const pageBuffer = await decryptAsset('page', key, currentBundle);
      const pageHtml = decoder.decode(pageBuffer);
      try {
        const rawKey = await crypto.subtle.exportKey('raw', key);
        window.sessionStorage.setItem(STORAGE_KEY, toBase64Url(rawKey));
      } catch {}
      activeKey = key;
      bundle = currentBundle;
      activePageHtml = pageHtml;
      setBusy(false);
      renderDirectory();
    } catch (error) {
      setBusy(false);
      if (error instanceof AssetLoadError) {
        setStatus(copy.unavailable);
        return;
      }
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

  function bindExperienceActions() {
    unlocked?.addEventListener('click', event => {
      const exitButton = event.target.closest?.('[data-zone-exit]');
      if (exitButton) {
        clearSession();
        window.location.reload();
        return;
      }
      const backButton = event.target.closest?.('[data-zone-back]');
      if (backButton) {
        event.preventDefault();
        renderDirectory();
        return;
      }
      const openLink = event.target.closest?.('[data-zone-open]');
      if (openLink) {
        event.preventDefault();
        renderContent();
      }
    });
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
    bindExperienceActions();
    try {
      window.sessionStorage.removeItem('ning-li-zone-key-v1');
    } catch {}
    if (entryUsername && usernameField && !usernameField.value) usernameField.value = entryUsername;
    if (!form || !usernameField || !passwordField || !gate || !unlocked || !submit || !submitLabel) return;
    submit.dataset.label = submitLabel.textContent || '';
    form.addEventListener('submit', handleSubmit);
    usernameField.addEventListener('input', clearFieldError);
    passwordField.addEventListener('input', clearFieldError);
    bindPasswordToggle();
    window.addEventListener('message', handleFrameMessage);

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
