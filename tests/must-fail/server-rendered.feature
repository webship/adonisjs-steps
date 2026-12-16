@must-fail @server-rendered
Feature: Assertions that must fail: pages rendered on the server
  Each scenario asserts something that is not true on the test app. Its steps before the last one
  pass; the last one must fail, with the message its description announces and a hint.

  Scenario: A page rendered on the server taken for one drawn in the browser
    Fails with: Expected the page to be drawn in the browser, but
    Given I open "/login"
    Then the page should be drawn in the browser

  Scenario: A component looked for on a page rendered on the server
    Fails with: Expected a page drawn in the browser, but
    Given I open "/login"
    Then the page should show the "auth/login" component

  Scenario: A link that loads a new document taken for a visit
    Fails with: Expected the link "Create an account" to be followed in the browser, but the browser loaded a new document
    Given I open "/login"
    When I follow the link "Create an account" without a full page reload

  Scenario: A form the browser sends taken for one sent in the background
    Fails with: Expected the form to have been sent in the background, but the browser loaded a new document
    Given I open "/login"
    When I send the form with "Sign in"
    Then the form should have been sent without a full page reload
