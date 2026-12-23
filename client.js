window.__ModuleLoader__.load({
  id: 'dsh-quota-lite',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useCallback } = React

    const ROUTE = '/api/dsh/quota-lite'
    const STYLE_ID = 'dsh-quota-lite-styles'
    const DEFAULT_DEEPSEEK_URL = 'https://platform.deepseek.com/usage'

    const DEFAULT_SETTINGS = {
      providers: { deepseek: true, opencodeGo: true, agy: true },
      refreshMinutes: 5,
      lowThresholdPercent: 15,
      showPlanTier: true,
      showResetTime: true,
      deepseekUrl: DEFAULT_DEEPSEEK_URL,
    }

    // Rendered as a plain <div> containing role="progressbar" so dsh-claude-style's
    // footer mirror embeds the block natively inside the avatar popover menu,
    // independent of skin version. The settings modal is mounted via Portal into
    // document.body so it stays outside the cloned embed node.
    const CSS = `
.dql-embed {
  width: 100%;
  box-sizing: border-box;
  padding: 4px 4px 8px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.08));
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}
.dql-embed.rail {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px 0;
  border-bottom: none;
}
.dql-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 0 2px;
  margin-bottom: 7px;
}
.dql-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
  letter-spacing: 0.03em;
}
.dql-head-right {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.dql-time {
  font-size: 10.5px;
  color: var(--dsw-alias-label-secondary);
  opacity: 0.78;
  margin-right: 2px;
}
.dql-icon-btn {
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  padding: 0;
  transition: background-color 120ms ease, color 120ms ease;
}
.dql-icon-btn:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent);
  color: var(--dsw-alias-label-primary);
}
.dql-icon-btn:disabled { opacity: 0.45; cursor: default; }
@keyframes dql-spin { to { transform: rotate(360deg); } }
.dql-spin { animation: dql-spin 0.9s linear infinite; }

.dql-ds-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 8px;
  background: color-mix(in srgb, #4d6bfe 6%, transparent);
  margin-bottom: 6px;
  text-decoration: none;
  color: inherit;
  transition: background-color 140ms ease;
}
a.dql-ds-card:hover {
  background: color-mix(in srgb, #4d6bfe 12%, transparent);
}
.dql-ds-right {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.dql-ext-arrow {
  color: color-mix(in srgb, #4d6bfe 65%, var(--dsw-alias-label-secondary));
  transition: transform 140ms ease, opacity 140ms ease;
  opacity: 0.72;
  flex: none;
}
a.dql-ds-card:hover .dql-ext-arrow {
  opacity: 1;
  transform: translate(1px, -1px);
}
.dql-brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  white-space: nowrap;
}
.dql-ds-val {
  font-size: 13px;
  font-weight: 700;
  color: color-mix(in srgb, #4d6bfe 78%, var(--dsw-alias-label-primary));
  white-space: nowrap;
}
.dql-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 8px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 3.5%, transparent);
  margin-bottom: 6px;
}
.dql-muted {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  white-space: nowrap;
}
.dql-err {
  color: var(--dsw-alias-state-error-primary, #c94a3f);
  font-size: 11px;
}

.dql-acc-card {
  padding: 6px 8px 7px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 3.2%, transparent);
  margin-bottom: 5px;
}
.dql-acc-card:last-child { margin-bottom: 0; }
.dql-acc-card.active {
  background: color-mix(in srgb, #4f7ef7 5%, var(--dsw-alias-bg-overlay, transparent));
}
.dql-acc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 5px;
}
.dql-acc-left {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.dql-acc-name {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dql-acc-card.active .dql-acc-name {
  font-weight: 700;
  color: var(--dsw-alias-label-primary);
}
.dql-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  flex: none;
  background: #10b981;
}
.dql-tier {
  font-size: 9.5px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 2px 4px;
  border-radius: 4px;
  color: #4f7ef7;
  background: color-mix(in srgb, #4f7ef7 12%, transparent);
  flex: none;
}
.dql-rows {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dql-fam-grid {
  display: grid;
  grid-template-columns: 60px 1fr;
  align-items: center;
  gap: 4px;
}
.dql-fam-rows {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.dql-bar-row {
  display: grid;
  grid-template-columns: 16px 1fr 31px 22px;
  align-items: center;
  gap: 4px;
}
.dql-bar-row.no-reset {
  grid-template-columns: 16px 1fr 31px;
}
.dql-grp {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  white-space: nowrap;
  min-width: 0;
}
.dql-grp-text {
  overflow: hidden;
  text-overflow: ellipsis;
}
.dql-win {
  font-size: 10.5px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary);
  text-align: right;
  white-space: nowrap;
}
.dql-track {
  height: 6px;
  border-radius: 999px;
  overflow: hidden;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent);
}
.dql-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 220ms ease;
}
.dql-fill.gemini { background: #4f7ef7; }
.dql-fill.claude { background: #d97757; }
.dql-fill.opencode { background: #10a37f; }
.dql-fill.warn { background: #d97706; }
.dql-fill.err  { background: #dc2626; }
.dql-pct {
  font-size: 11px;
  font-weight: 700;
  text-align: right;
  color: var(--dsw-alias-label-primary);
  white-space: nowrap;
}
.dql-pct.warn { color: #b45309; }
.dql-pct.err  { color: #dc2626; }
.dql-rst {
  font-size: 10px;
  font-weight: 500;
  text-align: right;
  color: var(--dsw-alias-label-secondary);
  opacity: 0.85;
  white-space: nowrap;
}
.dql-rail-badge {
  font-size: 10px;
  font-weight: 700;
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
}

/* Compact centered settings modal (portaled to document.body) */
.dql-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: rgba(15, 15, 15, 0.34);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.dql-modal {
  width: 392px;
  max-width: calc(100vw - 32px);
  box-sizing: border-box;
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 20px 56px rgba(0, 0, 0, 0.22), 0 4px 14px rgba(0, 0, 0, 0.08);
  font-size: 13px;
  line-height: 1.45;
  overflow: hidden;
}
.dql-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 13px 16px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.dql-modal-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dql-modal-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 14px 16px;
}
.dql-cfg-group {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.dql-cfg-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.dql-cfg-checks {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.dql-pill-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-secondary);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: all 130ms ease;
}
.dql-pill-toggle.on {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary, #4f7ef7) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #4f7ef7) 9%, transparent);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
.dql-cfg-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.dql-cfg-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.dql-cfg-input,
.dql-cfg-select {
  height: 32px;
  padding: 0 9px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-size: 12.5px;
  box-sizing: border-box;
  outline: none;
}
.dql-cfg-input:focus,
.dql-cfg-select:focus {
  border-color: var(--dsw-alias-brand-primary, #4f7ef7);
}
.dql-cfg-url-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.dql-cfg-url-row .dql-cfg-input { flex: 1; min-width: 0; }
.dql-cfg-status-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 3.5%, transparent);
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary);
}
.dql-cfg-status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.dql-cfg-status-row strong {
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
.dql-modal-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 16px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 2%, transparent);
}
.dql-foot-btns {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.dql-cfg-btn {
  height: 30px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  text-decoration: none;
  white-space: nowrap;
}
.dql-cfg-btn:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-2);
}
.dql-cfg-btn.primary {
  border-color: transparent;
  background: var(--dsw-alias-brand-primary, #4f7ef7);
  color: #fff;
}
.dql-cfg-btn.primary:hover:not(:disabled) {
  opacity: 0.92;
  background: var(--dsw-alias-brand-primary, #4f7ef7);
}
.dql-cfg-btn:disabled { opacity: 0.5; cursor: default; }
.dql-cfg-msg {
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary);
}
.dql-cfg-msg.ok { color: var(--dsw-alias-state-success-primary, #10b981); }
.dql-cfg-msg.err { color: var(--dsw-alias-state-error-primary, #dc2626); }
`

    function ensureStyles() {
      let el = document.getElementById(STYLE_ID)
      if (!el) {
        el = document.createElement('style')
        el.id = STYLE_ID
        document.head.appendChild(el)
      }
      el.textContent = CSS
      return () => {
        const node = document.getElementById(STYLE_ID)
        if (node) node.remove()
      }
    }

    function DeepSeekLogo() {
      return h('svg', {
        width: 14,
        height: 14,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': true,
        style: { flex: 'none' },
      },
        h('path', {
          d: 'M20.8 11.4c-.5 4.2-3.9 7.1-8.2 7.1-4.6 0-8.1-3.2-8.1-7.4 0-3.3 2.1-5.8 5.2-6.5.6-.1 1.1.3 1.1.9 0 .4-.2.8-.6.9-1.7.5-2.8 2-2.8 3.9 0 2.6 2 4.6 4.9 4.6 2.7 0 4.8-1.7 5.2-4.2l-1.9.6c-.4.1-.9-.1-1-.5-.1-.4.1-.9.5-1l3.6-1.2c.6-.2 1.2.3 1.1 1l-.2 1.8z',
          fill: '#4d6bfe',
        }),
        h('circle', { cx: 11.8, cy: 11.2, r: 1.5, fill: '#4d6bfe' }),
      )
    }

    function GeminiLogo() {
      return h('svg', {
        width: 12,
        height: 12,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': true,
        style: { flex: 'none' },
      },
        h('path', {
          d: 'M12 2c.7 5.4 4.6 9.3 10 10-5.4.7-9.3 4.6-10 10-.7-5.4-4.6-9.3-10-10 5.4-.7 9.3-4.6 10-10z',
          fill: '#4f7ef7',
        }),
      )
    }

    function ClaudeLogo() {
      return h('svg', {
        width: 12,
        height: 12,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': true,
        style: { flex: 'none' },
      },
        h('path', {
          d: 'M12 2.5v19M2.5 12h19M5.3 5.3l13.4 13.4M18.7 5.3L5.3 18.7',
          stroke: '#d97757',
          strokeWidth: 2.5,
          strokeLinecap: 'round',
        }),
      )
    }

    function OpenCodeLogo() {
      return h('svg', {
        width: 13,
        height: 13,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': true,
        style: { flex: 'none' },
      },
        h('rect', { x: 2, y: 3, width: 20, height: 18, rx: 4, fill: '#10a37f', fillOpacity: 0.14 }),
        h('path', { d: 'M7.5 9.5l3 2.5-3 2.5M12.5 14.5h4', stroke: '#10a37f', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      )
    }

    function ExternalArrowIcon({ size = 11 }) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2.2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        className: 'dql-ext-arrow',
        'aria-hidden': true,
      },
        h('path', { d: 'M7 17L17 7' }),
        h('path', { d: 'M9 7h8v8' }),
      )
    }

    function RefreshIcon({ spinning }) {
      return h('svg', {
        width: 11,
        height: 11,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        className: spinning ? 'dql-spin' : undefined,
        'aria-hidden': true,
      },
        h('path', { d: 'M21 12a9 9 0 1 1-2.64-6.36' }),
        h('path', { d: 'M21 3v6h-6' }),
      )
    }

    function GearIcon() {
      return h('svg', {
        width: 12,
        height: 12,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.9,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
      },
        h('circle', { cx: 12, cy: 12, r: 3 }),
        h('path', { d: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c0 .66.39 1.26 1 1.51H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z' }),
      )
    }

    function CloseIcon() {
      return h('svg', {
        width: 14,
        height: 14,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        'aria-hidden': true,
      },
        h('path', { d: 'M18 6L6 18M6 6l12 12' }),
      )
    }

    function safeExternalUrl(url) {
      if (typeof url !== 'string' || !url.trim()) return DEFAULT_DEEPSEEK_URL
      try {
        const u = new URL(url.trim())
        return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : DEFAULT_DEEPSEEK_URL
      } catch {
        return DEFAULT_DEEPSEEK_URL
      }
    }

    function currencySymbol(code) {
      if (code === 'CNY') return '¥'
      if (code === 'USD') return '$'
      return `${code} `
    }

    function modelFamilyMeta(label) {
      if (/claude|gpt/i.test(label)) {
        return { key: 'claude', name: 'Claude', fullTitle: 'Claude and GPT models', logo: ClaudeLogo }
      }
      if (/gemini/i.test(label)) {
        return { key: 'gemini', name: 'Gemini', fullTitle: 'Gemini Models', logo: GeminiLogo }
      }
      return { key: 'opencode', name: String(label || 'Models'), fullTitle: String(label || 'Models'), logo: OpenCodeLogo }
    }

    function formatTime(ts) {
      if (!ts) return ''
      const d = new Date(ts)
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    }

    function formatShortReset(iso, remainingPercent) {
      if (!iso) return remainingPercent >= 100 ? '满' : ''
      const diffMs = Date.parse(iso) - Date.now()
      if (!Number.isFinite(diffMs) || diffMs <= 0) return '今'
      const totalMin = Math.ceil(diffMs / 60_000)
      if (totalMin >= 1440) return `${Math.floor(totalMin / 1440)}d`
      if (totalMin >= 60) return `${Math.floor(totalMin / 60)}h`
      return `${totalMin}m`
    }

    function formatFullReset(iso, remainingPercent) {
      if (!iso) return remainingPercent >= 100 ? '满额' : ''
      const diffMs = Date.parse(iso) - Date.now()
      if (!Number.isFinite(diffMs) || diffMs <= 0) return '即将重置'
      const totalMin = Math.ceil(diffMs / 60_000)
      const d = Math.floor(totalMin / 1440)
      const hh = Math.floor((totalMin % 1440) / 60)
      const mm = totalMin % 60
      if (d > 0) return `${d}天${hh}时后重置`
      if (hh > 0) return `${hh}时${mm}分后重置`
      return `${mm}分后重置`
    }

    function severityOf(remainingPercent, lowThreshold) {
      if (remainingPercent <= lowThreshold) return 'err'
      if (remainingPercent < 40) return 'warn'
      return ''
    }

    function mergeSettings(raw) {
      const input = raw && typeof raw === 'object' ? raw : {}
      const prov = input.providers && typeof input.providers === 'object' ? input.providers : {}
      return {
        providers: {
          deepseek: prov.deepseek !== false,
          opencodeGo: prov.opencodeGo !== false,
          agy: prov.agy !== false,
        },
        refreshMinutes: Number.isFinite(Number(input.refreshMinutes)) ? Number(input.refreshMinutes) : 5,
        lowThresholdPercent: Number.isFinite(Number(input.lowThresholdPercent)) ? Number(input.lowThresholdPercent) : 15,
        showPlanTier: input.showPlanTier !== false,
        showResetTime: input.showResetTime !== false,
        deepseekUrl: safeExternalUrl(input.deepseekUrl),
      }
    }

    function BarRow({ familyLabel, win, lowThreshold, tone, showResetTime }) {
      const pct = Math.max(0, Math.min(100, win.remainingPercent))
      const sev = severityOf(pct, lowThreshold)
      const barTone = sev || tone || 'gemini'
      const fullReset = formatFullReset(win.resetAt, pct)
      const tip = `${familyLabel ? familyLabel + ' · ' : ''}${win.label} 剩余 ${pct}%${fullReset ? ' · ' + fullReset : ''}`
      return h('div', { className: `dql-bar-row${showResetTime ? '' : ' no-reset'}`, title: tip },
        h('span', { className: 'dql-win' }, win.label),
        h('div', {
          className: 'dql-track',
          role: 'progressbar',
          'aria-valuemin': 0,
          'aria-valuemax': 100,
          'aria-valuenow': pct,
          'aria-label': tip,
        },
          h('div', {
            className: `dql-fill ${barTone}`,
            style: { width: `${pct}%` },
          }),
        ),
        h('span', { className: `dql-pct${sev ? ' ' + sev : ''}` }, `${pct}%`),
        showResetTime ? h('span', { className: 'dql-rst' }, formatShortReset(win.resetAt, pct)) : null,
      )
    }

    async function fetchQuota(force = false) {
      const res = await fetch(force ? `${ROUTE}?force=1` : ROUTE, {
        method: 'GET',
        credentials: 'same-origin',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      return data
    }

    async function postQuota(payload) {
      const res = await fetch(ROUTE, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      return data
    }

    function SettingsModal({ settings, snapshot, onClose, onSaved }) {
      const [draft, setDraft] = useState(() => mergeSettings(settings))
      const [saving, setSaving] = useState(false)
      const [notice, setNotice] = useState({ kind: '', text: '' })

      useEffect(() => {
        const onKey = (e) => {
          if (e.key === 'Escape') onClose()
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
      }, [onClose])

      const toggleProv = (key) => {
        setNotice({ kind: '', text: '' })
        setDraft((s) => ({ ...s, providers: { ...s.providers, [key]: !s.providers[key] } }))
      }

      const handleSave = async () => {
        setSaving(true)
        setNotice({ kind: '', text: '' })
        try {
          const data = await postQuota({ action: 'saveSettings', settings: draft })
          onSaved(data)
          onClose()
        } catch (err) {
          setNotice({ kind: 'err', text: `保存失败：${err?.message || err}` })
        } finally {
          setSaving(false)
        }
      }

      const ds = snapshot?.deepseek
      const oc = snapshot?.opencodeGo
      const agy = snapshot?.agy
      const agyCount = Array.isArray(agy?.accounts) ? agy.accounts.length : 0

      return h('div', {
        className: 'dql-backdrop',
        onClick: (e) => { if (e.target === e.currentTarget) onClose() },
      },
        h('div', { className: 'dql-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': '额度设置' },
          h('div', { className: 'dql-modal-head' },
            h('span', { className: 'dql-modal-title' }, '额度设置'),
            h('button', { type: 'button', className: 'dql-icon-btn', 'aria-label': '关闭', onClick: onClose }, h(CloseIcon)),
          ),
          h('div', { className: 'dql-modal-body' },
            h('div', { className: 'dql-cfg-group' },
              h('div', { className: 'dql-cfg-label' }, '显示来源'),
              h('div', { className: 'dql-cfg-checks' },
                h('button', {
                  type: 'button',
                  className: `dql-pill-toggle${draft.providers.deepseek ? ' on' : ''}`,
                  'aria-pressed': draft.providers.deepseek ? 'true' : 'false',
                  onClick: () => toggleProv('deepseek'),
                }, h(DeepSeekLogo), 'DeepSeek'),
                h('button', {
                  type: 'button',
                  className: `dql-pill-toggle${draft.providers.opencodeGo ? ' on' : ''}`,
                  'aria-pressed': draft.providers.opencodeGo ? 'true' : 'false',
                  onClick: () => toggleProv('opencodeGo'),
                }, h(OpenCodeLogo), 'OpenCode Go'),
                h('button', {
                  type: 'button',
                  className: `dql-pill-toggle${draft.providers.agy ? ' on' : ''}`,
                  'aria-pressed': draft.providers.agy ? 'true' : 'false',
                  onClick: () => toggleProv('agy'),
                }, h(GeminiLogo), 'AGY'),
              ),
            ),
            h('div', { className: 'dql-cfg-grid' },
              h('div', { className: 'dql-cfg-field' },
                h('label', { className: 'dql-cfg-label' }, '自动刷新间隔'),
                h('select', {
                  className: 'dql-cfg-select',
                  value: String(draft.refreshMinutes),
                  onChange: (e) => setDraft((s) => ({ ...s, refreshMinutes: Number(e.target.value) })),
                },
                  [1, 5, 10, 15, 30, 60].map((m) => h('option', { key: m, value: String(m) }, `${m} 分钟`)),
                ),
              ),
              h('div', { className: 'dql-cfg-field' },
                h('label', { className: 'dql-cfg-label' }, '低额提醒阈值（%）'),
                h('input', {
                  type: 'number',
                  className: 'dql-cfg-input',
                  min: 5,
                  max: 50,
                  value: draft.lowThresholdPercent,
                  onChange: (e) => {
                    const n = Number(e.target.value)
                    if (Number.isFinite(n)) setDraft((s) => ({ ...s, lowThresholdPercent: n }))
                  },
                }),
              ),
            ),
            h('div', { className: 'dql-cfg-group' },
              h('div', { className: 'dql-cfg-label' }, '显示选项'),
              h('div', { className: 'dql-cfg-checks' },
                h('button', {
                  type: 'button',
                  className: `dql-pill-toggle${draft.showPlanTier ? ' on' : ''}`,
                  'aria-pressed': draft.showPlanTier ? 'true' : 'false',
                  onClick: () => setDraft((s) => ({ ...s, showPlanTier: !s.showPlanTier })),
                }, 'PRO 标签'),
                h('button', {
                  type: 'button',
                  className: `dql-pill-toggle${draft.showResetTime ? ' on' : ''}`,
                  'aria-pressed': draft.showResetTime ? 'true' : 'false',
                  onClick: () => setDraft((s) => ({ ...s, showResetTime: !s.showResetTime })),
                }, '重置倒计时'),
              ),
            ),
            h('div', { className: 'dql-cfg-field' },
              h('label', { className: 'dql-cfg-label' }, 'DeepSeek 跳转地址'),
              h('div', { className: 'dql-cfg-url-row' },
                h('input', {
                  type: 'url',
                  className: 'dql-cfg-input',
                  value: draft.deepseekUrl,
                  placeholder: DEFAULT_DEEPSEEK_URL,
                  onChange: (e) => setDraft((s) => ({ ...s, deepseekUrl: e.target.value })),
                }),
                h('button', {
                  type: 'button',
                  className: 'dql-cfg-btn',
                  onClick: () => setDraft((s) => ({ ...s, deepseekUrl: DEFAULT_DEEPSEEK_URL })),
                }, '默认'),
              ),
            ),
            snapshot ? h('div', { className: 'dql-cfg-status-list' },
              h('div', { className: 'dql-cfg-status-row' },
                h('span', null, 'DeepSeek'),
                h('strong', null, ds?.status === 'ok' && ds.primary
                  ? `${currencySymbol(ds.primary.currency)}${ds.primary.total.toFixed(2)}`
                  : ds?.status === 'disabled' ? '已关闭'
                    : ds?.status === 'missing' ? '未配 Key'
                      : ds?.message || '—'),
              ),
              h('div', { className: 'dql-cfg-status-row' },
                h('span', null, 'OpenCode Go'),
                h('strong', null, oc?.status === 'ok'
                  ? '已连接'
                  : oc?.status === 'disabled' ? '已关闭'
                    : oc?.status === 'missing' ? '未配 Key'
                      : oc?.message || '—'),
              ),
              h('div', { className: 'dql-cfg-status-row' },
                h('span', null, 'AGY'),
                h('strong', null, agy?.status === 'disabled' ? '已关闭'
                  : agyCount > 0 ? `${agyCount} 个账号`
                    : agy?.message || '—'),
              ),
            ) : null,
          ),
          h('div', { className: 'dql-modal-foot' },
            h('span', { className: `dql-cfg-msg${notice.kind ? ' ' + notice.kind : ''}` }, notice.text || '修改后立即生效'),
            h('div', { className: 'dql-foot-btns' },
              h('button', { type: 'button', className: 'dql-cfg-btn', onClick: onClose }, '取消'),
              h('button', {
                type: 'button',
                className: 'dql-cfg-btn primary',
                disabled: saving,
                onClick: handleSave,
              }, saving ? '保存中…' : '保存'),
            ),
          ),
        ),
      )
    }

    function QuotaEmbedWidget(props) {
      const wide = props.wide !== false
      const Portal = typeof props.useDocumentPortal === 'function' ? props.useDocumentPortal() : null

      const [loading, setLoading] = useState(false)
      const [modalOpen, setModalOpen] = useState(false)
      const [error, setError] = useState('')
      const [settings, setSettings] = useState(DEFAULT_SETTINGS)
      const [snapshot, setSnapshot] = useState(null)
      const mountedRef = useRef(true)

      useEffect(() => {
        mountedRef.current = true
        return () => { mountedRef.current = false }
      }, [])

      const load = useCallback(async (force = false) => {
        setLoading(true)
        setError('')
        try {
          const data = await fetchQuota(force)
          if (!mountedRef.current) return
          if (data.settings) setSettings(mergeSettings(data.settings))
          if (data.snapshot) setSnapshot(data.snapshot)
        } catch (err) {
          if (mountedRef.current) setError(String(err?.message || err))
        } finally {
          if (mountedRef.current) setLoading(false)
        }
      }, [])

      useEffect(() => {
        load(false)
        const intervalMs = Math.max(1, settings.refreshMinutes || 5) * 60_000
        const timer = setInterval(() => {
          if (document.visibilityState === 'visible') load(false)
        }, intervalMs)
        const onVis = () => {
          if (document.visibilityState === 'visible') load(false)
        }
        document.addEventListener('visibilitychange', onVis)
        return () => {
          clearInterval(timer)
          document.removeEventListener('visibilitychange', onVis)
        }
      }, [settings.refreshMinutes, load])

      const low = settings.lowThresholdPercent ?? 15
      const showPlanTier = settings.showPlanTier !== false
      const showResetTime = settings.showResetTime !== false
      const ds = snapshot?.deepseek
      const oc = snapshot?.opencodeGo
      const agy = snapshot?.agy
      const agyAccounts = Array.isArray(agy?.accounts) ? agy.accounts : []

      const hasAnyBar = (
        (settings.providers.opencodeGo && oc?.status === 'ok' && oc.windows?.length > 0) ||
        (settings.providers.agy && agyAccounts.some((a) => a.status === 'ok' && a.groups?.length > 0))
      )

      const renderDeepSeek = () => {
        if (!settings.providers.deepseek || ds?.status === 'disabled') return null
        const detail = ds?.status === 'ok' && ds.primary
          ? `充值 ${currencySymbol(ds.primary.currency)}${(ds.primary.toppedUp ?? 0).toFixed(2)} · 赠送 ${currencySymbol(ds.primary.currency)}${(ds.primary.granted ?? 0).toFixed(2)} · 点击打开官方充值/用量页`
          : `${ds?.message || 'DeepSeek'} · 点击打开官方充值/用量页`
        return h('a', {
          className: 'dql-ds-card',
          href: safeExternalUrl(settings.deepseekUrl),
          target: '_blank',
          rel: 'noopener noreferrer',
          title: detail,
        },
          h('span', { className: 'dql-brand' }, h(DeepSeekLogo), 'DeepSeek'),
          h('span', { className: 'dql-ds-right' },
            ds?.status === 'ok' && ds.primary
              ? h('span', { className: 'dql-ds-val' }, `${currencySymbol(ds.primary.currency)}${ds.primary.total.toFixed(2)}`)
              : h('span', { className: ds?.status === 'error' ? 'dql-err' : 'dql-muted' },
                  ds?.status === 'missing' ? '未配 Key' : ds?.status === 'error' ? '失败' : '—'),
            h(ExternalArrowIcon, { size: 11 }),
          ),
        )
      }

      const renderOpenCodeGo = () => {
        if (!settings.providers.opencodeGo || oc?.status === 'disabled') return null
        if (oc?.status === 'ok' && Array.isArray(oc.windows) && oc.windows.length > 0) {
          return h('div', { className: 'dql-acc-card' },
            h('div', { className: 'dql-acc-head' },
              h('span', { className: 'dql-brand' }, h(OpenCodeLogo), 'OpenCode Go'),
            ),
            h('div', { className: 'dql-fam-rows' },
              oc.windows.map((w) => h(BarRow, {
                key: w.id,
                familyLabel: 'OpenCode Go',
                win: w,
                lowThreshold: low,
                tone: 'opencode',
                showResetTime,
              })),
            ),
          )
        }
        return h('div', { className: 'dql-item', title: oc?.message || '' },
          h('span', { className: 'dql-brand' }, h(OpenCodeLogo), 'OpenCode Go'),
          h('span', { className: oc?.status === 'error' ? 'dql-err' : 'dql-muted' },
            oc?.status === 'missing' ? '未配 Key' : oc?.status === 'error' ? '失败' : '—'),
        )
      }

      const renderAgy = () => {
        if (!settings.providers.agy || agy?.status === 'disabled') return null
        if (agyAccounts.length === 0) {
          return h('div', { className: 'dql-item', title: agy?.message || '' },
            h('span', { className: 'dql-brand' }, 'AGY'),
            h('span', { className: agy?.status === 'error' ? 'dql-err' : 'dql-muted' },
              agy?.status === 'missing' ? '无 CLI' : agy?.status === 'error' ? '失败' : '—'),
          )
        }
        return agyAccounts.map((acc) => h('div', {
          key: acc.id,
          className: `dql-acc-card${acc.isActive ? ' active' : ''}`,
        },
          h('div', { className: 'dql-acc-head', title: acc.email || undefined },
            h('span', { className: 'dql-acc-left' },
              acc.isActive ? h('span', { className: 'dql-dot', title: '当前使用中' }) : null,
              h('span', { className: 'dql-acc-name' }, `AGY · ${acc.name}`),
            ),
            showPlanTier && acc.planTier ? h('span', { className: 'dql-tier' }, acc.planTier) : null,
          ),
          acc.status === 'ok' && Array.isArray(acc.groups)
            ? h('div', { className: 'dql-rows' },
                acc.groups.map((g) => {
                  const meta = modelFamilyMeta(g.label)
                  return h('div', { key: g.id, className: 'dql-fam-grid' },
                    h('span', { className: 'dql-grp', title: meta.fullTitle },
                      h(meta.logo),
                      h('span', { className: 'dql-grp-text' }, meta.name),
                    ),
                    h('div', { className: 'dql-fam-rows' },
                      g.windows.map((w) => h(BarRow, {
                        key: `${g.id}:${w.id}`,
                        familyLabel: meta.fullTitle,
                        win: w,
                        lowThreshold: low,
                        tone: meta.key,
                        showResetTime,
                      })),
                    ),
                  )
                }),
              )
            : h('div', { className: 'dql-err' }, acc.message || '查询失败'),
        ))
      }

      const modalNode = modalOpen
        ? h(SettingsModal, {
            settings,
            snapshot,
            onClose: () => setModalOpen(false),
            onSaved: (data) => {
              if (data?.settings) setSettings(mergeSettings(data.settings))
              if (data?.snapshot) setSnapshot(data.snapshot)
            },
          })
        : null

      if (!wide) {
        const okAcc = agyAccounts.find((a) => a.isActive && a.status === 'ok') || agyAccounts.find((a) => a.status === 'ok')
        const gem = okAcc?.groups?.find((g) => /gemini/i.test(g.label)) || okAcc?.groups?.[0]
        const fiveH = gem?.windows?.find((w) => w.label === '5h')
        const label = fiveH ? `${fiveH.remainingPercent}%` : (ds?.status === 'ok' && ds.primary ? `¥${ds.primary.total.toFixed(0)}` : '—')
        return h(React.Fragment, null,
          h('div', { className: 'dql-embed rail', 'data-dsh-plugin': 'quota-lite', title: `额度 ${label}` },
            h('span', { className: 'dql-rail-badge', role: 'progressbar', 'aria-valuenow': fiveH ? fiveH.remainingPercent : 0, 'aria-valuemin': 0, 'aria-valuemax': 100 }, label),
          ),
          modalNode && Portal ? h(Portal, null, modalNode) : modalNode,
        )
      }

      return h(React.Fragment, null,
        h('div', { className: 'dql-embed', 'data-dsh-plugin': 'quota-lite' },
          h('div', { className: 'dql-head' },
            h('span', { className: 'dql-title' }, '额度'),
            h('div', { className: 'dql-head-right' },
              snapshot?.updatedAt ? h('span', { className: 'dql-time' }, formatTime(snapshot.updatedAt)) : null,
              h('button', {
                type: 'button',
                className: 'dql-icon-btn',
                title: '刷新额度',
                'aria-label': '刷新额度',
                disabled: loading,
                onClick: () => load(true),
              }, h(RefreshIcon, { spinning: loading })),
              h('button', {
                type: 'button',
                className: 'dql-icon-btn',
                title: '额度设置',
                'aria-label': '额度设置',
                onClick: () => setModalOpen(true),
              }, h(GearIcon)),
            ),
          ),
          error ? h('div', { className: 'dql-err' }, `读取失败：${error}`) : null,
          !snapshot && !error ? h('div', { className: 'dql-muted', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 }, '加载中…') : null,
          renderDeepSeek(),
          renderOpenCodeGo(),
          renderAgy(),
          snapshot && !hasAnyBar ? h('span', { role: 'progressbar', 'aria-hidden': true, style: { display: 'none' } }) : null,
        ),
        modalNode && Portal ? h(Portal, null, modalNode) : modalNode,
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.effect(() => ensureStyles(), 'quota-lite: styles')
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'quota-lite',
          order: 10,
          label: '额度',
        }, QuotaEmbedWidget))
      },
    }
  },
})
