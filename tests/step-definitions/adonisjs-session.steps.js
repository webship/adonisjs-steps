'use strict';

// The session of an app with a login form and a cookie session: logging in by
// a handle of the users registry (a session taken over when the account
// already has one), through the form, or with an email and a password;
// filling in the form without sending it; logging out; whether a session is
// open and for whom; the login form; the pages that need a login and those
// only for visitors; and the session cookie.
//
// Accounts are configuration, not test data: they are listed in cucumber.js
// (`worldParameters.users`) and created once by the build of the app. A
// feature never creates or deletes users.

const { Given, Then, When } = require('@cucumber/cucumber');
const {
  budget,
  failure,
  pathOf,
  currentPath,
  siteUrl,
  pageReady,
  afterAction,
  open,
  resolveUser,
  loginPath,
  homePath,
  sessionCookie,
  loginForm,
  LOGIN_HINT,
  logoutControl,
  sessionState,
  namesAccount,
  openLoginForm,
  fillLogin,
  submitLogin,
  logInAs,
  forgetSession,
  eventually,
} = require('./adonisjs-helpers');

/**
 * Log in as an account of the users registry (`worldParameters.users` in
 * cucumber.js), by its handle. An account that logged in earlier in the run
 * takes its session over; otherwise the step logs in through the login form.
 *
 * Example #1: Given I am a logged in user with the "administrator" user
 * Example #2: Given we are a logged in user with the "editor" user
 * Example #3: Given I am a logged in user with "administrator"
 * Example #4: And I am a logged in user with the "editor" user
 * Example #5: Given we are a logged in user with the "administrator" user
 */
Given(/^(I am |we are )*a logged in user with( the)* "([^"]*)"( user)*$/, { timeout: 120000 }, async function (pronounCase, theCase, handle, userCase) {
  await logInAs(this, handle);
});

/**
 * Log in through the login form as an account of the users registry, always
 * through the form (no session taken over), and check the app let it in.
 *
 * Example #1: When I log in as "administrator" with the login form
 * Example #2: And I log in as "editor" with the login form
 * Example #3: When we log in as "administrator" with the login form
 * Example #4: Then I log in as "editor" with the login form
 * Example #5: And we log in as "administrator" with the login form
 */
When(/^(I |we )*log in as "([^"]+)" with the login form$/, { timeout: 120000 }, async function (pronounCase, handle) {
  const user = resolveUser(this, handle);
  const error = await submitLogin(this, user.login, user.password);
  if (error) {
    throw failure(this, `Could not log in as "${handle}" (${user.login}) with the login form: ${error}`, 'Check the email and the password of the account in worldParameters.users, and that the build of the app created the account.');
  }
  forgetSession(this);
});

/**
 * Log in with an email (or a user name) and a password as written: for the
 * refusals of the login form (a wrong password, an unknown account). The
 * browser ends where the app sends it: the login page with its message, or
 * the page after a login.
 *
 * Example #1: When I log in with the email "editor@example.com" and the password "wrong-password"
 * Example #2: And I log in with the email "nobody@example.com" and the password "wrong-password"
 * Example #3: When we log in with the email "editor@example.com" and the password "not-the-password"
 * Example #4: When I log in with the user name "editor@example.com" and the password "wrong-password"
 * Example #5: And we log in with the username "nobody@example.com" and the password "nothing"
 */
When(/^(I |we )*log in with the (?:email|user ?name) "([^"]*)" and the password "([^"]*)"$/, { timeout: 120000 }, async function (pronounCase, login, password) {
  await submitLogin(this, login, password);
  forgetSession(this);
});

/**
 * Fill in the login form as an account of the users registry and do not send
 * it: a scenario then presses the button itself, or looks at the form.
 *
 * Example #1: When I fill in the login form as "administrator"
 * Example #2: And I fill in the login form as "editor"
 * Example #3: When we fill in the login form as "administrator"
 * Example #4: Given I fill in the login form as "editor"
 * Example #5: And we fill in the login form as "editor"
 */
When(/^(I |we )*fill in the login form as "([^"]+)"$/, { timeout: 60000 }, async function (pronounCase, handle) {
  const user = resolveUser(this, handle);
  if (!(await loginForm(this).count())) await openLoginForm(this);
  await fillLogin(this, user.login, user.password);
});

