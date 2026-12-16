'use strict';

// Forms: a form sent with its button and its answer waited for (a full page
// load, or a visit the app's router makes in the background), the errors of
// the server's checks beside each field, a field kept or emptied after a
// refusal, a one-time message on the next page, and a form sent with a
// security token the server no longer accepts.

const { Then, When } = require('@cucumber/cucumber');
const {
  budget,
  clean,
  failure,
  listed,
  pageReady,
  afterAction,
  appInfo,
  documentId,
  buttonByName,
  visibleNames,
  fieldByLabel,
  visibleFields,
  fieldError,
  pageMessages,
  shownMessages,
  eventually,
  open,
} = require('./adonisjs-helpers');

/** The visible button a person reads this name on, or a failure that lists the buttons there are. */
async function button(world, name) {
  const locator = await buttonByName(world, name);
  if (!(await locator.count())) {
    throw failure(world, `Expected a button "${name}", but ${world.page.url()} has none. Visible buttons: ${listed(await visibleNames(world, 'button'))}.`, 'A button is found by the words a person reads on it (its text, label or accessible name).');
  }
  return locator;
}

/** The visible field with this label, or a failure that lists the fields there are. */
async function field(world, label) {
  const locator = await fieldByLabel(world, label);
  if (!(await locator.count())) {
    throw failure(world, `Expected a field "${label}", but ${world.page.url()} has none. Visible fields: ${listed(await visibleFields(world))}.`, 'A field is found by its label, then its placeholder, then its name.');
  }
  return locator;
}

/** What the scenario knows before it sends a form: the document and the address. */
async function before(world) {
  return { doc: await documentId(world), url: world.page.url() };
}

/**
 * Press the button of a form and wait for the answer: the page the server
 * sends next (a redirect after the form was taken, or the same page with the
 * errors of its checks), loaded or drawn by a visit, and ready.
 *
 * Example #1: When I send the form with "Sign in"
 * Example #2: And I send the form with "Create account"
 * Example #3: When we send the form with "Sign in"
 * Example #4: When I send the form with "Log out"
 * Example #5: And we send the form with "Create account"
 */
When(/^(I |we )*send the form with "([^"]+)"$/, { timeout: 60000 }, async function (pronounCase, name) {
  await pageReady(this);
  this.__formBefore = await before(this);
  const locator = await button(this, name);
  await afterAction(this, () => locator.click({ timeout: budget(this) }));
});

/**
 * Send a form with a security token the server no longer accepts, as after a
 * session that ran out in another tab: the hidden `_csrf` field of the form is
 * changed, or, on a page drawn in the browser, the XSRF-TOKEN cookie its
 * requests send back; then its button is pressed.
 *
 * Example #1: When I send the form with "Log out" and an expired security token
 * Example #2: And I send the form with "Sign in" and an expired security token
 * Example #3: When we send the form with "Log out" and an expired security token
 * Example #4: When I send the form with "Create account" and an expired security token
 * Example #5: And we send the form with "Sign in" and an expired security token
 */
When(/^(I |we )*send the form with "([^"]+)" and an expired security token$/, { timeout: 60000 }, async function (pronounCase, name) {
  await pageReady(this);
  this.__formBefore = await before(this);
  const locator = await button(this, name);
  const changed = await locator.evaluate((el) => {
    const form = el.form || el.closest('form');
    const token = form && form.querySelector('input[type="hidden"][name="_csrf"], input[type="hidden"][name="_token"]');
    if (!token) return false;
    token.value = 'an-expired-security-token';
    return true;
  });
  if (!changed) {
    const cookies = await this.page.context().cookies(this.page.url());
    const xsrf = cookies.find((c) => c.name === 'XSRF-TOKEN');
    if (!xsrf) {
      throw failure(this, `Expected the form of the button "${name}" to carry a security token, but it has no hidden _csrf field and the browser has no XSRF-TOKEN cookie (${this.page.url()}).`, 'A form rendered on the server carries csrfField(); a page drawn in the browser gets the XSRF-TOKEN cookie (enableXsrfCookie in the shield settings).');
    }
    await this.page.context().addCookies([{ ...xsrf, value: 'an-expired-security-token' }]);
  }
  await afterAction(this, () => locator.click({ timeout: budget(this) }));
});

/**
 * The page the form was sent from is shown again: the server refused it and
 * sent the browser back (the errors of its checks, or a message).
 *
 * Example #1: Then the form should have been sent back to me
 * Example #2: And the form should have been sent back to me
 * Example #3: Then the form should have been sent back to us
 * Example #4: But the form should have been sent back to me
 * Example #5: And the form should have been sent back to us
 */
