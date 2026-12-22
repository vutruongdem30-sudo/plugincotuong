(function () {
  if (window.__COTUONG_TOAST_TTS_LOADED__) return;
  window.__COTUONG_TOAST_TTS_LOADED__ = true;

  const currentScript =
    document.currentScript ||
    (function () {
      const scripts = document.getElementsByTagName('script');
      return scripts[scripts.length - 1];
    })();

  let API_BASE = window.location.origin;
  try {
    if (currentScript && currentScript.src) {
      API_BASE = new URL(currentScript.src, window.location.href).origin;
    }
  } catch (_) {}

  const STORAGE_KEY = 'cotuong_toast_tts_enabled';
  const DEDUP_WINDOW_MS = 2200;

  let enabled = true;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) enabled = saved === 'true';
  } catch (_) {}

  const audio = new Audio();
  const queue = [];
  const urlCache = new Map();

  let isBusy = false;
  let lastText = '';
  let lastTime = 0;
  let unlocked = false;

  function unlockAudio() {
    if (unlocked) return;
    unlocked = true;
    const silent = new Audio();
    silent.src =
      'data:audio/mp3;base64,//uQxAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAACcQCA';
    silent.play().catch(() => {});
  }

  ['pointerdown', 'keydown', 'touchstart'].forEach((evt) => {
    window.addEventListener(evt, unlockAudio, { once: true, passive: true });
  });

  function cleanMessage(raw) {
    if (!raw) return '';
    const div = document.createElement('div');
    div.innerHTML = String(raw);
    return (div.textContent || div.innerText || '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function extractToastMessage(args) {
    if (!args || !args.length) return '';
    const first = args[0];
    if (typeof first === 'string' || typeof first === 'number') {
      return cleanMessage(first);
    }
    if (first && typeof first === 'object') {
      return cleanMessage(first.message || first.text || first.msg || '');
    }
    return '';
  }

  function fallbackSpeak(text) {
    if (!('speechSynthesis' in window)) return Promise.resolve();
    return new Promise((resolve) => {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'vi-VN';
        const voices = window.speechSynthesis.getVoices();
        const viVoice = voices.find((v) => /vi/i.test(v.lang));
        if (viVoice) utter.voice = viVoice;
        utter.onend = resolve;
        utter.onerror = resolve;
        window.speechSynthesis.speak(utter);
      } catch (_) {
        resolve();
      }
    });
  }

  async function fetchAudioUrls(text) {
    if (urlCache.has(text)) return urlCache.get(text);
    const res = await fetch(`${API_BASE}/api/prepare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const urls = Array.isArray(data.audioUrls) ? data.audioUrls : [];
    if (urls.length) {
      if (urlCache.size > 100) {
        const firstKey = urlCache.keys().next().value;
        urlCache.delete(firstKey);
      }
      urlCache.set(text, urls);
    }
    return urls;
  }

  function playUrlList(urls) {
    return new Promise((resolve) => {
      let idx = 0;

      const cleanup = () => {
        audio.onended = null;
        audio.onerror = null;
      };

      const next = () => {
        if (!enabled || idx >= urls.length) {
          cleanup();
          resolve();
          return;
        }
        audio.src = urls[idx++];
        audio.play().catch(() => {
          cleanup();
          resolve();
        });
      };

      audio.onended = next;
      audio.onerror = next;
      next();
    });
  }

  async function processQueue() {
    if (isBusy) return;
    isBusy = true;

    while (queue.length > 0) {
      const text = queue.shift();
      if (!enabled) continue;

      try {
        const urls = await fetchAudioUrls(text);
        if (!enabled) continue;
        if (urls.length) {
          await playUrlList(urls);
        } else {
          await fallbackSpeak(text);
        }
      } catch (err) {
        console.warn('[CoTuongToastTTS] Lỗi API, thử fallback:', err.message || err);
        if (enabled) await fallbackSpeak(text);
      }
    }

    isBusy = false;
  }

  function enqueueToast(text) {
    if (!enabled) return;
    const cleaned = cleanMessage(text);
    if (!cleaned) return;

    const now = Date.now();
    if (cleaned === lastText && now - lastTime < DEDUP_WINDOW_MS) return;
    lastText = cleaned;
    lastTime = now;

    if (queue.length >= 6) queue.shift();
    queue.push(cleaned);
    processQueue();
  }

  function wrapToastFn(fn) {
    if (typeof fn !== 'function' || fn.__cotuongTtsHooked) return fn;
    const wrapped = function (...args) {
      const ret = fn.apply(this, args);
      const msg = extractToastMessage(args);
      if (msg) enqueueToast(msg);
      return ret;
    };
    wrapped.__cotuongTtsHooked = true;
    return wrapped;
  }

  function hookShowToast() {
    let hooked = false;
    if (typeof window.showToast === 'function') {
      window.showToast = wrapToastFn(window.showToast);
      hooked = true;
    }
    try {
      if (typeof showToast === 'function' && showToast !== window.showToast) {
        window.showToast = wrapToastFn(showToast);
        hooked = true;
      }
    } catch (_) {}
    return hooked;
  }

  if (!hookShowToast()) {
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      if (hookShowToast() || tries >= 150) clearInterval(timer);
    }, 100);
  }

  function mountToggleButton() {
    if (document.getElementById('ct-tts-toggle')) return;
    const btn = document.createElement('button');
    btn.id = 'ct-tts-toggle';
    btn.type = 'button';

    const syncLabel = () => {
      btn.textContent = enabled ? '🔊 Giọng: Bật' : '🔇 Giọng: Tắt';
      btn.style.opacity = enabled ? '1' : '0.72';
    };

    btn.style.cssText = [
      'position:fixed',
      'left:14px',
      'bottom:14px',
      'z-index:999998',
      'padding:6px 11px',
      'border-radius:8px',
      'border:1px solid rgba(255,255,255,0.2)',
      'background:rgba(17,24,39,0.88)',
      'color:#f9fafb',
      'font:600 12px/1.2 system-ui,sans-serif',
      'cursor:pointer'
    ].join(';');

    syncLabel();
    btn.addEventListener('click', () => {
      unlockAudio();
      enabled = !enabled;
      try {
        localStorage.setItem(STORAGE_KEY, String(enabled));
      } catch (_) {}
      if (!enabled) {
        queue.length = 0;
        audio.pause();
        audio.currentTime = 0;
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      }
      syncLabel();
    });

    (document.body || document.documentElement).appendChild(btn);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountToggleButton, { once: true });
  } else {
    mountToggleButton();
  }

  window.CoTuongToastTTS = {
    speak: enqueueToast,
    setEnabled(val) {
      enabled = Boolean(val);
      try {
        localStorage.setItem(STORAGE_KEY, String(enabled));
      } catch (_) {}
      if (!enabled) {
        queue.length = 0;
        audio.pause();
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      }
    },
    isEnabled: () => enabled
  };
})();
