@must-fail
Feature: Assertions that must fail: the pages and their protections
  Each scenario asserts something that is not true on the test app. Its steps before the last one
  pass; the last one must fail, with the message its description announces and a hint.

  Scenario: A production build taken for the development server
    Fails with: Expected the development server, but
    Given I open "/"
    Then the app should be served by the development server

  Scenario: A link that is not the current page
    Fails with: Expected the link "Create an account" to be marked as the current page, but its aria-current is not set
    Given I open "/login"
    Then the link "Create an account" should be marked as the current page

  Scenario: A link the page does not have
    Fails with: Expected a link "Contacts", but
    Given I open "/login"
    Then the link "Contacts" should be marked as the current page

  Scenario: A button the page does not have
    Fails with: Expected a button "Save", but
    Given I open "/login"
    When I send the form with "Save"

  Scenario: A field the page does not have
    Fails with: Expected a field "Username", but
    Given I open "/login"
    Then the field "Username" should show no error

  Scenario: A page without a form that changes data
    Fails with: Expected a form that changes data on
    Given I open "/"
    Then every form of the page should carry a security token

  Scenario: A form sent before any was
    Fails with: Expected a form sent earlier in the scenario, but none was
    Given I open "/login"
    Then the form should have been sent back to me

  Scenario: A session cookie looked for under another name
    Fails with: Expected the session cookie "a-cookie-the-app-does-not-set"
    Given I open "/login"
    And the session cookie of the app is called "a-cookie-the-app-does-not-set"
    Then the session cookie should be kept from scripts
