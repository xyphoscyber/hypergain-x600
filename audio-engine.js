/**
 * 🎧 HyperGain X600 — Audio Engine v2
 * Advanced Web Audio API processor with property interception for
 * sites (YouTube, Netflix, Spotify) that aggressively control media volume.
 *
 * @version 2.0.0
 * @license MIT
 */

(function () {
  'use strict';

  if (window.__HYPERGAIN_AUDIO_ENGINE__) return;
  window.__HYPERGAIN_AUDIO_ENGINE__ = true;

  const AudioEngine = {
    context: null,
    nodes: new Map(),
    gain: 1.0,
    muted: false,
    initialized: false,
    observer: null,
    pendingElements: new Set(),
    reconnectInterval: null,
    userGestureBound: false,

    init() {
      if (this.initialized) return;
      this.initialized = true;

      this._ensureContext();
      this._bindUserGestureResume();
      this._scanMediaElements();
      this._startMutationObserver();
      this._startReconnectLoop();
      this._interceptMediaCreation();
      this._interceptVolumeAPI();
      this.restoreState();

      console.log('[🎧 HyperGain] Audio engine v2 initialized');
    },

    _ensureContext() {
      if (!this.context) {
        this.context = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (this.context.state === 'suspended') {
        this.context.resume().catch(() => {});
      }
    },

    /**
     * Bind one-time user-gesture listeners to resume AudioContext.
     * Chrome's autoplay policy suspends AudioContext until user interaction.
     */
    _bindUserGestureResume() {
      if (this.userGestureBound) return;
      this.userGestureBound = true;

      const resume = () => {
        if (this.context && this.context.state === 'suspended') {
          this.context.resume().then(() => {
            console.log('[🎧 HyperGain] AudioContext resumed');
            this._applyGain();
          }).catch(() => {});
        }
      };

      const events = ['click', 'keydown', 'touchstart', 'mousedown'];
      events.forEach(evt => {
        document.addEventListener(evt, resume, { once: true, capture: true });
      });

      // Also try periodic resume attempts
      setInterval(() => {
        if (this.context && this.context.state === 'suspended') {
          this.context.resume().catch(() => {});
        }
      }, 2000);
    },

    /**
     * Scan all media elements including those inside shadow DOM.
     */
    _scanMediaElements() {
      const elements = this._queryMediaDeep();
      elements.forEach(el => this._attachToElement(el));
    },

    /**
     * Deep query that pierces shadow DOM.
     */
    _queryMediaDeep() {
      const results = new Set();
      // Light DOM
      document.querySelectorAll('audio, video').forEach(el => results.add(el));
      // Shadow DOM traversal
      const allElements = document.querySelectorAll('*');
      allElements.forEach(el => {
        if (el.shadowRoot) {
          el.shadowRoot.querySelectorAll('audio, video').forEach(e => results.add(e));
        }
      });
      return Array.from(results);
    },

    /**
     * Attach GainNode routing to a media element with property interception.
     */
    _attachToElement(el) {
      if (!el || this.nodes.has(el)) return;
      if (!el.src && !el.querySelector('source') && !el.srcObject) return;
      if (el.__HYPERGAIN_ATTACHED__) return;
      el.__HYPERGAIN_ATTACHED__ = true;

      try {
        this._ensureContext();

        // CRITICAL: Create MediaElementSource BEFORE intercepting properties
        const source = this.context.createMediaElementSource(el);
        const gainNode = this.context.createGain();

        source.connect(gainNode);
        gainNode.connect(this.context.destination);

        // Store node data with apparent (fake) volume/muted for site compatibility
        const nodeData = {
          source,
          gainNode,
          apparentVolume: 1.0,
          apparentMuted: false,
          originalDescriptorVolume: Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume'),
          originalDescriptorMuted: Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'muted')
        };

        this.nodes.set(el, nodeData);

        // Set real volume to max so GainNode has full signal to work with
        nodeData.originalDescriptorVolume.set.call(el, 1.0);
        nodeData.originalDescriptorMuted.set.call(el, false);

        // INTERCEPT: Prevent sites (YouTube, etc.) from changing real volume/muted
        this._interceptElement(el, nodeData);

        // Listen for source changes
        el.addEventListener('emptied', () => this._handleEmptied(el));
        el.addEventListener('loadstart', () => this._handleLoadStart(el));

        // Apply current gain immediately
        gainNode.gain.value = this.muted ? 0 : this.gain;

      } catch (err) {
        // Already has a MediaElementSource from another script (rare)
        console.warn('[🎧 HyperGain] Could not attach to element:', err);
        el.__HYPERGAIN_ATTACHED__ = false;
      }
    },

    /**
     * Intercept volume and muted properties on a specific element.
     * Sites like YouTube read/write these constantly. We let them
     * read/write "apparent" values while keeping the real element at 1.0/unmuted.
     */
    _interceptElement(el, nodeData) {
      const self = this;

      try {
        Object.defineProperty(el, 'volume', {
          get() { return nodeData.apparentVolume; },
          set(v) {
            const val = Math.max(0, Math.min(1, parseFloat(v) || 0));
            nodeData.apparentVolume = val;
            // Real volume stays at 1.0; GainNode handles amplification
            // But if site sets to 0, we respect mute via our own system
            if (val === 0) {
              self.setMute(true);
            } else if (self.muted && val > 0) {
              self.setMute(false);
            }
          },
          configurable: true,
          enumerable: true
        });
      } catch (e) {
        console.warn('[🎧 HyperGain] Failed to intercept volume:', e);
      }

      try {
        Object.defineProperty(el, 'muted', {
          get() { return nodeData.apparentMuted; },
          set(v) {
            nodeData.apparentMuted = !!v;
            self.setMute(!!v);
          },
          configurable: true,
          enumerable: true
        });
      } catch (e) {
        console.warn('[🎧 HyperGain] Failed to intercept muted:', e);
      }
    },

    /**
     * Global prototype interception for elements created AFTER our attachment.
     * This catches sites that create new media elements dynamically.
     */
    _interceptVolumeAPI() {
      const self = this;

      // Intercept HTMLMediaElement.prototype.volume globally
      const origVolumeDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
      if (origVolumeDesc && origVolumeDesc.set) {
        Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
          get: origVolumeDesc.get,
          set: function(v) {
            // If this element is managed by us, let our interceptor handle it
            if (this.__HYPERGAIN_ATTACHED__ && self.nodes.has(this)) {
              const nodeData = self.nodes.get(this);
              nodeData.apparentVolume = Math.max(0, Math.min(1, parseFloat(v) || 0));
              // Real volume stays at 1.0
              origVolumeDesc.set.call(this, 1.0);
              if (nodeData.apparentVolume === 0) self.setMute(true);
              else if (self.muted && nodeData.apparentVolume > 0) self.setMute(false);
            } else {
              origVolumeDesc.set.call(this, v);
            }
          },
          configurable: true,
          enumerable: true
        });
      }

      // Intercept HTMLMediaElement.prototype.muted globally
      const origMutedDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'muted');
      if (origMutedDesc && origMutedDesc.set) {
        Object.defineProperty(HTMLMediaElement.prototype, 'muted', {
          get: origMutedDesc.get,
          set: function(v) {
            if (this.__HYPERGAIN_ATTACHED__ && self.nodes.has(this)) {
              const nodeData = self.nodes.get(this);
              nodeData.apparentMuted = !!v;
              origMutedDesc.set.call(this, false); // keep real unmuted
              self.setMute(!!v);
            } else {
              origMutedDesc.set.call(this, v);
            }
          },
          configurable: true,
          enumerable: true
        });
      }
    },

    _handleEmptied(el) {
      const nodeData = this.nodes.get(el);
      if (nodeData) {
        try { nodeData.gainNode.disconnect(); } catch (e) {}
        try { nodeData.source.disconnect(); } catch (e) {}
        this.nodes.delete(el);
      }
      el.__HYPERGAIN_ATTACHED__ = false;
      this.pendingElements.add(el);
    },

    _handleLoadStart(el) {
      if (!this.nodes.has(el)) {
        this.pendingElements.add(el);
      }
    },

    _startMutationObserver() {
      this.observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE) {
              if (node.matches && (node.matches('audio') || node.matches('video'))) {
                this._attachToElement(node);
              }
              if (node.querySelectorAll) {
                node.querySelectorAll('audio, video').forEach(el => this._attachToElement(el));
              }
              // Check for shadow roots on new containers
              if (node.shadowRoot) {
                node.shadowRoot.querySelectorAll('audio, video').forEach(el => this._attachToElement(el));
              }
            }
          }
        }
      });

      this.observer.observe(document.documentElement || document.body, {
        childList: true,
        subtree: true
      });
    },

    _startReconnectLoop() {
      this.reconnectInterval = setInterval(() => {
        if (this.pendingElements.size === 0) return;
        for (const el of this.pendingElements) {
          if (el.isConnected && (el.src || el.querySelector('source') || el.srcObject)) {
            this._attachToElement(el);
            this.pendingElements.delete(el);
          }
        }
      }, 1000);
    },

    _interceptMediaCreation() {
      const self = this;

      const origAudio = window.Audio;
      window.Audio = function (...args) {
        const el = new origAudio(...args);
        setTimeout(() => self._attachToElement(el), 50);
        return el;
      };
      Object.setPrototypeOf(window.Audio, origAudio);
      window.Audio.prototype = origAudio.prototype;

      const origCreateElement = Document.prototype.createElement;
      Document.prototype.createElement = function (tagName, options) {
        const el = origCreateElement.call(this, tagName, options);
        if (tagName.toLowerCase() === 'audio' || tagName.toLowerCase() === 'video') {
          setTimeout(() => self._attachToElement(el), 50);
        }
        return el;
      };
    },

    setGain(value) {
      this.gain = Math.max(0, Math.min(6.0, parseFloat(value) || 0));
      this._applyGain();
      this._saveState();
    },

    _applyGain() {
      const effectiveGain = this.muted ? 0 : this.gain;
      for (const { gainNode } of this.nodes.values()) {
        try {
          gainNode.gain.setTargetAtTime(effectiveGain, this.context.currentTime, 0.05);
        } catch (e) {
          gainNode.gain.value = effectiveGain;
        }
      }
    },

    toggleMute() {
      this.muted = !this.muted;
      this._applyGain();
      this._saveState();
      return this.muted;
    },

    setMute(state) {
      this.muted = !!state;
      this._applyGain();
      this._saveState();
    },

    getState() {
      return {
        gain: this.gain,
        gainPercent: Math.round(this.gain * 100),
        muted: this.muted,
        activeElements: this.nodes.size,
        contextState: this.context ? this.context.state : 'closed'
      };
    },

    _saveState() {
      try {
        sessionStorage.setItem('__hypergain_state__', JSON.stringify({
          gain: this.gain,
          muted: this.muted
        }));
      } catch (e) {}
    },

    restoreState() {
      try {
        const raw = sessionStorage.getItem('__hypergain_state__');
        if (raw) {
          const state = JSON.parse(raw);
          this.gain = state.gain || 1.0;
          this.muted = state.muted || false;
          this._applyGain();
        }
      } catch (e) {}
    }
  };

  window.__HYPERGAIN_ENGINE__ = AudioEngine;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => AudioEngine.init());
  } else {
    AudioEngine.init();
  }

  window.addEventListener('load', () => {
    AudioEngine.init();
    AudioEngine.restoreState();
  });
})();
