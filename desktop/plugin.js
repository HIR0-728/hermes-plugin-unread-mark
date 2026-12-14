/**
 * unread-mark — 新UIのサイドバーの未読マークを目立たせる(見た目だけ)。
 *
 * The redesigned sidebar marks an unread chat with a 5px dot in the text colour, which reads as a bullet.
 * This plugin injects one stylesheet that turns that dot orange, enlarges it and fades it slowly, and makes
 * the unread chat's title semibold. Nothing else is touched: working, needs-input, stalled and the other
 * states keep the app's own marks, and the plugin has no data, API or UI of its own. Disabling it removes the
 * stylesheet.
 *
 * It leans on two class names of the app (`.portal-row-mark[data-state='unread']`, `.portal-indicator-dot--unread`),
 * so an app update that renames them turns the plugin into a silent no-op.
 */

const ID = 'unread-mark'

/** Marks the injected <style>, so a reload finds and replaces a stale copy. */
export const STYLE_ATTR = 'data-hermes-plugin'

// Orange, not amber: the app already paints "needs input" in amber (#f2c230), and the two must stay apart.
const COLOR = '#ff7a1a'
// Matches the 5px dot (0.3125rem) the app draws; 1.9 makes ~9.5px. A transform, so layout never moves.
const SCALE = 1.9
const FADE_SECONDS = 2.8
const FADE_LOW = 0.25
// false: the fade also runs while macOS "reduce motion" is on (a slow opacity change, no movement).
// true: honour that OS setting and show a still dot instead.
const RESPECT_REDUCED_MOTION = false

const UNREAD_MARK = ".portal-row-mark[data-state='unread']"
const UNREAD_DOT = `${UNREAD_MARK} .portal-indicator-dot--unread`

export function buildCss({ respectReducedMotion = RESPECT_REDUCED_MOTION } = {}) {
  // The app's styles.css stops EVERY animation under prefers-reduced-motion with `!important`. Only an
  // !important declaration of higher specificity beats it, so the fade must be forced when not respecting it.
  const force = respectReducedMotion ? '' : ' !important'
  const reduced = respectReducedMotion
    ? `@media (prefers-reduced-motion: reduce) {\n  ${UNREAD_DOT} { animation: none; }\n}\n\n`
    : ''

  return `
:root { --unread-mark-color: ${COLOR}; }

${UNREAD_DOT} {
  background: var(--unread-mark-color);
  transform: scale(${SCALE});
  box-shadow: 0 0 3px 0 var(--unread-mark-color);
  animation: unread-mark-fade ${FADE_SECONDS}s ease-in-out infinite${force};
}

@keyframes unread-mark-fade {
  0%, 100% { opacity: 1; }
  50% { opacity: ${FADE_LOW}; }
}

.portal-session-row:has(> ${UNREAD_MARK}) .portal-session-title {
  font-weight: var(--portal-weight-semibold, 600);
}

.portal-hidden-dot[data-attention='unread'] {
  background: var(--unread-mark-color);
}

${reduced}:root[data-renderer-animations-paused] ${UNREAD_DOT} { animation: none !important; }
`.trim() + '\n'
}

export default {
  id: ID,
  name: 'Unread mark',
  description: 'A louder unread marker in the sidebar: a larger orange dot that fades slowly, and a semibold title.',
  register(ctx) {
    // A hot reload can register again before the old disposer ran: never leave two copies.
    for (const stale of document.head.querySelectorAll(`style[${STYLE_ATTR}="${ID}"]`)) stale.remove()

    const style = document.createElement('style')
    style.setAttribute(STYLE_ATTR, ID)
    style.textContent = buildCss()
    document.head.append(style)
    ctx.onDispose(() => style.remove())
  }
}
