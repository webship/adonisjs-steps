
/*
| The one route of the test app's own (the webship-js step pack): a page that
| fails, so the suite can check the page of a server error.
*/
router.get('failing', () => {
  throw new Error('The test app failed on purpose (the /failing route).')
})
