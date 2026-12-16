'use strict';

// The page as a whole: opened and ready (loaded, drawn, its components
// started, no visit in flight), rendered on the server or drawn in the
// browser, the page object's component, served as a production build or by
// the development server, the link of the current page, a link followed with
// or without a full page load, and the security token of its forms.

const { Then, When } = require('@cucumber/cucumber');
const { onNewPage } = require('webship-js/tests/step-definitions/webship');
const {
  budget,
  clean,
  failure,
  listed,
  documents,
  documentScript,
  documentId,
  appInfo,
  pageReady,
  afterAction,
  open,
  linkByName,
  visibleNames,
  lastDocument,
  eventually,
} = require('./adonisjs-helpers');

onNewPage(async (world, page) => {
  await page.addInitScript(documentScript);
  // The main documents of a page are kept from the moment it opens.
  documents(page);
});

/**
 * Open an address of the app (a path, or a full address) and wait until the
 * page is ready: loaded, drawn, its components started and no visit in flight.
 *
 * Example #1: When I open "/login"
 * Example #2: Given I open "/"
 * Example #3: When we open "/signup"
 * Example #4: And I open "/dashboard"
 * Example #5: Given we open "/nowhere"
 */
When(/^(I |we )*open "([^"]*)"$/, { timeout: 60000 }, async function (pronounCase, url) {
  await open(this, url);
});

/**
 * Wait until the page is ready: loaded, drawn (a page drawn in the browser),
 * its components started (a page rendered on the server) and no visit
 * waiting for the server. Fails with what the page was still doing.
 *
 * Example #1: When I wait for the page to be ready
 * Example #2: And I wait for the page to be ready
 * Example #3: When we wait for the page to be ready
 * Example #4: Then I wait for the page to be ready
 * Example #5: Given we wait for the page to be ready
 */
When(/^(I |we )*wait for the page to be ready$/, { timeout: 60000 }, async function (pronounCase) {
  await pageReady(this, { strict: true });
});

/**
 * Where the page was made: rendered on the server (the server's answer holds
 * the page's words), or drawn in the browser from the page object the server
 * sent (the server's answer holds an empty element and the page object).
 *
 * Example #1: Then the page should be rendered on the server
 * Example #2: Then the page should be drawn in the browser
 * Example #3: And the page should be rendered on the server
 * Example #4: But the page should be drawn in the browser
 * Example #5: Then the page should be rendered only in the browser
 */
Then(/^the page should be (rendered on the server|drawn in the browser|rendered only in the browser)$/, async function (where) {
  await pageReady(this);
  const info = await appInfo(this);
  const doc = lastDocument(this.page);
  const body = doc ? await eventually(this, () => doc.body, (b) => b !== null, 3000) : null;
  const words = clean(await this.page.locator('body').innerText().catch(() => '')).split(' ').filter((w) => w.length > 3).slice(0, 12);
  const inAnswer = body ? words.filter((w) => body.includes(w)).length : 0;
  const onServer = !info.spa || (words.length > 0 && inAnswer >= Math.ceil(words.length / 2));
  if (where === 'rendered on the server' && !onServer) {
    throw failure(this, `Expected the page to be rendered on the server, but the server's answer for ${this.page.url()} holds only its page object (component "${info.component}"); the browser drew the page.`, 'A page of a single-page app is rendered on the server only when server rendering is on (the ssr setting of the app).');
  }
  if (where !== 'rendered on the server' && !info.spa) {
    throw failure(this, `Expected the page to be drawn in the browser, but ${this.page.url()} carries no page object: the server rendered it.`, 'A page drawn in the browser carries the page object the server sent (a <script data-page> or a data-page attribute).');
  }
  if (where !== 'rendered on the server' && onServer) {
    throw failure(this, `Expected the page to be drawn only in the browser, but the server's answer for ${this.page.url()} already holds its words (${listed(words.slice(0, 5))}).`, 'Server rendering is on for this app.');
  }
});

/**
 * The page object of a page drawn in the browser names this component (the
 * page of the app's front end the server chose), as in "auth/login".
 *
 * Example #1: Then the page should show the "dashboard" component
 * Example #2: And the page should show the "auth/login" component
 * Example #3: Then the page should show the "errors/not_found" component
 * Example #4: But the page should not show the "auth/login" component
 * Example #5: Then the page should show the "home" component
 */
Then(/^the page should( not)* show the "([^"]+)" component$/, async function (not, expected) {
  await pageReady(this);
  const info = await eventually(this, () => appInfo(this), (i) => (not ? i.component !== expected : i.component === expected));
  if (!info.spa) {
    throw failure(this, `Expected a page drawn in the browser, but ${this.page.url()} carries no page object: the server rendered it.`, 'Only a page drawn in the browser names a component.');
  }
  if (!not && info.component !== expected) {
    throw failure(this, `Expected the page to show the "${expected}" component, but it shows "${info.component}" (${this.page.url()}).`, 'The component is the page the controller renders (inertia.render("<component>")).');
  }
  if (not && info.component === expected) {
    throw failure(this, `Expected the page not to show the "${expected}" component, but it does (${this.page.url()}).`, 'The server sent that page again.');
  }
});

/**
 * How the app is served: as a production build (no development server's
 * client on the page, no debug page), or by the development server (its
 * client is on the page, or the page is its debug page).
 *
 * Example #1: Then the app should be served as a production build
 * Example #2: Then the app should be served by the development server
 * Example #3: And the app should be served as a production build
 * Example #4: But the app should be served as a production build
 * Example #5: And the app should be served by the development server
 */
