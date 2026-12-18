<p align="center"><img src="https://raw.githubusercontent.com/webship/adonisjs-steps/2.0.x/assets/logo.svg" alt="AdonisJS logo" width="160"></p>

# adonisjs-steps

[![Test](https://github.com/webship/adonisjs-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/adonisjs-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/adonisjs-steps) · [GitHub](https://github.com/webship/adonisjs-steps) · [Issues](https://github.com/webship/adonisjs-steps/issues) · [Changelog](https://github.com/webship/adonisjs-steps/blob/2.0.x/CHANGELOG.md) · [Docs](https://webship.co/docs/webship-js/2.0.x/adonisjs-step-definitions) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for testing apps built with [AdonisJS](https://adonisjs.com) with
[webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation harness built on Playwright and
Cucumber-js. A framework ships no fixed screens, so the pack covers what the official starter kits give every new
app, and the framework pieces under them, on the kit that renders its pages on the server (templates) and on the two
that draw them in the browser (React and Vue, from the page object the server sends):

- **the page**: opened and ready (loaded, drawn, its components started, no visit waiting for the server), rendered
  on the server or drawn in the browser, the component of the page object, served as a production build or by the
  development server, the link of the current page, and a link followed with or without a full page load;
- **forms**: a form sent with its button and its answer waited for, the form sent back by the server, the error of
  the server's checks beside each field (or a table of them), the fields kept after a refusal and a password never
  given back, the one-time message of the next page, and a form sent by the browser or in the background;
- **the protections**: every form that changes data carries a security token, a form sent with an expired token is
  refused, and the session cookie is kept from scripts and sent over HTTPS only;
- **the session**: an account of the users registry by its handle, the login form, a wrong password refused, logging
  out, whether a session is open and for whom, the pages that need a login, and the pages only for visitors;
- **the error pages**: a 404, an error page with its status, and the details of an error (the development server's
  debug page), never shown in production.

The rest is webship-js's own: a text on the page (`I should see "Welcome back"`), a field (`I fill in "Email" with
"..."`), the address (`I should be on "/dashboard"`) and the response headers (`the response header
"x-frame-options" should contain the value "DENY"`). The features of this repository use them.

Every step waits on the app itself, never on the clock: a page drawn in the browser is ready when the element it is
drawn into holds the page and no visit is in flight (the app's router announces each visit on the document); a page
rendered on the server is ready when the components its script starts are started. No step phrase names the platform.

CI builds the app in a [DDEV](https://ddev.com) project on the runner, with the official installer, on each of the
three starter kits, on Node.js 24 and 26, runs the whole suite against it twice on every push and pull request,
checks after each run that the app holds the accounts it held before, runs the assertions that must fail, and runs
the development server's scenarios. See [The test app](#the-test-app) and
[`.github/workflows/test.yml`](.github/workflows/test.yml).

## Logging in first

Many scenarios start by logging in, so these are the steps to know first:

| Step | What it does |
| --- | --- |
| `Given I am a logged in user with the "editor" user` | Logs in as an account of the users registry, by its handle. The first time in a run through the login form, then its session is taken over |
| `When I log in as "editor" with the login form` | Logs in through the login form as a person does; fails when the app refuses the login |
| `When I log in with the email "editor@example.com" and the password "wrong-password"` | The login form, as typed: for scenarios about a refused login |
| `When I fill in the login form as "editor"` | Fills in the form and does not send it |
| `When I log out` | Presses the logout button (on the page, or on the page only a signed-in account may open) |
| `Then I should be logged in` / `should not be` / `should be logged in as "editor"` | Whether the page only a signed-in account may open (`/dashboard`) opens; with an account, whether it names it |
| `Then I should see the login form` / `should not see` | A visible form with a password field |
| `Then the page "/dashboard" should ask for a login` / `should not ask` | A page that needs a login sends a visitor to the login page |
| `Then the page "/login" should send me to "/"` | A page only for visitors sends a signed-in account away |

```gherkin
Scenario: An account logs in with the login form and out again
  When I log in as "administrator" with the login form
  Then I should be on "/dashboard"
  And I should be logged in
  When I log out
  Then I should see the login form
  And I should not be logged in
```

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, python3, and Node.js 24 or later with npm. The app and
its Node.js run in DDEV's containers.

**1. The app.** Either way makes the same app: an app made with the official installer from an official starter kit,
built for production, with the pack's one route (`/failing`) and two accounts (see [The test app](#the-test-app)).

The pack's own build script (the one CI runs) makes it in a DDEV project; `KIT=react` or `KIT=vue` builds a kit that
draws its pages in the browser:

```bash
git clone https://github.com/webship/adonisjs-steps.git
SITE_DIR="$PWD/adonisjs-site" adonisjs-steps/.github/scripts/build-ddev-site.sh
```

The app answers at `https://adonisjssteps.ddev.site`. Its accounts: `administrator@example.com` (name
"Administrator") and `editor@example.com` (name "Editor"), with the password `dD.123123ddd`; the kits have no roles,
so both have the same rights.

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its AdonisJS
plugin builds the same app in a sites folder and wires this pack into the testing setup of the app:

```bash
bash core/scripts/plugins.sh --require adonisjs --with-needs
bash core/scripts/plugins.sh --activate adonisjs --with-needs
bash core/scripts/plugins.sh --install adonisjs
bash dev/cmd-adonisjs-project.sh adonissite --install --add-users
bash dev/cmd-tools-testing.sh adonissite          # once: webship-js, this pack, the tags, the users registry, a first feature
bash dev/cmd-tools-testing.sh adonissite --run
```

That app answers at `https://adonissite.ddev.site`. `--add-users` writes the two accounts of the Workspace
(`administrator@example.com` and `editor@example.com`, with the Workspace's shared password; the build prints it), and
`--kit react` or `--kit vue` builds another starter kit. A new workspace has the `dev/` sites folder; `test/` comes
with its own plugin.

**2. A test project.**

```bash
mkdir app-tests && cd app-tests
npm init -y
npm install --save-dev webship-js @webship-js/adonisjs-steps
npx init-webship-js
```

**3. `cucumber.js`.** Add the pack's step definitions after webship-js's own, and give the world its parameters:

```javascript
requireModule: ['tsx/cjs'],
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/adonisjs-steps/tests/step-definitions/**/*.js',
],
// A kit that draws its pages in the browser (react, vue): leave out @server-rendered instead.
tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail and not @development and not @browser-drawn',
worldParameters: {
  launchUrl: process.env.LAUNCH_URL || 'https://adonisjssteps.ddev.site',
  // The login page, the address the logout form posts to, a page only a signed-in account may open, and the session cookie.
  session: { loginPath: '/login', logoutPath: '/logout', homePath: '/dashboard', cookieName: 'adonis-session' },
  users: {
    // The accounts of the test app (step 1), by handle: the app logs in by email.
    administrator: { username: 'administrator@example.com', password: 'dD.123123ddd', name: 'Administrator' },
    editor: { username: 'editor@example.com', password: 'dD.123123ddd', name: 'Editor' },
  },
  // An error page (404, 500) makes the browser log "Failed to load resource": the scenarios that open one carry
  // @js-off. The starter kits ship no favicon.ico, so the browser logs the same 404 for it on every page: that line
  // is ignored, it is not a fault of the app.
  javascript: { mode: 'warn', levels: ['error'], ignore: 'favicon\\.ico', beforeScenario: false, afterScenario: true },
  // … webship-js's own parameters (minWaitTime, screenshot …)
},
```

This repository's own [`cucumber.js`](cucumber.js) is a whole example.

**4. A feature.** Copy one of the pack's features (they ship in
`node_modules/@webship-js/adonisjs-steps/tests/features/`; a scenario that holds only for one kind of page carries
`@server-rendered` or `@browser-drawn`) into `tests/features/`, or write one:

```gherkin
Feature: The login form
  Scenario: An empty login form shows the error of each field
    Given I open "/login"
    When I send the form with "Sign in"
    Then the form should have been sent back to me
    And the field "Email" should show the error "The email field must be defined"
```

**5. Run.** Set `LAUNCH_URL` to the app's address (the default is the build script's), and run:

```bash
LAUNCH_URL=https://adonisjssteps.ddev.site npx cucumber-js
LAUNCH_URL=https://adonissite.ddev.site npx cucumber-js        # the Workspace's app
npx cucumber-js tests/features/forms.feature                   # one feature
CUCUMBER_TAGS=@critical npx cucumber-js                        # one tag
```

## Install

```bash
npm install --save-dev webship-js @webship-js/adonisjs-steps
```

Then add its steps to `cucumber.js`, after those of webship-js, as in [From nothing to a green run](#from-nothing-to-a-green-run).

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the [`@webship.co/workspace-adonisjs`](https://webship.co/docs/webship-workspace/1.0.x/plugins/adonisjs) plugin builds a site and wires this pack into its tests: see [its Install section](https://github.com/webship/workspace-adonisjs#install).

## Steps

Each step's JSDoc in [`tests/step-definitions/`](tests/step-definitions) gives five ways to write it and what it says
when it fails.

### The page

| Step | What it does |
| --- | --- |
| `When I open "/login"` | Opens an address of the app and waits until the page is ready |
| `When I wait for the page to be ready` | Loaded, drawn, its components started and no visit waiting for the server; fails with what the page was still doing |
| `Then the page should be rendered on the server` / `drawn in the browser` | Whether the server's answer holds the page's words, or only the page object |
| `Then the page should show the "dashboard" component` / `should not show` | The component the page object names (a page drawn in the browser) |
| `Then the app should be served as a production build` / `by the development server` | The development server's client (`/@vite/client`) or debug page is on the page, or not |
| `Then the link "Dashboard" should be marked as the current page` / `should not be` | `aria-current="page"` on the link |
| `When I follow the link "Create an account" without a full page reload` / `with a full page reload` | Follows a link and checks how its page came: a visit drawn in the browser, or a new document |
| `Then every form of the page should carry a security token` | A hidden `_csrf` field in each form that changes data, or the `XSRF-TOKEN` cookie for a page drawn in the browser |

### Forms

| Step | What it does |
| --- | --- |
| `When I send the form with "Sign in"` | Presses the button and waits for the answer: a new page, the same page sent back, or a visit drawn in the browser |
| `When I send the form with "Log out" and an expired security token` | The form's token (its `_csrf` field, or the `XSRF-TOKEN` cookie) is changed first, as after a session that ran out |
| `Then the form should have been sent back to me` | The server refused the form and sent the browser back to its page |
| `Then the form should have been sent with a full page reload` / `without` | The browser sent the form itself, or the app's router in the background |
| `Then the field "Email" should show the error "The email field must be defined"` | The error its `aria-describedby` names, or the error beside it; the field marked `aria-invalid="true"` |
| `Then the field "Email" should show no error` | Neither an error nor `aria-invalid` |
| `Then the fields should show these errors:` / `these errors only:` | A table of fields and their errors; `only` also checks no other field shows one |
| `Then the field "Email" should still hold "editor@example.com"` / `the field "Password" should be empty again` | What the server gave back to a refused form (never a password) |
| `Then I should see the message "Invalid user credentials"` / `should not see` | An alert, a status message, a live region or a toast; one that went away by itself still counts |
| `Then the message "Invalid user credentials" should be shown only once` | Shown now, gone when the page is opened again |

### The session and its cookie

The steps of [Logging in first](#logging-in-first), and:

| Step | What it does |
| --- | --- |
| `Then the session cookie should be kept from scripts and sent over HTTPS only` / `kept from scripts` / `sent over HTTPS only` | HttpOnly, Secure, and SameSite Lax or Strict |
| `Given the session cookie of the app is called "app-session"` | Another name than `worldParameters.session.cookieName`, for this scenario |

### The error pages

| Step | What it does |
| --- | --- |
| `Then I should be on a 404 page` | The server answered the page's address with 404 |
| `Then I should be on an error page with the status 500` | An error page with that status |
| `Then the page should not show the details of the error` / `should show` | The debug page, a stack trace or an error code: only the development server shows them |
| `Then the debug page should name the error "The test app failed on purpose"` | The exception's name and message on the development server's debug page |

## Rules of a suite

- **Accounts are configuration.** The build makes them; a scenario never creates or deletes an account. The sign-up
  form is tested through its refusals only (an address already taken, a short password, a confirmation that does not
  match). CI checks after each run that the app holds the accounts it held before.
- **An error page logs a browser error** ("Failed to load resource" for a 404 or a 500): the scenarios that open one
  carry `@js-off`.
- **One kind of page per run.** A scenario that holds only for pages rendered on the server carries
  `@server-rendered`, one only for pages drawn in the browser `@browser-drawn`; leave out the other kind's tag.
- **No step waits on the clock.**

## What the app does that a suite meets

- A form the server's checks refuse is sent back to its page (a redirect), with the errors of each field and what
  was typed, except passwords, in the session. A page drawn in the browser keeps its fields as they were: only the
  errors come back.
- A refused login, and a form with an expired security token, come back with a one-time message: an alert that goes
  away after a few seconds (templates), or a toast (React and Vue).
- A page that needs a login sends a visitor to `/login`; `/login` and `/signup` send a signed-in account to `/`.
- A form rendered on the server carries a hidden `_csrf` field; a page drawn in the browser sends the `XSRF-TOKEN`
  cookie back as a header. A wrong token is answered with a redirect back and the message "Invalid or expired CSRF
  token"; the session stays open.
- Every answer carries `x-frame-options: DENY`, `x-content-type-options: nosniff` and
  `strict-transport-security`; the session cookie is HttpOnly, Secure (in production) and SameSite Lax.
- In production the 404 and 500 pages are the app's own status pages, with no details. The development server
  answers an error with its debug page: the exception, its message and its stack trace.
- The development server refuses a host it does not know: behind the router of a container project, the project's
  address must be an allowed host of Vite (`__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS`).
- The starter kits ship no `favicon.ico`: the browser logs a 404 for it on every page.

## Test users

| Handle | Email | Name | Used for |
| --- | --- | --- | --- |
| `administrator` | `administrator@example.com` | Administrator | the login form, the navigation, the session cookie, the pages only for visitors |
| `editor` | `editor@example.com` | Editor | the session taken over, the wrong password, the expired security token |

## The test app

[`.github/scripts/build-ddev-site.sh`](.github/scripts/build-ddev-site.sh) makes it in a DDEV project of type
`generic` (Node.js 24, no database container, the web container capped at 1.5 GB), whose web container runs the
app's server as a daemon behind the project's address:

1. the official installer (`create-adonisjs`) with an official starter kit at a fixed commit: `hypermedia`
   (templates, the default), `react` or `vue` (`KIT=`); the kits keep their accounts in SQLite;
2. one route of the pack's own, `/failing`, which throws, for the 500 page
   ([`site/failing-route.ts`](site/failing-route.ts));
3. the production build (`node ace build`), its packages installed, the database migrated, and served by
   `node bin/server.js` with `NODE_ENV=production`; `SERVER_MODE=development` serves the development server
   (`node ace serve --hmr`) instead;
4. the accounts, written by a seeder of the pack's own
   ([`site/webship_accounts_seeder.ts`](site/webship_accounts_seeder.ts)).

`COUNTS_ONLY=1` prints the accounts the app holds; CI compares them before and after each run. `ACCOUNTS_ONLY=1`
writes the accounts again; `SERVE_ONLY=1` builds and serves the app again.

## The assertions that must fail

[`tests/must-fail/`](tests/must-fail) asserts what the app is not (the wrong error beside a field, a field the table
leaves out, a page drawn in the browser taken for one rendered on the server, a 500 page taken for a 404 page …).
`npm run test:must-fail` runs them and checks that each one fails at its last step with the message its description
announces and a hint, so a step that would pass anywhere is caught.

## Logo

The logo is the AdonisJS icon of [Simple Icons](https://simpleicons.org) 16.37.0 (CC0-1.0), filled with the brand
colour the set lists (`#5A45FF`).

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.

## License

MIT, see [LICENSE](LICENSE). The pack only tests apps built with the framework: it holds none of its code.
