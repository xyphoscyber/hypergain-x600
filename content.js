/**
 * 🎧 HyperGain X600 — Content Script v2
 * Bridges popup/background with the AudioEngine, handles keyboard shortcuts,
 * and ensures AudioContext is resumed on user interaction.
 *
 * @version 2.0.0
 * @license MIT
 */

(function () {
  'use strict';

  if (window.__HYPERGAIN_CONTENT_SCRIPT__) return;
  window.__HYPERGAIN_CONTENT_SCRIPT__ = true;

  const ContentBridge = {
    heartbeatInterval: null,

    init() {
      this._injectAudioEngine();
      this._setupMessageListener();
      this._setupKeyboardShortcuts();
      this._startHeartbeat();
    },

    _injectAudioEngine() {
      const script = document.createElement('script');
      script.src = chrome.runtime.getURL('audio-engine.js');
      script.onload = () => script.remove();
      (document.head || document.documentElement).appendChild(script);
    },

    _setupMessageListener() {
      chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        const engine = window.__HYPERGAIN_ENGINE__;

        if (!engine) {
          sendResponse({ success: false, error: 'Audio engine not ready' });
          return true;
        }

        // Always try to resume context on any action
        if (engine.context && engine.context.state === 'suspended') {
          engine.context.resume().catch(() => {});
        }

        try {
          switch (request.action) {
            case 'setGain':
              engine.setGain(request.value);
              sendResponse({ success: true, state: engine.getState() });
              break;

            case 'getState':
              sendResponse({ success: true, state: engine.getState() });
              break;

            case 'toggleMute':
              const muted = engine.toggleMute();
              sendResponse({ success: true, muted, state: engine.getState() });
              break;

            case 'setMute':
              engine.setMute(request.value);
              sendResponse({ success: true, state: engine.getState() });
              break;

            case 'resetVolume':
              engine.setGain(1.0);
              engine.setMute(false);
              sendResponse({ success: true, state: engine.getState() });
              break;

            case 'volumeUp':
              engine.setGain(Math.min(6.0, engine.gain + 0.1));
              sendResponse({ success: true, state: engine.getState() });
              break;

            case 'volumeDown':
              engine.setGain(Math.max(0, engine.gain - 0.1));
              sendResponse({ success: true, state: engine.getState() });
              break;

            case 'resumeContext':
              if (engine.context && engine.context.state === 'suspended') {
                engine.context.resume().then(() => {
                  sendResponse({ success: true, resumed: true, state: engine.getState() });
                }).catch(err => {
                  sendResponse({ success: false, error: err.message });
                });
              } else {
                sendResponse({ success: true, resumed: false, state: engine.getState() });
              }
              break;

            default:
              sendResponse({ success: false, error: 'Unknown action' });
          }
        } catch (err) {
          console.error('[🎧 HyperGain Content]', err);
          sendResponse({ success: false, error: err.message });
        }

        return true;
      });
    },

    _setupKeyboardShortcuts() {
      document.addEventListener('keydown', (e) => {
        if (!e.altKey || !e.shiftKey) return;
        const engine = window.__HYPERGAIN_ENGINE__;
        if (!engine) return;

        switch (e.key) {
          case 'ArrowUp':
            e.preventDefault();
            engine.setGain(Math.min(6.0, engine.gain + 0.1));
            this._notifyPopup();
            break;
          case 'ArrowDown':
            e.preventDefault();
            engine.setGain(Math.max(0, engine.gain - 0.1));
            this._notifyPopup();
            break;
          case 'm':
          case 'M':
            e.preventDefault();
            engine.toggleMute();
            this._notifyPopup();
            break;
          case 'r':
          case 'R':
            e.preventDefault();
            engine.setGain(1.0);
            engine.setMute(false);
            this._notifyPopup();
            break;
        }
      });
    },

    _notifyPopup() {
      try {
        chrome.runtime.sendMessage({
          action: 'stateChanged',
          state: window.__HYPERGAIN_ENGINE__.getState()
        }).catch(() => {});
      } catch (e) {}
    },

    _startHeartbeat() {
      this.heartbeatInterval = setInterval(() => {
        try {
          chrome.runtime.sendMessage({ action: 'heartbeat' }).catch(() => {});
        } catch (e) {}
      }, 25000);
    }
  };

  const checkAndInit = () => {
    if (window.__HYPERGAIN_ENGINE__) {
      ContentBridge.init();
    } else {
      setTimeout(checkAndInit, 100);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkAndInit);
  } else {
    checkAndInit();
  }
})();
