@forms
Feature: Forms and the errors of the server's checks
  As a tester of an app built on the official starter kits
  I want a refused form to show each field's error and keep what was typed
  So that a person knows what to change

  @critical
  Scenario: An empty login form shows the error of each field
    Given I open "/login"
    When I send the form with "Sign in"
    Then the form should have been sent back to me
    And the fields should show these errors only:
      | field    | error                             |
      | Email    | The email field must be defined    |
      | Password | The password field must be defined |

  Scenario: A wrong password keeps the email and empties the password
    When I log in with the email "editor@example.com" and the password "not-the-password"
    Then I should see the login form
    And I should see the message "Invalid user credentials"
    And the field "Email" should still hold "editor@example.com"
    And the field "Email" should show no error
    And I should not be logged in

  Scenario: The message of a refused login is shown only once
    When I log in with the email "nobody@example.com" and the password "wrong-password"
    Then the message "Invalid user credentials" should be shown only once

  Scenario: The sign-up form refuses an address already taken and a short password
    Given I open "/signup"
    When I fill in "Full name" with "Example Person"
    And I fill in "Email" with "administrator@example.com"
    And I fill in "Password" with "short"
    And I fill in "Confirm password" with "short"
    And I send the form with "Create account"
    Then the form should have been sent back to me
    And the field "Email" should show the error "The email has already been taken"
    And the field "Password" should show the error "at least 8 characters"
    And the field "Full name" should show no error
    And the field "Full name" should still hold "Example Person"

  Scenario: The sign-up form refuses a confirmation that does not match
    Given I open "/signup"
    When I fill in "Email" with "someone@example.org"
    And I fill in "Password" with "a-long-password-1"
    And I fill in "Confirm password" with "a-long-password-2"
    And I send the form with "Create account"
    Then the field "Confirm password" should show the error "must be the same"
    And the field "Email" should show no error
    And the field "Email" should still hold "someone@example.org"

  @server-rendered
  Scenario: A page rendered on the server gives back the fields of a refused form, never a password
    When I log in with the email "editor@example.com" and the password "not-the-password"
    Then the field "Email" should still hold "editor@example.com"
    And the field "Password" should be empty again

  @server-rendered
  Scenario: A form of a page rendered on the server is sent by the browser
    Given I open "/login"
    When I send the form with "Sign in"
    Then the form should have been sent with a full page reload

  @browser-drawn
  Scenario: A form of a page drawn in the browser is sent in the background
    Given I open "/login"
    When I send the form with "Sign in"
    Then the form should have been sent without a full page reload
