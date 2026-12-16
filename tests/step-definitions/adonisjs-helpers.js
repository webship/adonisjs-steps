'use strict';

// Helpers of the step definitions of this pack: apps built with AdonisJS, with
// pages rendered on the server (templates, with a little JavaScript that
// starts on the page) or drawn in the browser from a page object the server
// sends (a single-page app whose server answers each visit with the next page).
//
// Every wait reads the app's own signals, never the clock:
//
// - A page drawn in the browser carries its page object
//   (`<script data-page="app" type="application/json">`, or a `data-page`
//   attribute on the element the app is drawn into). It is ready when that
//   element holds what the app drew, and no visit is in flight: the app's
//   router announces each visit on the document (`inertia:start`, then
//   `inertia:finish`), which the script every document carries counts.
// - A page rendered on the server is ready when it has loaded and the
//   components its script starts are started: an element with `x-data` carries
//   its data (`_x_dataStack`) once the script has taken it over.
// - Two animation frames pass before the page is read, so what the app drew
//   after its last signal is on the screen.

const { gotoUrl, friendly } = require('webship-js/tests/step-definitions/webship');

/**
 * The per-assertion wait budget: `minWaitTime.page` from cucumber.js, at least
 * 10 seconds. Kept below webship-js's 45 second step timeout.
 */
function budget(world) {
  return Math.max((world && world.minWaitTime && world.minWaitTime.page) || 0, 10000);
}

/** White space collapsed and trimmed. */
function clean(text) {
  return String(text === null || text === undefined ? '' : text).replace(/\s+/g, ' ').trim();
}

/** Letter case and white space ignored. */
function same(a, b) {
  return clean(a).toLowerCase() === clean(b).toLowerCase();
}

/** A list for an error message: `"a", "b", "c"` or `(none)`. */
function listed(values) {
  const items = [...new Set((values || []).map(clean).filter(Boolean))];
  return items.length ? items.map((item) => `"${item}"`).join(', ') : '(none)';
}

/** The app's root without a trailing slash. */
function siteRoot(world) {
  return String(world.launchUrl || (world.parameters && world.parameters.launchUrl) || '').replace(/\/+$/, '');
}

