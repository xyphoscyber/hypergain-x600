/**
 * 🎧 HyperGain X600 — Background Service Worker
 * Manages tab state persistence, keyboard command handling,
 * cross-tab synchronization, and badge updates.
 *
 * @version 1.0.0
 * @license MIT
 */

'use strict';

const BackgroundService = {
  /** @type {Map<number, Object>} Tab ID -> state cache */
  tabStates: new Map(),

  init() {
    this._setupCommandListeners();
    this._setupTabListeners();
    this._setupMessageListener();
    this._setupInstallHandler();
  },

  /**
   * Handle keyboard shortcut commands from manifest.
   */
  _setupCommandListeners() {
    chrome.commands.onCommand.addListener(async (command, tab) => {
      if (!tab || !tab.id) return;

      const actionMap = {
        'toggle_mute': 'toggleMute',
        'volume_up': 'volumeUp',
        'volume_down': 'volumeDown',
        'reset_volume': 'resetVolume'
      };

      const action = actionMap[command];
      if (!action) return;

      try {
        const response = await chrome.tabs.sendMessage(tab.id, { action });
        if (response?.success) {
          this._cacheState(tab.id, response.state);
          this._updateBadge(tab.id, response.state);
        }
      } catch (err) {
        console.warn('[🎧 HyperGain BG] Command failed:', err);
      }
    });
  },

  /**
   * Handle tab events (close, update, activate).
   */
  _setupTabListeners() {
    // Clean up on tab close
    chrome.tabs.onRemoved.addListener((tabId) => {
      this.tabStates.delete(tabId);
    });

    // Update badge when tab becomes active
    chrome.tabs.onActivated.addListener(async ({ tabId }) => {
      const cached = this.tabStates.get(tabId);
      if (cached) {
        this._updateBadge(tabId, cached);
      } else {
        try {
          const response = await chrome.tabs.sendMessage(tabId, { action: 'getState' });
          if (response?.success) {
            this._cacheState(tabId, response.state);
            this._updateBadge(tabId, response.state);
          }
        } catch (e) {
          this._updateBadge(tabId, { gainPercent: 100, muted: false });
        }
      }
    });

    // Clear cache on navigation to new page
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (changeInfo.status === 'loading') {
        this.tabStates.delete(tabId);
        this._updateBadge(tabId, { gainPercent: 100, muted: false });
      }
    });
  },

  /**
   * Handle messages from content scripts and popup.
   */
  _setupMessageListener() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      // Heartbeat — just acknowledge
      if (request.action === 'heartbeat') {
        sendResponse({ ok: true });
        return false;
      }

      // State changed notification from content script
      if (request.action === 'stateChanged' && sender.tab) {
        this._cacheState(sender.tab.id, request.state);
        this._updateBadge(sender.tab.id, request.state);
        sendResponse({ ok: true });
        return false;
      }

      // Popup requesting state for current tab
      if (request.action === 'getTabState') {
        chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
          if (!tabs[0]) {
            sendResponse({ success: false, error: 'No active tab' });
            return;
          }
          const tabId = tabs[0].id;
          const cached = this.tabStates.get(tabId);

          if (cached) {
            sendResponse({ success: true, state: cached, tab: { title: tabs[0].title, url: tabs[0].url } });
          } else {
            try {
              const response = await chrome.tabs.sendMessage(tabId, { action: 'getState' });
              if (response?.success) {
                this._cacheState(tabId, response.state);
                sendResponse({ success: true, state: response.state, tab: { title: tabs[0].title, url: tabs[0].url } });
              } else {
                sendResponse({ success: false, error: response?.error || 'Unknown' });
              }
            } catch (err) {
              sendResponse({ success: false, error: 'Tab not ready. Try reloading the page.' });
            }
          }
        });
        return true; // async
      }

      // Popup sending action to current tab
      if (request.action === 'sendToTab') {
        chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
          if (!tabs[0]) {
            sendResponse({ success: false, error: 'No active tab' });
            return;
          }
          try {
            const response = await chrome.tabs.sendMessage(tabs[0].id, request.payload);
            if (response?.success && response.state) {
              this._cacheState(tabs[0].id, response.state);
              this._updateBadge(tabs[0].id, response.state);
            }
            sendResponse(response || { success: false });
          } catch (err) {
            sendResponse({ success: false, error: err.message });
          }
        });
        return true; // async
      }

      return false;
    });
  },

  /**
   * Cache tab state in memory.
   */
  _cacheState(tabId, state) {
    this.tabStates.set(tabId, { ...state, timestamp: Date.now() });
  },

  /**
   * Update extension badge to show current volume level.
   */
  _updateBadge(tabId, state) {
    const text = state.muted ? '🔇' : `${state.gainPercent}%`;
    const color = state.muted ? '#e74c3c' :
                  state.gainPercent > 200 ? '#e67e22' :
                  state.gainPercent > 100 ? '#f39c12' : '#2ecc71';

    chrome.action.setBadgeText({ text: text.length > 4 ? text.slice(0, 4) : text, tabId });
    chrome.action.setBadgeBackgroundColor({ color, tabId });
  },

  /**
   * Handle extension install/update.
   */
  _setupInstallHandler() {
    chrome.runtime.onInstalled.addListener((details) => {
      if (details.reason === 'install') {
        console.log('[🎧 HyperGain] Extension installed');
        // Set default settings
        chrome.storage.local.set({
          theme: 'auto',
          animations: true,
          startupGain: 1.0,
          showNotifications: true,
          sliderStep: 1
        });
      }
    });
  }
};

BackgroundService.init();