/**
 * Log out with the logout button of the page (the form that posts to
 * `worldParameters.session.logoutPath`, /logout); on a page without one, the
 * page only a signed-in account may open is opened first. Then the session
 * must be over.
 *
 * Example #1: When I log out
 * Example #2: And I log out
 * Example #3: When we log out
 * Example #4: Then I log out
 * Example #5: Given I log out
 */
When(/^(I |we )*log out$/, { timeout: 60000 }, async function (pronounCase) {
  await pageReady(this);
  if (!(await logoutControl(this).count())) await open(this, homePath(this));
  const control = logoutControl(this);
  if (!(await control.count())) {
    throw failure(this, `Expected a logout button, but ${this.page.url()} has none: no session is open.`, 'Log in first: "Given I am a logged in user with the "administrator" user".');
  }
  await afterAction(this, () => control.click({ timeout: budget(this) }));
  forgetSession(this);
  const state = await sessionState(this);
  if (state.signedIn) {
    throw failure(this, `Expected to be logged out, but ${homePath(this)} still opens for the account.`, 'The logout action must end the session (auth.use("web").logout()) and redirect.');
  }
});

/**
 * Whether a session is open, as the app answers it: a page only a signed-in
 * account may open (`worldParameters.session.homePath`, /dashboard) opens
 * with a logout button, read in a page of its own with the same cookies. With
 * an account, the page (its page object's user, or its words) names it.
 *
 * Example #1: Then I should be logged in
 * Example #2: Then I should not be logged in
 * Example #3: Then I should be logged in as "administrator"
 * Example #4: And we should be logged in as "editor"
 * Example #5: But I should not be logged in
 */
Then(/^(I |we )*should( not)* be logged in(?: as "([^"]+)")?$/, { timeout: 60000 }, async function (pronounCase, not, handle) {
  await pageReady(this);
  const state = await sessionState(this);
  if (not) {
    if (state.signedIn) throw failure(this, `Expected no one to be logged in, but ${homePath(this)} opens with a logout button.`, 'Log out first: "When I log out".');
    return;
  }
  if (!state.signedIn) {
    throw failure(this, `Expected to be logged in, but ${siteUrl(this, homePath(this))} sends the browser to the login page.`, `${LOGIN_HINT} worldParameters.session.homePath is a page only a signed-in account may open.`);
  }
  if (handle) {
    const user = resolveUser(this, handle);
    if (!namesAccount(state, user)) {
      throw failure(this, `Expected to be logged in as "${handle}" (${user.login}), but the page only a signed-in account may open names ${state.user ? `"${state.user.email || state.user.fullName || ''}"` : 'no account'}.`, 'A page drawn in the browser names the account in its page object (the shared user); a page rendered on the server must show the name or the email.');
    }
  }
});

/**
 * The login form is on the page: a visible form with a password field.
 *
 * Example #1: Then I should see the login form
 * Example #2: And I should see the login form
 * Example #3: Then we should see the login form
 * Example #4: But I should see the login form
 * Example #5: Then I should not see the login form
 */
Then(/^(I |we )*should( not)* see the login form$/, async function (pronounCase, not) {
  await pageReady(this);
  const read = () => loginForm(this).count();
  const count = await eventually(this, read, (c) => (not ? c === 0 : c > 0), not ? 300 : budget(this));
  if (!not && !count) throw failure(this, `Expected the login form, but ${this.page.url()} has none.`, LOGIN_HINT);
  if (not && count) throw failure(this, `Expected no login form, but ${this.page.url()} shows one.`, 'A page that asks for a login shows its form to a visitor only.');
});

/**
 * A page that needs a login sends a visitor to the login page.
 *
 * Example #1: Then the page "/dashboard" should ask for a login
 * Example #2: And the page "/dashboard" should ask for a login
 * Example #3: Then the page "/dashboard" should not ask for a login
 * Example #4: But the page "/" should not ask for a login
 * Example #5: Then the page "/signup" should not ask for a login
 */