/** Join the app's root and a path with exactly one slash. Absolute URLs pass through. */
function siteUrl(world, url) {
  if (!url) return siteRoot(world) + '/';
  if (/^https?:\/\//i.test(url)) return url;
  return siteRoot(world) + '/' + String(url).replace(/^\/+/, '');
}

/** The path of an address, without the query, the fragment and a trailing slash. */
function pathOf(url) {
  try {
    return new URL(url, 'https://x.invalid').pathname.replace(/\/+$/, '') || '/';
  } catch {
    return String(url || '');
  }
}

/** The path of the page the browser shows. */
function currentPath(world) {
  return pathOf(world.page.url());
}

/** A failure with what was expected, what was found and where to look. */
function failure(world, message, hint) {
  const url = world && world.page ? world.page.url() : '';
  if (/^chrome-error:/.test(url)) {
    return friendly({ message: `${message} But the browser shows its own error page (${url}): the request was cut before the app answered.`, hint: 'Nothing is wrong with the scenario: the browser cuts every request in flight when the network of the machine changes (a container starting or stopping on it). Run it again.' });
  }
  return friendly({ message, hint });
}

// ---------------------------------------------------------------------------
// The documents of a page
// ---------------------------------------------------------------------------

const TRACKED = new WeakMap();

/**
 * The main documents of a page, kept from the moment it opens (onNewPage
 * attaches the recorder): the address, the method, the status, the headers
 * and the body of each, newest last.
 */
function documents(page) {
  let list = TRACKED.get(page);
  if (!list) {
    list = [];
    TRACKED.set(page, list);
    page.on('response', (response) => {
      const request = response.request();
      if (request.resourceType() !== 'document' || request.frame() !== page.mainFrame()) return;
      const entry = { url: response.url(), method: request.method(), status: response.status(), headers: response.headers(), body: null };
      list.push(entry);
      if (list.length > 20) list.shift();
      if (entry.status < 300 || entry.status >= 400) {
        response.text().then((text) => { entry.body = text; }).catch(() => { entry.body = ''; });
      }
    });
  }
  return list;
}

/** The last main document the page loaded that was not a redirect, or null. */
function lastDocument(page) {
  const list = documents(page).filter((d) => d.status < 300 || d.status >= 400);
  return list.length ? list[list.length - 1] : null;
}

// ---------------------------------------------------------------------------
// The script every document of the run carries
// ---------------------------------------------------------------------------

/**
 * Put into every document before the app's own scripts (addInitScript): an
 * identity of the document (a full page load gives a new one, a visit drawn in
 * the browser keeps it), the visits in flight (the router of a page drawn in
 * the browser announces each one on the document), the visits seen, and the
 * messages the page showed in its live regions (a message that goes away by
 * itself is still known after it went).
 */
function documentScript() {
  if (window.__webshipAdonis) return;
  const state = { document: Math.random().toString(36).slice(2) + Date.now().toString(36), inFlight: 0, visits: 0, messages: [] };
  Object.defineProperty(window, '__webshipAdonis', { value: state, enumerable: false });
  document.addEventListener('inertia:start', () => { state.inFlight += 1; state.visits += 1; });
  document.addEventListener('inertia:finish', () => { state.inFlight = Math.max(0, state.inFlight - 1); });
  const remember = () => {
    for (const el of document.querySelectorAll('[aria-live], [role="alert"], [role="status"]')) {
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (text && !state.messages.includes(text)) {
        state.messages.push(text);
        if (state.messages.length > 50) state.messages.shift();
      }
    }
  };
  const start = () => {
    remember();
    new MutationObserver(remember).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
}

/** The identity of the document the page shows (see documentScript). */
async function documentId(world) {
  return world.page.evaluate(() => (window.__webshipAdonis ? window.__webshipAdonis.document : '')).catch(() => '');
}

/** The messages the page showed in its live regions since it loaded. */
async function shownMessages(world) {
  return world.page.evaluate(() => (window.__webshipAdonis ? window.__webshipAdonis.messages.slice() : [])).catch(() => []);
}

// ---------------------------------------------------------------------------
// The app's own signals
// ---------------------------------------------------------------------------

/**
 * What the page says about the app: whether it is drawn in the browser from a
 * page object (`spa`), the page object's component and address, whether the
 * development server serves it, and the visits in flight.
 */
async function appInfo(world) {
  return world.page.evaluate(() => {
    const script = document.querySelector('script[data-page][type="application/json"]');
    const holder = document.querySelector('[data-page]:not(script)');
    const fromHistory = window.history.state && window.history.state.page;
    let page = fromHistory || null;
    if (!page) {
      try { page = JSON.parse(script ? script.textContent : (holder ? holder.getAttribute('data-page') : 'null')); } catch (e) { page = null; }
    }
    const development = !!document.querySelector('script[src*="/@vite/client"]')
      || !!document.querySelector('#error-message, #error-name');
    return {
      spa: !!(script || holder),
      component: page && page.component ? String(page.component) : '',
      url: page && page.url ? String(page.url) : '',
      user: page && page.props && page.props.user ? page.props.user : null,
      development,
      debugPage: !!document.querySelector('#error-message, #error-name'),
      inFlight: window.__webshipAdonis ? window.__webshipAdonis.inFlight : 0,
    };
  }).catch(() => ({ spa: false, component: '', url: '', user: null, development: false, debugPage: false, inFlight: 0 }));
}

/**
 * What the page still has to do, as the page says it: '' when it is ready.
 */
async function pendingWork(world) {
  try {
    return await world.page.evaluate(() => {
      const out = [];
      if (document.readyState === 'loading') out.push('the document is still loading');
      const state = window.__webshipAdonis;
      if (state && state.inFlight > 0) out.push(`${state.inFlight} visit(s) still waiting for the server`);
      const script = document.querySelector('script[data-page][type="application/json"]');
      const holder = script ? document.getElementById(script.getAttribute('data-page')) : document.querySelector('[data-page]:not(script)');
      if ((script || document.querySelector('[data-page]:not(script)')) && !(holder && holder.children.length)) {
        out.push('the app has not drawn the page yet');
      }
      const first = document.querySelector('[x-data]');
      if (first && !first._x_dataStack && document.querySelector('script[type="module"], script[src]')) {
        out.push('the components of the page have not started yet');
      }
      return out.join('; ');
    });
  } catch (err) {
    return /Execution context was destroyed|navigation|Target closed|has been closed/i.test(String(err && err.message)) ? 'a new page is loading' : '';
  }
}

/** Two animation frames: what the app drew last is then on the screen. */
async function frames(world) {
  await world.page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))).catch(() => {});
}