Then(/^the form should have been sent back to (?:me|us)$/, async function () {
  const was = this.__formBefore;
  if (!was) throw failure(this, 'Expected a form sent earlier in the scenario, but none was.', 'Send one first: "When I send the form with "Sign in"".');
  await pageReady(this);
  const strip = (u) => String(u).replace(/[?#].*$/, '').replace(/\/+$/, '');
  if (strip(this.page.url()) !== strip(was.url)) {
    throw failure(this, `Expected the server to send the form back to ${was.url}, but the browser is on ${this.page.url()}: the form was taken.`, 'A form the server refuses redirects back to the page it came from, with the errors of its checks and the fields kept.');
  }
});

/**
 * A field shows an error of the server's checks: the text its
 * `aria-describedby` names, or the error beside it in its own wrapper. The
 * field must also be marked as invalid (`aria-invalid="true"`).
 *
 * Example #1: Then the field "Email" should show the error "The email field must be defined"
 * Example #2: And the field "Password" should show the error "The password field must be defined"
 * Example #3: Then the field "Email" should show the error "The email has already been taken"
 * Example #4: And the field "Password" should show the error "at least 8 characters"
 * Example #5: Then the field "Confirm password" should show the error "must be the same"
 */
Then(/^the field "([^"]+)" should show the error "([^"]+)"$/, async function (label, expected) {
  await pageReady(this);
  const locator = await field(this, label);
  const want = clean(expected).toLowerCase();
  const found = await eventually(this, () => fieldError(locator), (e) => e.invalid && e.text.toLowerCase().includes(want));
  if (!found.text.toLowerCase().includes(want)) {
    throw failure(this, `Expected the field "${label}" to show the error "${expected}", but it shows ${found.text ? `"${found.text}"` : 'no error'} (${this.page.url()}).`, 'The error of a field is the text its aria-describedby names, or the error element beside it; the server\'s checks (the validator of the form) word it.');
  }
  if (!found.invalid) {
    throw failure(this, `The field "${label}" shows the error "${found.text}", but it is not marked as invalid (no aria-invalid="true").`, 'A screen reader learns a field is wrong from aria-invalid="true".');
  }
});

/**
 * A field shows no error of the server's checks, and is not marked as
 * invalid.
 *
 * Example #1: Then the field "Email" should show no error
 * Example #2: And the field "Password" should show no error
 * Example #3: Then the field "Full name" should show no error
 * Example #4: But the field "Email" should show no error
 * Example #5: And the field "Full name" should show no error
 */
Then(/^the field "([^"]+)" should show no error$/, async function (label) {
  await pageReady(this);
  const locator = await field(this, label);
  const found = await eventually(this, () => fieldError(locator), (e) => !e.invalid && !e.text, 500);
  if (found.invalid || found.text) {
    throw failure(this, `Expected the field "${label}" to show no error, but it ${found.text ? `shows "${found.text}"` : 'is marked as invalid'} (${this.page.url()}).`, 'Only a field the server\'s checks refused shows an error.');
  }
});

/**
 * The fields of the page that show an error are exactly the ones listed, each
 * with its error (a table with the columns field and error).
 *
 * Example #1: Then the fields should show these errors:
 * Example #2: And the fields should show these errors:
 * Example #3: Then the fields should show these errors only:
 * Example #4: But the fields should show these errors:
 * Example #5: Then the fields should show these errors only:
 */
Then(/^the fields should show these errors( only)*:$/, async function (only, table) {
  await pageReady(this);
  const rows = table.raw().filter((r) => r.length >= 2 && !(clean(r[0]).toLowerCase() === 'field' && clean(r[1]).toLowerCase() === 'error'));
  const problems = [];
  for (const [label, expected] of rows) {
    const locator = await field(this, label);
    const want = clean(expected).toLowerCase();
    const found = await eventually(this, () => fieldError(locator), (e) => e.invalid && e.text.toLowerCase().includes(want));
    if (!found.invalid || !found.text.toLowerCase().includes(want)) problems.push(`"${label}": expected "${expected}", found ${found.text ? `"${found.text}"` : 'no error'}`);
  }
  if (only) {
    const invalid = await this.page.evaluate(() => [...document.querySelectorAll('[aria-invalid="true"]')]
      .map((el) => (el.labels && el.labels[0] ? el.labels[0].textContent : el.getAttribute('aria-label') || el.name || '').replace(/\s+/g, ' ').trim()));
    const listedLabels = rows.map((r) => clean(r[0]).toLowerCase());
    for (const label of invalid) if (!listedLabels.includes(clean(label).toLowerCase())) problems.push(`"${label}": shows an error the table does not list`);
  }
  if (problems.length) {
    throw failure(this, `The errors of the fields are not the expected ones (${this.page.url()}): ${problems.join('; ')}.`, 'Each row names a field by its label and a part of its error.');
  }
});

/**
 * A message of the page: an alert, a status message or a live region (a
 * one-time message the server flashed to the next page, or a toast). A message
 * that went away by itself after it was shown still counts.
 *
 * Example #1: Then I should see the message "Invalid user credentials"
 * Example #2: And I should see the message "Invalid or expired CSRF token"
 * Example #3: Then we should see the message "Invalid user credentials"
 * Example #4: Then I should not see the message "Invalid user credentials"
 * Example #5: But we should not see the message "Invalid or expired CSRF token"
 */
