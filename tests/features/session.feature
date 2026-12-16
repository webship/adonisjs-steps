@session
Feature: Logging in and out
  As a tester of an app built on the official starter kits
  I want to log in with the accounts the build made and check the pages that need a login
  So that the session works the way a person uses it

  @critical
  Scenario: An account logs in with the login form and out again
    When I log in as "administrator" with the login form
    Then I should be on "/dashboard"
    And I should be logged in
    When I log out
    Then I should see the login form
    And I should not be logged in

  @browser-drawn
  Scenario: The page object names the account signed in
    Given I am a logged in user with the "editor" user
    Then I should be logged in as "editor"

  Scenario: A page that needs a login sends a visitor to the login page
    Given I open "/"
    Then the page "/dashboard" should ask for a login
    And the page "/" should not ask for a login
    And the page "/signup" should not ask for a login

  Scenario: The pages only for visitors send a signed-in account away
    Given I am a logged in user with the "administrator" user
    Then the page "/login" should send me to "/"
    And the page "/signup" should send me to "/"
    And the page "/dashboard" should not ask for a login

  Scenario: A session is taken over by the next scenario of the same account
    Given I am a logged in user with the "administrator" user
    When I open "/dashboard"
    Then I should not see the login form
    And I should see "Log out"
