/**
 * 🎧 HyperGain X600 — Popup Controller v2
 * Manages the popup UI, user interactions, theme switching,
 * and real-time communication with the background service worker.
 *
 * @version 2.0.0
 * @license MIT
 */

(function () {
  'use strict';

  const PopupController = {
    slider: null,
    sliderFill: null,
    volumeValue: null,
    volumeProgress: null,
    volumeIcon: null,
    statusDot: null,
    statusText: null,
    activeElements: null,
    tabTitle: null,
    muteIcon: null,
    muteLabel: null,
    isMuted: false,
    currentGain: 100,
    showNotifications: true,
    animationsEnabled: true,
    notificationTimeout: null,
    contextResumed: false,

    async init() {
      this._cacheElements();
      this._loadSettings();
      this._setupEventListeners();
      await this._resumeContext();
      await this._loadTabState();
      this._applyTheme();
    },

    _cacheElements() {
      this.slider = document.getElementById('volume-slider');
      this.sliderFill = document.getElementById('slider-fill');
      this.volumeValue = document.getElementById('volume-value');
      this.volumeProgress = document.getElementById('volume-progress');
      this.volumeIcon = document.getElementById('volume-icon');
      this.statusDot = document.getElementById('status-dot');
      this.statusText = document.getElementById('status-text');
      this.activeElements = document.getElementById('active-elements');
      this.tabTitle = document.getElementById('tab-title');
      this.muteIcon = document.getElementById('mute-icon');
      this.muteLabel = document.getElementById('mute-label');
    },

    async _loadSettings() {
      try {
        const result = await chrome.storage.local.get({
          theme: 'auto',
          animations: true,
          showNotifications: true
        });
        this.showNotifications = result.showNotifications;
        this.animationsEnabled = result.animations;
        this.themePreference = result.theme;
      } catch (e) {
        console.warn('[🎧 HyperGain] Could not load settings:', e);
      }
    },

    _applyTheme() {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      let theme = this.themePreference || 'auto';
      if (theme === 'auto') {
        theme = prefersDark ? 'dark' : 'light';
      }
      document.documentElement.setAttribute('data-theme', theme);
    },

    _setupEventListeners() {
      this.slider.addEventListener('input', (e) => {
        const value = parseInt(e.target.value, 10);
        this._updateUI(value, this.isMuted);
      });

      this.slider.addEventListener('change', (e) => {
        const value = parseInt(e.target.value, 10);
        this._sendToTab({ action: 'setGain', value: value / 100 });
      });

      document.getElementById('btn-mute').addEventListener('click', () => {
        this._sendToTab({ action: 'toggleMute' });
      });

      document.getElementById('btn-reset').addEventListener('click', () => {
        this._sendToTab({ action: 'resetVolume' });
      });

      document.getElementById('btn-boost').addEventListener('click', () => {
        this._sendToTab({ action: 'setGain', value: 3.0 });
      });

      document.getElementById('btn-max').addEventListener('click', () => {
        this._sendToTab({ action: 'setGain', value: 6.0 });
      });

      document.getElementById('btn-settings').addEventListener('click', () => {
        chrome.runtime.openOptionsPage();
      });

      document.querySelectorAll('.preset-chip').forEach(chip => {
        chip.addEventListener('click', () => {
          const value = parseInt(chip.dataset.value, 10);
          this._sendToTab({ action: 'setGain', value: value / 100 });
        });
      });

      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        this._applyTheme();
      });
    },

    /**
     * Try to resume the AudioContext when popup opens.
     * Chrome's autoplay policy may have suspended it.
     */
    async _resumeContext() {
      try {
        const response = await chrome.runtime.sendMessage({
          action: 'sendToTab',
          payload: { action: 'resumeContext' }
        });
        if (response?.success && response.resumed) {
          this.contextResumed = true;
        }
      } catch (e) {
        console.warn('[🎧 HyperGain] Could not resume context:', e);
      }
    },

    async _loadTabState() {
      try {
        const response = await chrome.runtime.sendMessage({ action: 'getTabState' });

        if (response?.success) {
          const state = response.state;
          this.currentGain = state.gainPercent;
          this.isMuted = state.muted;

          if (response.tab) {
            this.tabTitle.textContent = response.tab.title || 'Unknown Tab';
            this.tabTitle.title = response.tab.url || '';
          }

          this._updateUI(this.currentGain, this.isMuted, state);

          // Warn if context is suspended
          if (state.contextState === 'suspended') {
            this._showNotification('⚠️ Click the page to activate audio', true);
          }
        } else {
          this._showError(response?.error || 'Unable to connect to tab audio engine.');
        }
      } catch (err) {
        console.error('[🎧 HyperGain Popup]', err);
        this._showError('Extension not ready. Please refresh the page and try again.');
      }
    },

    async _sendToTab(payload) {
      // Ensure context is resumed before sending volume commands
      if (!this.contextResumed && payload.action && payload.action !== 'getState') {
        await this._resumeContext();
      }

      try {
        const response = await chrome.runtime.sendMessage({
          action: 'sendToTab',
          payload
        });

        if (response?.success && response.state) {
          const state = response.state;
          this.currentGain = state.gainPercent;
          this.isMuted = state.muted;
          this._updateUI(this.currentGain, this.isMuted, state);

          if (this.showNotifications) {
            this._showNotification(
              this.isMuted ? '🔇 Audio muted' : `🔊 Volume set to ${this.currentGain}%`
            );
          }
        } else if (response?.error) {
          this._showNotification('⚠️ ' + response.error, true);
        }
      } catch (err) {
        console.error('[🎧 HyperGain Popup] Send failed:', err);
        this._showNotification('⚠️ Could not update volume', true);
      }
    },

    _updateUI(gainPercent, muted, state = {}) {
      this.slider.value = gainPercent;
      const fillPercent = (gainPercent / 600) * 100;
      this.sliderFill.style.width = `${fillPercent}%`;

      this.volumeValue.textContent = muted ? 'MUTED' : `${gainPercent}%`;

      const circumference = 2 * Math.PI * 52;
      const offset = circumference - (gainPercent / 600) * circumference;
      this.volumeProgress.style.strokeDashoffset = offset;

      this.volumeProgress.classList.remove('muted', 'warning', 'danger');
      if (muted) {
        this.volumeProgress.classList.add('muted');
      } else if (gainPercent >= 500) {
        this.volumeProgress.classList.add('danger');
      } else if (gainPercent >= 300) {
        this.volumeProgress.classList.add('warning');
      }

      let icon = '🔊';
      if (muted) icon = '🔇';
      else if (gainPercent === 0) icon = '🔈';
      else if (gainPercent <= 50) icon = '🔉';
      else if (gainPercent >= 400) icon = '🔥';
      else if (gainPercent >= 200) icon = '📢';

      if (this.volumeIcon.textContent !== icon) {
        this.volumeIcon.textContent = icon;
        if (this.animationsEnabled) {
          this.volumeIcon.classList.add('bump');
          setTimeout(() => this.volumeIcon.classList.remove('bump'), 300);
        }
      }

      this.statusDot.classList.remove('warning', 'danger', 'muted');
      if (muted) {
        this.statusDot.classList.add('muted');
        this.statusText.textContent = 'Muted';
      } else if (gainPercent >= 500) {
        this.statusDot.classList.add('danger');
        this.statusText.textContent = 'High Gain';
      } else if (gainPercent >= 300) {
        this.statusDot.classList.add('warning');
        this.statusText.textContent = 'Boosted';
      } else {
        this.statusText.textContent = 'Active';
      }

      const count = state.activeElements || 0;
      this.activeElements.textContent = `${count} source${count !== 1 ? 's' : ''}`;

      this.muteIcon.textContent = muted ? '🔇' : '🔊';
      this.muteLabel.textContent = muted ? 'Unmute' : 'Mute';

      document.querySelectorAll('.preset-chip').forEach(chip => {
        const val = parseInt(chip.dataset.value, 10);
        chip.classList.toggle('active', val === gainPercent && !muted);
      });
    },

    _showNotification(message, isError = false) {
      if (!this.showNotifications) return;

      let notif = document.getElementById('popup-notification');
      if (!notif) {
        notif = document.createElement('div');
        notif.id = 'popup-notification';
        notif.className = 'notification';
        document.body.appendChild(notif);
      }

      notif.textContent = message;
      if (isError) {
        notif.style.borderColor = 'var(--danger)';
        notif.style.color = 'var(--danger)';
      } else {
        notif.style.borderColor = 'var(--border)';
        notif.style.color = 'var(--text-primary)';
      }

      notif.classList.add('show');

      clearTimeout(this.notificationTimeout);
      this.notificationTimeout = setTimeout(() => {
        notif.classList.remove('show');
      }, 2000);
    },

    _showError(message) {
      const app = document.getElementById('app');
      app.innerHTML = `
        <div class="error-state fade-in">
          <div class="error-icon">⚠️</div>
          <div class="error-title">Audio Engine Not Ready</div>
          <div class="error-desc">${message}</div>
          <button class="error-btn" id="btn-retry">🔄 Try Again</button>
        </div>
      `;

      document.getElementById('btn-retry').addEventListener('click', () => {
        location.reload();
      });
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => PopupController.init());
  } else {
    PopupController.init();
  }
})();
