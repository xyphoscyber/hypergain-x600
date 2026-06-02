/**
 * 🎧 HyperGain X600 — Settings Controller
 * Manages the options page, settings persistence, and user preferences.
 *
 * @version 1.0.0
 * @license MIT
 */

(function () {
  'use strict';

  const SettingsController = {
    /** @type {Object} Default settings */
    defaults: {
      theme: 'auto',
      animations: true,
      startupGain: 1.0,
      sliderStep: 1,
      showNotifications: true
    },

    init() {
      this._cacheElements();
      this._loadSettings();
      this._setupEventListeners();
    },

    _cacheElements() {
      this.themeSelect = document.getElementById('setting-theme');
      this.animationsToggle = document.getElementById('setting-animations');
      this.startupInput = document.getElementById('setting-startup');
      this.stepInput = document.getElementById('setting-step');
      this.notificationsToggle = document.getElementById('setting-notifications');
      this.saveBtn = document.getElementById('btn-save');
      this.resetBtn = document.getElementById('btn-reset-defaults');
      this.closeBtn = document.getElementById('btn-close');
      this.saveToast = document.getElementById('save-toast');
    },

    async _loadSettings() {
      try {
        const settings = await chrome.storage.local.get(this.defaults);
        this.themeSelect.value = settings.theme;
        this.animationsToggle.checked = settings.animations;
        this.startupInput.value = Math.round((settings.startupGain || 1.0) * 100);
        this.stepInput.value = settings.sliderStep;
        this.notificationsToggle.checked = settings.showNotifications;
        this._applyTheme(settings.theme);
      } catch (e) {
        console.warn('[🎧 HyperGain Settings] Load failed:', e);
      }
    },

    _setupEventListeners() {
      this.saveBtn.addEventListener('click', () => this._saveSettings());
      this.resetBtn.addEventListener('click', () => this._resetDefaults());
      this.closeBtn.addEventListener('click', () => window.close());

      this.themeSelect.addEventListener('change', (e) => {
        this._applyTheme(e.target.value);
      });

      // Auto-save on change (debounced)
      const inputs = [this.themeSelect, this.animationsToggle, this.startupInput,
                      this.stepInput, this.notificationsToggle];
      inputs.forEach(el => {
        el.addEventListener('change', () => this._saveSettings());
      });
    },

    async _saveSettings() {
      const settings = {
        theme: this.themeSelect.value,
        animations: this.animationsToggle.checked,
        startupGain: Math.max(0, Math.min(6, parseInt(this.startupInput.value, 10) / 100)) || 1.0,
        sliderStep: Math.max(1, Math.min(50, parseInt(this.stepInput.value, 10))) || 1,
        showNotifications: this.notificationsToggle.checked
      };

      try {
        await chrome.storage.local.set(settings);
        this._showToast();
      } catch (e) {
        console.error('[🎧 HyperGain Settings] Save failed:', e);
        alert('⚠️ Failed to save settings. Please try again.');
      }
    },

    async _resetDefaults() {
      if (!confirm('↩️ Reset all settings to default values?')) return;

      try {
        await chrome.storage.local.set(this.defaults);
        this._loadSettings();
        this._showToast();
      } catch (e) {
        console.error('[🎧 HyperGain Settings] Reset failed:', e);
      }
    },

    _applyTheme(theme) {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      let applied = theme;
      if (theme === 'auto') {
        applied = prefersDark ? 'dark' : 'light';
      }
      document.documentElement.setAttribute('data-theme', applied);
    },

    _showToast() {
      this.saveToast.classList.add('show');
      setTimeout(() => {
        this.saveToast.classList.remove('show');
      }, 2500);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => SettingsController.init());
  } else {
    SettingsController.init();
  }
})();
