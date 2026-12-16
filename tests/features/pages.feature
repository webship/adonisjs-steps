@pages
Feature: The pages of the app
  As a tester of an app built on the official starter kits
  I want every step to wait for the page the app has drawn
  So that a scenario reads the page a person sees, not a half-drawn one

  @critical
  Scenario: The front page opens as a production build
    Given I open "/"
    When I wait for the page to be ready
    Then I should see "Sign in"
    And I should see "Get started"
    And the app should be served as a production build

  @server-rendered
  Scenario: A page rendered on the server holds its words in the server's answer
    Given I open "/login"
    Then the page should be rendered on the server
    And I should see "Welcome back"

  @browser-drawn
  Scenario: A page drawn in the browser names its component
    Given I open "/login"
    Then the page should be drawn in the browser
    And the page should show the "auth/login" component
    And I should see "Welcome back"

  @server-rendered
  Scenario: A link of a page rendered on the server loads a new document
    Given I open "/login"
    When I follow the link "Create an account" with a full page reload
    Then I should be on "/signup"
    And I should see "Create your account"

  @browser-drawn
  Scenario: A link of a page drawn in the browser is followed by a visit
    Given I open "/login"
    When I follow the link "Create an account" without a full page reload
    Then I should be on "/signup"
    And the page should show the "auth/signup" component
    And the page should not show the "auth/login" component

  Scenario: The navigation marks the link of the page the browser shows
    Given I am a logged in user with the "administrator" user
    When I open "/dashboard"
    Then I should see "Your dashboard is ready"
    And the link "Dashboard" should be marked as the current page
    And I should not see "Sign in"
