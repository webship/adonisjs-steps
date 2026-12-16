@must-fail @browser-drawn
Feature: Assertions that must fail: pages drawn in the browser
  Each scenario asserts something that is not true on the test app. Its steps before the last one
  pass; the last one must fail, with the message its description announces and a hint.

  Scenario: A page drawn in the browser taken for one rendered on the server
    Fails with: Expected the page to be rendered on the server, but the server's answer for
    Given I open "/login"
    Then the page should be rendered on the server

  Scenario: The wrong component
    Fails with: Expected the page to show the "dashboard" component, but it shows "auth/login"
    Given I open "/login"
    Then the page should show the "dashboard" component

  Scenario: A visit taken for a new document
    Fails with: Expected the link "Create an account" to load a new document, but the page was drawn in the browser
    Given I open "/login"
    When I follow the link "Create an account" with a full page reload

  Scenario: A password field taken for one emptied by the server
    Fails with: Expected the field "Password" to be empty, but it holds "not-the-password"
    When I log in with the email "editor@example.com" and the password "not-the-password"
    Then the field "Password" should be empty again
