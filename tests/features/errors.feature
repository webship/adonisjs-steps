@errors
Feature: The error pages
  As a tester of an app built on the official starter kits
  I want the 404 and 500 pages checked, and the details of an error kept to the development server
  So that a production app never shows its insides

  @critical @js-off
  Scenario: An address no route matches shows the 404 page
    Given I open "/nowhere"
    Then I should be on a 404 page
    And I should see "Not found."
    And the page should not show the details of the error

  @js-off
  Scenario: A page that fails shows the 500 page without the details of the error
    Given I open "/failing"
    Then I should be on an error page with the status 500
    And I should see "Something broke."
    And the page should not show the details of the error

  @development @js-off
  Scenario: The development server shows the details of an error
    Given I open "/failing"
    Then I should be on an error page with the status 500
    And the page should show the details of the error
    And the debug page should name the error "The test app failed on purpose"

  @development
  Scenario: The development server serves the pages
    Given I open "/login"
    Then the app should be served by the development server
    And I should see "Welcome back"