Then(/^the app should be served (as a production build|by the development server)$/, async function (how) {
  await pageReady(this);
  const info = await appInfo(this);
  if (how === 'as a production build' && info.development) {
    throw failure(this, `Expected a production build, but ${this.page.url()} is served by the development server (${info.debugPage ? 'its debug page' : 'its client, /@vite/client, is on the page'}).`, 'Build the app (node ace build) and start the build with NODE_ENV=production.');
  }
  if (how !== 'as a production build' && !info.development) {
    throw failure(this, `Expected the development server, but ${this.page.url()} has no client of it: it is a production build.`, 'Start the app with its development server (node ace serve --hmr).');
  }
});

/**
 * A link is marked as the link of the page the browser shows
 * (`aria-current="page"`), as a person sees it in the navigation.
 *
 * Example #1: Then the link "Dashboard" should be marked as the current page
 * Example #2: And the link "Dashboard" should be marked as the current page
 * Example #3: Then the link "Sign in" should not be marked as the current page
 * Example #4: But the link "Create an account" should not be marked as the current page
 * Example #5: Then the link "Dashboard" should not be marked as the current page
 */
Then(/^the link "([^"]+)" should( not)* be marked as the current page$/, async function (name, not) {
  await pageReady(this);
  const link = await linkByName(this, name);
  if (!(await link.count())) {
    throw failure(this, `Expected a link "${name}", but ${this.page.url()} has none. Visible links: ${listed(await visibleNames(this, 'link'))}.`, 'A link is found by the words a person reads.');
  }
  const read = () => link.getAttribute('aria-current').catch(() => null);
  const current = await eventually(this, read, (v) => (not ? v !== 'page' : v === 'page'), not ? 500 : budget(this));
  if (!not && current !== 'page') {
    throw failure(this, `Expected the link "${name}" to be marked as the current page, but its aria-current is ${current === null ? 'not set' : `"${current}"`} (${this.page.url()}).`, 'A link of the navigation says it is the current page with aria-current="page".');
  }
  if (not && current === 'page') {
    throw failure(this, `Expected the link "${name}" not to be marked as the current page, but it is (${this.page.url()}).`, 'Only the link of the page the browser shows carries aria-current="page".');
  }
});

/**
 * Follow a link and wait for the next page, then check how it came: drawn in
 * the browser by a visit (the document stays) or loaded as a new document.
 *
 * Example #1: When I follow the link "Create an account" without a full page reload
 * Example #2: When I follow the link "Sign in" with a full page reload
 * Example #3: And we follow the link "Dashboard" without a full page reload
 * Example #4: When I follow the link "Get started" with a full page reload
 * Example #5: And I follow the link "Create an account" with a full page reload
 */
When(/^(I |we )*follow the link "([^"]+)" (without|with) a full page reload$/, { timeout: 60000 }, async function (pronounCase, name, how) {
  await pageReady(this);
  const link = await linkByName(this, name);
  if (!(await link.count())) {
    throw failure(this, `Expected a link "${name}", but ${this.page.url()} has none. Visible links: ${listed(await visibleNames(this, 'link'))}.`, 'A link is found by the words a person reads.');
  }
  const before = await documentId(this);
  await afterAction(this, () => link.click({ timeout: budget(this) }));
  const after = await documentId(this);
  if (how === 'without' && before !== after) {
    throw failure(this, `Expected the link "${name}" to be followed in the browser, but the browser loaded a new document (${this.page.url()}).`, 'A link of a single-page app is followed by a visit when it is the app\'s own link component; a plain <a> loads a new page.');
  }
  if (how === 'with' && before === after) {
    throw failure(this, `Expected the link "${name}" to load a new document, but the page was drawn in the browser (${this.page.url()}).`, 'This holds for pages rendered on the server.');
  }
});

/**
 * Every form of the page that changes data (its method is not GET) carries
 * the security token the server checks: a hidden `_csrf` field, or, for a
 * page drawn in the browser, the XSRF-TOKEN cookie its requests send back.
 *
 * Example #1: Then every form of the page should carry a security token
 * Example #2: And every form of the page should carry a security token
 * Example #3: Then each form of the page should carry a security token
 * Example #4: But every form of the page should carry a security token
 * Example #5: And each form of the page should carry a security token
 */
Then(/^(?:every|each) form of the page should carry a security token$/, async function () {
  await pageReady(this);
  const forms = await this.page.evaluate(() => [...document.querySelectorAll('form')]
    .filter((f) => (f.getAttribute('method') || 'get').toLowerCase() !== 'get')
    .map((f) => ({ action: f.getAttribute('action') || '', token: !!f.querySelector('input[type="hidden"][name="_csrf"], input[type="hidden"][name="_token"]') })));
  if (!forms.length) {
    throw failure(this, `Expected a form that changes data on ${this.page.url()}, but it has none.`, 'Open a page with a form first (the login page, the sign-up page, a page with the logout button).');
  }
  const cookies = await this.page.context().cookies(this.page.url());
  const xsrf = cookies.some((c) => c.name === 'XSRF-TOKEN' && c.value);
  const info = await appInfo(this);
  const missing = forms.filter((f) => !f.token && !(info.spa && xsrf));
  if (missing.length) {
    throw failure(this, `Expected every form that changes data to carry a security token, but ${missing.length} of ${forms.length} do not: ${listed(missing.map((f) => f.action || '(no action)'))} (${this.page.url()}).`, 'A form rendered on the server carries a hidden _csrf field (csrfField() in the template); a page drawn in the browser sends the XSRF-TOKEN cookie back as a header (enableXsrfCookie in the shield settings).');
  }
});
