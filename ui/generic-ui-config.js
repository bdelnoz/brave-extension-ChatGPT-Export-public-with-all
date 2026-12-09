/* NoXoZ Generic UI - v7.0.3. Immutable defaults; host overrides via NoXoZGenericUIHostConfig before loading. */
(function (global) {
  'use strict';
  const host = global.NoXoZGenericUIHostConfig || {};
  const defaults = {
    button: { resizable: false }, mini: { resizable: true, defaultWidth: 126, minWidth: 24, minHeight: 24 },
    maxiUser: { resizable: true, defaultWidth: 274, minWidth: 24, minHeight: 24 },
    maxiDev: { resizable: true, defaultWidth: 314, minWidth: 24, minHeight: 24 }
  };
  const modes = Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, Object.freeze({...value, ...host.modes?.[key]})]));
  global.NoXoZGenericUIConfig = Object.freeze({
    defaultOpenMode: 'mini', safeMargin: 8,
    supportUrl: 'https://donate.stripe.com/6oUdRbfsifpQ8DzbbWfQI00',
    ...host, signature: '@NoXoZ.be', modes: Object.freeze(modes)
  });
}(window));
