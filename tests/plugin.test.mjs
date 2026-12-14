// Tests for desktop/plugin.js. The plugin imports nothing, so it loads as is; `document` and the plugin
// context are faked. Run with `node --test tests/`.
import assert from 'node:assert/strict'
import test from 'node:test'

const { buildCss, STYLE_ATTR, default: plugin } = await import('../desktop/plugin.js')

const css = buildCss()

/** The declaration block of the first rule whose selector contains `needle`. */
function ruleFor(needle) {
  const match = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, selector]) => selector.includes(needle))

  return match ? match[2] : null
}

test('the dot is enlarged by transform, so a row never shifts', () => {
  const body = ruleFor(".portal-indicator-dot--unread")
  assert.match(body, /transform:\s*scale\(/)
  for (const layoutProp of ['width', 'height', 'margin', 'padding', 'gap']) {
    assert.doesNotMatch(body, new RegExp(`(^|[;\\s])${layoutProp}\\s*:`), `${layoutProp} would move the title`)
  }
})

test('the dot is orange and fades slowly and forever', () => {
  const body = ruleFor('.portal-indicator-dot--unread')
  assert.match(body, /background:\s*var\(--unread-mark-color\)/)
  assert.match(css, /--unread-mark-color:\s*#ff7a1a/i)
  assert.match(body, /animation:\s*unread-mark-fade\s+[\d.]+s\s+ease-in-out\s+infinite/)
  assert.match(css, /@keyframes unread-mark-fade/)
  const seconds = Number(/animation:\s*unread-mark-fade\s+([\d.]+)s/.exec(body)[1])
  assert.ok(seconds >= 2, 'a slow fade, not a blink')
})

test('only the unread state is styled; working, needs-input and the others stay as the app draws them', () => {
  const selectors = [...css.matchAll(/([^{}@]+)\{/g)].map(m => m[1].trim()).filter(s => !/^\d|^from|^to/.test(s))
  const portalRules = selectors.filter(s => s.includes('portal-'))
  assert.ok(portalRules.length > 0)
  for (const selector of portalRules) {
    assert.match(selector, /unread/, `${selector} must be scoped to unread`)
  }
  for (const other of ['working', 'needs-input', 'stalled', 'delegating', 'background', 'draft', 'idle']) {
    assert.ok(!css.includes(`data-state='${other}'`), `${other} must not be touched`)
  }
})

test('an unread row title turns semibold', () => {
  const body = ruleFor('.portal-session-title')
  assert.match(css, /\.portal-session-row:has\(> \.portal-row-mark\[data-state='unread'\]\)/)
  assert.match(body, /font-weight:\s*var\(--portal-weight-semibold,\s*600\)/)
})

test('by default the fade runs even when macOS reduces motion, but still stops while the app pauses animations', () => {
  assert.doesNotMatch(css, /prefers-reduced-motion/)
  assert.match(css, /:root\[data-renderer-animations-paused\][^{]*\{[^}]*animation:\s*none\s*!important/)
})

test('the fade beats the app\'s blanket reduced-motion rule, which is !important and would otherwise win', () => {
  // styles.css kills every animation under prefers-reduced-motion with `animation-duration: 0.01ms !important`.
  // Only an !important declaration with a higher specificity can override it.
  const body = ruleFor('.portal-indicator-dot--unread')
  assert.match(body, /animation:\s*unread-mark-fade\s+[\d.]+s\s+ease-in-out\s+infinite\s*!important/)
})

test('when respecting reduced motion the fade is not forced', () => {
  const respectful = buildCss({ respectReducedMotion: true })
  const body = /\.portal-indicator-dot--unread\s*\{([^}]*)\}/.exec(respectful)[1]
  assert.doesNotMatch(body, /animation:[^;]*!important/)
})

test('with respectReducedMotion the fade stops when the OS asks to reduce motion', () => {
  const respectful = buildCss({ respectReducedMotion: true })
  assert.match(respectful, /@media \(prefers-reduced-motion: reduce\)[^]*animation:\s*none/)
  assert.match(respectful, /:root\[data-renderer-animations-paused\][^{]*\{[^}]*animation:\s*none\s*!important/)
})

function fakeEnv() {
  const head = []
  const disposers = []
  const doc = {
    head: {
      append: node => head.push(node),
      querySelectorAll: attr => head.filter(n => attr.includes(STYLE_ATTR) && n.attrs[STYLE_ATTR] !== undefined)
    },
    createElement: () => {
      const node = {
        attrs: {}, textContent: '',
        setAttribute(k, v) { node.attrs[k] = v },
        remove() { const i = head.indexOf(node); if (i >= 0) head.splice(i, 1) }
      }

      return node
    }
  }

  return { head, disposers, doc, ctx: { onDispose: fn => disposers.push(fn) } }
}

test('register injects one stylesheet and removes it when the plugin is unloaded', () => {
  const env = fakeEnv()
  globalThis.document = env.doc
  plugin.register(env.ctx)
  assert.equal(env.head.length, 1)
  assert.equal(env.head[0].textContent, css)
  for (const dispose of env.disposers) dispose()
  assert.equal(env.head.length, 0)
})

test('a hot reload never leaves a duplicate stylesheet behind', () => {
  const env = fakeEnv()
  globalThis.document = env.doc
  plugin.register(env.ctx)
  plugin.register(env.ctx) // reloaded without the first disposer having run
  assert.equal(env.head.length, 1)
})

test('the module is a valid desktop plugin: an id and a register function', () => {
  assert.equal(plugin.id, 'unread-mark')
  assert.equal(typeof plugin.register, 'function')
})
