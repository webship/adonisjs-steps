@security
Feature: The protections every page carries
  As a tester of an app built on the official starter kits
  I want the security token of its forms, its security headers and its session cookie checked
  So that a change to the app's settings that weakens them fails a scenario

  @critical
  Scenario: Every form that changes data carries a security token
    Given I open "/login"
    Then every form of the page should carry a security token

  Scenario: A signed-in page carries a security token in its logout form
    Given I am a logged in user with the "editor" user
    When I open "/dashboard"
    Then each form of the page should carry a security token

  Scenario: A form sent with an expired security token is refused
    Given I am a logged in user with the "editor" user
    And I open "/dashboard"
    When I send the form with "Log out" and an expired security token
    Then the form should have been sent back to me
    And I should see the message "Invalid or expired CSRF token"
    And I should be logged in

  Scenario: The pages carry the security headers
    Given I go to "/login"
    Then the response header "x-frame-options" should contain the value "DENY"
    And the response header "x-content-type-options" should contain the value "nosniff"
    And the response header "strict-transport-security" should contain the value "max-age="

  Scenario: The session cookie is kept from scripts and sent over HTTPS only
    Given I am a logged in user with the "administrator" user
    When I open "/dashboard"
    Then the session cookie should be kept from scripts and sent over HTTPS only