/**
 * Wait until the page is ready: loaded, drawn, its components started and no
 * visit in flight, then two frames. Returns '' when it is, else what it was
 * still doing when the time ran out; `strict` makes that a failure.
 */
async function pageReady(world, { timeout, strict = false } = {}) {
  const limit = timeout || budget(world) * 2;
  const deadline = Date.now() + limit;
  documents(world.page);
  let busy = '';
  for (;;) {
    busy = await pendingWork(world);
    if (!busy) {
      await frames(world);
      busy = await pendingWork(world);
      if (!busy) return '';
    }
    if (Date.now() > deadline) break;
    await world.page.waitForFunction(() => {
      if (document.readyState === 'loading') return false;
      const state = window.__webshipAdonis;
      if (state && state.inFlight > 0) return false;
      const script = document.querySelector('script[data-page][type="application/json"]');
      const holder = script ? document.getElementById(script.getAttribute('data-page')) : document.querySelector('[data-page]:not(script)');
      if ((script || document.querySelector('[data-page]:not(script)')) && !(holder && holder.children.length)) return false;
      const first = document.querySelector('[x-data]');
      return !first || !!first._x_dataStack;
    }, null, { timeout: Math.max(100, Math.min(2000, deadline - Date.now())), polling: 'raf' }).catch(() => {});
  }
  if (strict) {
    throw failure(world, `The page did not get ready within ${limit} ms (${world.page.url()}): ${busy}.`, 'The page is ready when it is loaded, drawn, its components started and no visit waits for the server. A request that never ends, or a script that did not load, is a fault of the app: check its server and the browser console.');
  }
  return busy;
}

/**
 * Run an action that may make the app work (a click, a key, a form), and wait
 * for that work to finish: a full page load, or a visit the app's router makes
 * in the background (it announces it on the document in the same task as the
 * click).
 */
async function afterAction(world, fn) {
  const result = await fn();
  await world.page.waitForLoadState('domcontentloaded', { timeout: budget(world) }).catch(() => {});
  await pageReady(world);
  return result;
}

/** Open an address of the app and wait for the page to be ready. */
async function open(world, url) {
  documents(world.page);
  await gotoUrl(world.page, siteUrl(world, url));
  await world.page.waitForLoadState('load', { timeout: budget(world) }).catch(() => {});
  await pageReady(world);
}

// ---------------------------------------------------------------------------
// Elements, found the way a person does
// ---------------------------------------------------------------------------

/** The first locator of a list that has a match, else the last one. */
async function firstPresent(locators) {
  for (const locator of locators) {
    if ((await locator.count().catch(() => 0)) > 0) return locator.first();
  }
  return locators[locators.length - 1].first();
}

/** A link by its name: exactly, then containing the words; visible ones only. */
async function linkByName(world, name) {
  return firstPresent([
    world.page.getByRole('link', { name, exact: true }).filter({ visible: true }),
    world.page.getByRole('link', { name }).filter({ visible: true }),
  ]);
}

/** A button by its name: exactly, then containing the words; visible ones only. */
async function buttonByName(world, name) {
  return firstPresent([
    world.page.getByRole('button', { name, exact: true }).filter({ visible: true }),
    world.page.getByRole('button', { name }).filter({ visible: true }),
    world.page.locator('input[type="submit"], input[type="button"]').filter({ visible: true }).and(world.page.locator(`[value="${String(name).replace(/"/g, '\\"')}"]`)),
  ]);
}