Then(/^the page "([^"]+)" should( not)* ask for a login$/, { timeout: 60000 }, async function (path, not) {
  await open(this, path);
  const asked = currentPath(this) === pathOf(loginPath(this)) && (await loginForm(this).count()) > 0;
  if (!not && !asked) {
    throw failure(this, `Expected "${path}" to send the browser to the login page, but it shows ${this.page.url()}.`, 'A page that needs a login is behind the auth middleware (router.use(middleware.auth())), which redirects a visitor to /login.');
  }
  if (not && asked) {
    throw failure(this, `Expected "${path}" to open, but it sent the browser to the login page (${this.page.url()}).`, 'This page is behind the auth middleware.');
  }
});

/**
 * A page opened sends the browser to another address (a redirect of the app),
 * as a page only for visitors does to a signed-in account.
 *
 * Example #1: Then the page "/login" should send me to "/"
 * Example #2: And the page "/signup" should send me to "/"
 * Example #3: Then the page "/dashboard" should send me to "/login"
 * Example #4: Then the page "/login" should send us to "/"
 * Example #5: But the page "/signup" should send us to "/"
 */
Then(/^the page "([^"]+)" should send (?:me|us) to "([^"]+)"$/, { timeout: 60000 }, async function (path, expected) {
  await open(this, path);
  if (currentPath(this) !== pathOf(expected)) {
    throw failure(this, `Expected "${path}" to send the browser to "${expected}", but it shows ${this.page.url()}.`, 'A page only for visitors (the guest middleware) redirects a signed-in account; a page that needs a login (the auth middleware) redirects a visitor to the login page.');
  }
});

/**
 * Name the session cookie of the app for the rest of the scenario, when it is
 * not the one cucumber.js names (`worldParameters.session.cookieName`).
 *
 * Example #1: Given the session cookie of the app is called "app-session"
 * Example #2: And the session cookie of the app is called "session"
 * Example #3: Given the session cookie of the app is called "shop-session"
 * Example #4: And the session cookie of the app is called "app-session"
 * Example #5: Given the session cookie of the app is called "my-app-session"
 */
Given(/^the session cookie of the app is called "([^"]+)"$/, async function (name) {
  this.parameters = { ...(this.parameters || {}), session: { ...((this.parameters && this.parameters.session) || {}), cookieName: name } };
});

/**
 * The session cookie (`worldParameters.session.cookieName`, adonis-session)
 * is kept from the page's scripts (HttpOnly), sent over HTTPS only (Secure)
 * and not sent with requests from other sites (SameSite Lax or Strict).
 *
 * Example #1: Then the session cookie should be kept from scripts and sent over HTTPS only
 * Example #2: And the session cookie should be kept from scripts and sent over HTTPS only
 * Example #3: Then the session cookie should be kept from scripts
 * Example #4: And the session cookie should be sent over HTTPS only
 * Example #5: But the session cookie should be kept from scripts
 */
Then(/^the session cookie should be (kept from scripts and sent over HTTPS only|kept from scripts|sent over HTTPS only)$/, async function (how) {
  await pageReady(this);
  const name = sessionCookie(this);
  const cookie = (await this.page.context().cookies(this.page.url())).find((c) => c.name === name);
  if (!cookie) {
    throw failure(this, `Expected the session cookie "${name}", but the browser has none for ${this.page.url()}.`, 'The session cookie is set by the first answer of the app; worldParameters.session.cookieName names it (cookieName in config/session.ts).');
  }
  const problems = [];
  if (how.includes('kept from scripts') && !cookie.httpOnly) problems.push('it is not HttpOnly (a script of the page can read it)');
  if (how.includes('HTTPS only') && !cookie.secure) problems.push('it is not Secure (it is sent over plain HTTP too)');
  if (how.includes('HTTPS only') && !['Lax', 'Strict'].includes(cookie.sameSite)) problems.push(`its SameSite is ${cookie.sameSite}`);
  if (problems.length) {
    throw failure(this, `The session cookie "${name}" is not safe: ${problems.join('; ')}.`, 'config/session.ts sets the cookie: httpOnly: true, secure: true in production, sameSite: "lax".');
  }
});