Then(/^(I |we )*should( not)* see the message "([^"]+)"$/, async function (pronounCase, not, expected) {
  await pageReady(this);
  const want = clean(expected);
  // A message that went away by itself counts as seen; "not" reads only what the page shows now.
  const read = async () => (not ? pageMessages(this) : [...await pageMessages(this), ...await shownMessages(this)]);
  const has = (m) => m.some((x) => x.includes(want));
  const messages = await eventually(this, read, (m) => (not ? !has(m) : has(m)), not ? 500 : budget(this));
  if (!not && !has(messages)) {
    throw failure(this, `Expected the message "${expected}", but the page's messages are ${listed(messages)} (${this.page.url()}).`, 'A message is read from the alerts, the status messages and the live regions of the page (role="alert", role="status", aria-live).');
  }
  if (not && has(messages)) {
    throw failure(this, `Expected no message "${expected}", but the page shows it (${this.page.url()}).`, 'A one-time message is shown on the next page only; a reload drops it.');
  }
});

/**
 * A one-time message is shown once: it is on the page now, and gone when the
 * same address is opened again.
 *
 * Example #1: Then the message "Invalid user credentials" should be shown only once
 * Example #2: And the message "Invalid or expired CSRF token" should be shown only once
 * Example #3: Then the message "Invalid user credentials" should be shown just once
 * Example #4: But the message "Invalid or expired CSRF token" should be shown just once
 * Example #5: And the message "Invalid user credentials" should be shown only once
 */
Then(/^the message "([^"]+)" should be shown (?:only|just) once$/, { timeout: 60000 }, async function (expected) {
  await pageReady(this);
  const want = clean(expected);
  const read = async () => [...await pageMessages(this), ...await shownMessages(this)];
  const first = await eventually(this, read, (m) => m.some((x) => x.includes(want)));
  if (!first.some((x) => x.includes(want))) {
    throw failure(this, `Expected the message "${expected}" on the page, but its messages are ${listed(first)} (${this.page.url()}).`, 'Send the form that sets it first.');
  }
  await open(this, this.page.url());
  const again = await eventually(this, () => pageMessages(this), (m) => !m.some((x) => x.includes(want)), 500);
  if (again.some((x) => x.includes(want))) {
    throw failure(this, `Expected the message "${expected}" to be gone when the page is opened again, but it is still there (${this.page.url()}).`, 'A one-time message (session.flash) lives for the next request only.');
  }
});

/**
 * A field kept what was typed in it when the server sent the form back (the
 * old input), or is empty: a password field is never filled in again.
 *
 * Example #1: Then the field "Email" should still hold "administrator@example.com"
 * Example #2: And the field "Full name" should still hold "Example Person"
 * Example #3: Then the field "Password" should be empty again
 * Example #4: And the field "Confirm password" should be empty again
 * Example #5: But the field "Email" should still hold "editor@example.com"
 */
Then(/^the field "([^"]+)" should (?:still hold "([^"]*)"|(be empty again))$/, async function (label, expected, empty) {
  await pageReady(this);
  const locator = await field(this, label);
  const want = empty ? '' : expected;
  const value = await eventually(this, () => locator.inputValue().catch(() => ''), (v) => v === want);
  if (value !== want) {
    throw failure(this, `Expected the field "${label}" to ${want ? `still hold "${want}"` : 'be empty'}, but it holds "${value}" (${this.page.url()}).`, want ? 'A form the server sends back keeps what was typed (the old input of the session), except passwords.' : 'A page rendered on the server never gets a password back from the server. A page drawn in the browser keeps what was typed in its fields: the form is not drawn again.');
  }
});

/**
 * The form was sent the way the page sends it: in the background by a visit
 * of the app's router (the document stays), or by the browser itself (a new
 * document).
 *
 * Example #1: Then the form should have been sent without a full page reload
 * Example #2: Then the form should have been sent with a full page reload
 * Example #3: And the last form should have been sent without a full page reload
 * Example #4: And the last form should have been sent with a full page reload
 * Example #5: But the form should have been sent with a full page reload
 */
Then(/^the( last)* form should have been sent (without|with) a full page reload$/, async function (last, how) {
  const was = this.__formBefore;
  if (!was) throw failure(this, 'Expected a form sent earlier in the scenario, but none was.', 'Send one first: "When I send the form with "Sign in"".');
  await pageReady(this);
  const same = (await documentId(this)) === was.doc;
  const info = await appInfo(this);
  if (how === 'without' && !same) {
    throw failure(this, `Expected the form to have been sent in the background, but the browser loaded a new document (${this.page.url()}).`, 'A form of a single-page app is sent by its router when it is the app\'s own form component; a plain <form> loads a new document.');
  }
  if (how === 'with' && same) {
    throw failure(this, `Expected the browser to send the form itself (a new document), but the page stayed (${this.page.url()}${info.spa ? ': it is drawn in the browser' : ''}).`, 'This holds for pages rendered on the server.');
  }
});
