@must-fail
Feature: Assertions that must fail: forms, the session and the error pages
  Each scenario asserts something that is not true on the test app. Its steps before the last one
  pass; the last one must fail, with the message its description announces and a hint.

  Scenario: The wrong error beside a field
    Fails with: Expected the field "Email" to show the error "Enter your password."
    Given I open "/login"
    When I send the form with "Sign in"
    Then the field "Email" should show the error "Enter your password."

  Scenario: A field with an error taken for one without
    Fails with: Expected the field "Password" to show no error, but it shows "The password field must be defined"
    Given I open "/login"
    When I send the form with "Sign in"
    Then the field "Password" should show no error

  Scenario: A field the table of errors leaves out
    Fails with: "Password": shows an error the table does not list
    Given I open "/login"
    When I send the form with "Sign in"
    Then the fields should show these errors only:
      | field | error                          |
      | Email | The email field must be defined |

  Scenario: A field that does not keep what was typed
    Fails with: Expected the field "Email" to still hold "administrator@example.com", but it holds "editor@example.com"
    When I log in with the email "editor@example.com" and the password "not-the-password"
    Then the field "Email" should still hold "administrator@example.com"

  Scenario: A message the page does not show
    Fails with: Expected the message "Your account was created"
    Given I open "/login"
    Then I should see the message "Your account was created"

  Scenario: A refused form taken for one that was taken
    Fails with: Expected the server to send the form back to
    When I log in as "editor" with the login form
    Then the form should have been sent back to me

  Scenario: A wrong password taken for a login
    Fails with: Expected to be logged in, but
    When I log in with the email "editor@example.com" and the password "not-the-password"
    Then I should be logged in

  Scenario: An account taken for another one
    Fails with: Expected to be logged in as "administrator" (administrator@example.com)
    Given I am a logged in user with the "editor" user
    Then I should be logged in as "administrator"

  Scenario: An account that is not in the users registry
    Fails with: The user "nobody" is not in the users registry
    Given I am a logged in user with the "nobody" user

  Scenario: A page that needs a login taken for an open one
    Fails with: Expected "/dashboard" to open, but it sent the browser to the login page
    Given I open "/"
    Then the page "/dashboard" should not ask for a login

  Scenario: A page for visitors taken for one that asks for a login
    Fails with: Expected "/signup" to send the browser to the login page
    Given I open "/"
    Then the page "/signup" should ask for a login

  @js-off
  Scenario: A 500 page taken for a 404 page
    Fails with: Expected a 404 page, but https://adonisjssteps.ddev.site/failing has the status 500
    Given I open "/failing"
    Then I should be on a 404 page

  @js-off
  Scenario: The details of an error looked for in production
    Fails with: Expected the details of the error (the debug page, a stack trace)
    Given I open "/failing"
    Then the page should show the details of the error

  @js-off
  Scenario: The debug page looked for in production
    Fails with: Expected the debug page of the development server
    Given I open "/failing"
    Then the debug page should name the error "The test app failed on purpose"