/** The names of the visible links or buttons of the page, for a failure message. */
async function visibleNames(world, role) {
  return world.page.evaluate((role) => {
    const selector = role === 'link' ? 'a[href]' : 'button, input[type="submit"], input[type="button"]';
    return [...document.querySelectorAll(selector)]
      .filter((el) => el.offsetWidth || el.offsetHeight)
      .map((el) => (el.getAttribute('aria-label') || el.textContent || el.value || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .slice(0, 20);
  }, role).catch(() => []);
}

/** A form field by its label (or placeholder, or name); visible ones only. */
async function fieldByLabel(world, label) {
  return firstPresent([
    world.page.getByLabel(label, { exact: true }).filter({ visible: true }),
    world.page.getByLabel(label).filter({ visible: true }),
    world.page.getByPlaceholder(label, { exact: true }).filter({ visible: true }),
    world.page.locator(`[name="${String(label).replace(/"/g, '\\"')}"]`).filter({ visible: true }),
  ]);
}

/** The labels of the visible fields of the page, for a failure message. */
async function visibleFields(world) {
  return world.page.evaluate(() => [...document.querySelectorAll('input:not([type="hidden"]), select, textarea')]
    .filter((el) => el.offsetWidth || el.offsetHeight)
    .map((el) => (el.labels && el.labels[0] ? el.labels[0].textContent : '') || el.getAttribute('aria-label') || el.name || '')
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .filter(Boolean)).catch(() => []);
}

/**
 * The error a field shows, as a person and a screen reader find it: the
 * element its `aria-describedby` or `aria-errormessage` names, else the text
 * of the field's own wrapper other than its label; and whether the field is
 * marked as invalid (`aria-invalid`).
 */
async function fieldError(locator) {
  return locator.evaluate((el) => {
    const invalid = el.getAttribute('aria-invalid') === 'true' || el.hasAttribute('data-invalid');
    const ids = `${el.getAttribute('aria-errormessage') || ''} ${el.getAttribute('aria-describedby') || ''}`.split(/\s+/).filter(Boolean);
    const named = ids.map((id) => document.getElementById(id)).filter(Boolean).map((n) => n.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (named.length) return { invalid, text: named.join(' ') };
    let wrapper = el.parentElement;
    while (wrapper && wrapper !== document.body && wrapper.querySelectorAll('input:not([type="hidden"]), select, textarea').length === 1 && !wrapper.querySelector('label') && wrapper.parentElement) {
      wrapper = wrapper.parentElement;
    }
    if (!wrapper || wrapper.querySelectorAll('input:not([type="hidden"]), select, textarea').length > 1) wrapper = el.parentElement;
    const parts = [];
    for (const node of wrapper ? wrapper.querySelectorAll('[class*="error" i], [role="alert"], [id$="-error"]') : []) {
      if (node.contains(el)) continue;
      const text = node.textContent.replace(/\s+/g, ' ').trim();
      if (text) parts.push(text);
    }
    return { invalid, text: parts.join(' ') };
  }).catch(() => ({ invalid: false, text: '' }));
}

/** The messages of the page: alerts, status messages and live regions. */
async function pageMessages(world) {
  return world.page.evaluate(() => [...document.querySelectorAll('[aria-live], [role="alert"], [role="status"]')]
    .filter((n) => {
      const style = window.getComputedStyle(n);
      return style.display !== 'none' && style.visibility !== 'hidden';
    })
    .map((n) => (n.textContent || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)).catch(() => []);
}

// ---------------------------------------------------------------------------
// Accounts and the session
// ---------------------------------------------------------------------------

/**
 * An account of the users registry in cucumber.js (`worldParameters.users`),
 * by the handle a scenario names it with.
 *
 * @returns {{handle: string, login: string, password: string, name: (string|undefined)}}
 */
function resolveUser(world, handle) {
  const users = (world.parameters && world.parameters.users) || {};
  const entry = users[handle];
  if (!entry) {
    throw friendly({
      message: `The user "${handle}" is not in the users registry. Known users: ${Object.keys(users).join(', ') || '(none)'}.`,
      hint: `Add it to worldParameters.users in cucumber.js: users: { ${handle}: { username: '${handle}@example.com', password: process.env.${String(handle).toUpperCase()}_PASSWORD, name: 'Name' } }. The account itself is created once by the build of the app, never by a feature.`,
    });
  }
  const login = entry.username || entry.email;
  if (!login || !entry.password) {
    throw friendly({
      message: `The user "${handle}" has no ${login ? 'password' : 'user name'} in the users registry.`,
      hint: `Set worldParameters.users.${handle}.username and .password in cucumber.js.`,
    });
  }
  return { handle, login, password: entry.password, name: entry.name };
}

/** A setting of the session (`worldParameters.session` in cucumber.js). */
function sessionSetting(world, key, fallback) {
  const session = (world.parameters && world.parameters.session) || {};
  return session[key] || fallback;
}

/** The login page (/login). */
function loginPath(world) {
  return '/' + String(sessionSetting(world, 'loginPath', '/login')).replace(/^\/+/, '');
}

/** The address the logout form posts to (/logout). */
function logoutPath(world) {
  return '/' + String(sessionSetting(world, 'logoutPath', '/logout')).replace(/^\/+/, '');
}

/** A page only a signed-in account may open (/dashboard). */
function homePath(world) {
  return '/' + String(sessionSetting(world, 'homePath', '/dashboard')).replace(/^\/+/, '');
}

/** The name of the session cookie (adonis-session). */
function sessionCookie(world) {
  return sessionSetting(world, 'cookieName', 'adonis-session');
}

/** The login form: the visible form with a password field. */
function loginForm(world) {
  return world.page.locator('form:has(input[type="password"])').filter({ visible: true }).first();
}

const LOGIN_HINT = 'The login form is the visible form with a password field at worldParameters.session.loginPath (/login). Check launchUrl in cucumber.js, and that the build of the app created the account.';

/** The logout control of the page: the button of the form that posts to the logout address. */
function logoutControl(world) {
  const path = logoutPath(world);
  return world.page.locator(`form[action$="${path}"] button, form[action$="${path}"] input[type="submit"]`).filter({ visible: true }).first();
}

/** Is a session open, as the page shows it: a logout control on the page. */
async function signedInHere(world) {
  return (await logoutControl(world).count().catch(() => 0)) > 0;
}

/**
 * Whether a session is open, read on a page only a signed-in account may open
 * (worldParameters.session.homePath, /dashboard), in a page of its own with
 * the same cookies: the scenario's page stays where it is. Returns the account
 * the app names there (its page object's user, or the page's words), or null.
 */
async function sessionState(world) {
  const page = await world.page.context().newPage();
  try {
    await page.addInitScript(documentScript);
    await gotoUrl(page, siteUrl(world, homePath(world)));
    await page.waitForLoadState('load', { timeout: budget(world) }).catch(() => {});
    const probe = { page, parameters: world.parameters, minWaitTime: world.minWaitTime, launchUrl: world.launchUrl };
    await pageReady(probe);
    const signedIn = pathOf(page.url()) !== pathOf(loginPath(world)) && (await signedInHere(probe));
    if (!signedIn) return { signedIn: false, user: null, text: '' };
    const info = await appInfo(probe);
    const text = clean(await page.locator('body').innerText().catch(() => ''));
    return { signedIn: true, user: info.user, text };
  } finally {
    await page.close().catch(() => {});
  }
}

/** Does a signed-in page name the account: its email or its name, in the page object or the page's words. */
function namesAccount(state, user) {
  if (!state || !state.signedIn) return false;
  const wanted = [user.login, user.name].filter(Boolean).map((v) => String(v).toLowerCase());
  const known = [];
  if (state.user) for (const key of ['email', 'fullName', 'full_name', 'name', 'username']) if (state.user[key]) known.push(String(state.user[key]).toLowerCase());
  if (known.length) return wanted.some((w) => known.includes(w));
  const text = String(state.text || '').toLowerCase();
  return wanted.some((w) => text.includes(w));
}

// The sessions of the accounts that logged in during this run, by app and
// handle: the cookies of the browser after a login through the form. A
// scenario that logs in as an account that already has a session takes it
// over instead of filling in the login form again
// (`worldParameters.reuseSessions: false` turns it off).
const SESSIONS = new Map();

function sessionKey(world, login) {
  return `${siteRoot(world)}|${String(login).toLowerCase()}`;
}

function reuseSessions(world) {
  return !(world.parameters && world.parameters.reuseSessions === false);
}

/** Open the login page as a new visitor (the cookies of the browser cleared first). */
async function openLoginForm(world) {
  await world.page.goto('about:blank').catch(() => {});
  await world.page.context().clearCookies();
  world.__sessionKey = null;
  await open(world, loginPath(world));
  try {
    await loginForm(world).waitFor({ state: 'visible', timeout: budget(world) });
  } catch {
    throw failure(world, `The login form did not appear at ${siteUrl(world, loginPath(world))} (${world.page.url()}).`, LOGIN_HINT);
  }
}

/** Fill in the login form that is on the page. */
async function fillLogin(world, login, password) {
  const form = loginForm(world);
  await pageReady(world);
  await form.locator('input[type="email"], input[name="email"], input[name="username"], input[autocomplete="username"], input[type="text"]').first().fill(login);
  await form.locator('input[type="password"]').first().fill(password);
}

/** The submit button of the login form. */
function loginButton(world) {
  return loginForm(world).locator('button[type="submit"], input[type="submit"], button:not([type])').first();
}

/**
 * Fill in and send the login form, and read its outcome: '' when the app took
 * the browser away from the login page, else the messages of the login page.
 */
async function submitLogin(world, login, password) {
  await openLoginForm(world);
  await fillLogin(world, login, password);
  world.__formBefore = { doc: await documentId(world), url: world.page.url() };
  await afterAction(world, () => loginButton(world).click({ timeout: budget(world) }));
  if (currentPath(world) !== pathOf(loginPath(world))) return '';
  const messages = [...await pageMessages(world), ...await shownMessages(world)];
  return [...new Set(messages)].join(' ') || `the login page came back with no message (${world.page.url()})`;
}

/**
 * Log in as an account of the users registry, by its handle: take over its
 * session when it has one from earlier in the run, else log in through the
 * form and keep the session for the next scenario. The browser ends on the
 * page the app shows after a login.
 */
async function logInAs(world, handle) {
  const user = resolveUser(world, handle);
  const key = sessionKey(world, user.login);
  const saved = SESSIONS.get(key);
  if (saved && reuseSessions(world)) {
    await world.page.goto('about:blank').catch(() => {});
    await world.page.context().clearCookies();
    await world.page.context().addCookies(saved.cookies);
    await open(world, homePath(world));
    if (currentPath(world) !== pathOf(loginPath(world)) && (await signedInHere(world))) {
      world.__sessionKey = key;
      world.__signedInAs = handle;
      return user;
    }
    SESSIONS.delete(key);
  }
  const error = await submitLogin(world, user.login, user.password);
  if (error) {
    throw friendly({
      message: `Could not log in as "${handle}" (${user.login}): ${error}`,
      hint: 'Check the user name and the password of the account in worldParameters.users, and that the build of the app created the account.',
    });
  }
  if (reuseSessions(world)) {
    SESSIONS.set(key, { cookies: await world.page.context().cookies() });
    world.__sessionKey = key;
  }
  world.__signedInAs = handle;
  return user;
}

/** Forget the session of the browser in the session cache (a logout). */
function forgetSession(world) {
  if (world.__sessionKey) SESSIONS.delete(world.__sessionKey);
  world.__sessionKey = null;
  world.__signedInAs = null;
}

/**
 * Read something until it passes a check, as long as the budget lasts; the
 * last reading is returned either way. The page is re-read after each
 * animation frame pair, not on a clock.
 */
async function eventually(world, read, check, timeout) {
  const deadline = Date.now() + (timeout || budget(world));
  let value = await read();
  while (!check(value) && Date.now() < deadline) {
    await frames(world);
    await world.page.waitForTimeout(50);
    value = await read();
  }
  return value;
}

module.exports = {
  budget,
  clean,
  same,
  listed,
  siteRoot,
  siteUrl,
  pathOf,
  currentPath,
  failure,
  documents,
  lastDocument,
  documentScript,
  documentId,
  shownMessages,
  appInfo,
  pendingWork,
  frames,
  pageReady,
  afterAction,
  open,
  firstPresent,
  linkByName,
  buttonByName,
  visibleNames,
  fieldByLabel,
  visibleFields,
  fieldError,
  pageMessages,
  resolveUser,
  loginPath,
  logoutPath,
  homePath,
  sessionCookie,
  loginForm,
  loginButton,
  LOGIN_HINT,
  logoutControl,
  signedInHere,
  sessionState,
  namesAccount,
  openLoginForm,
  fillLogin,
  submitLogin,
  logInAs,
  forgetSession,
  eventually,
};
