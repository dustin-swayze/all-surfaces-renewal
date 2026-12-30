/**
 * A built page: the head and the app's HTML put into index.html's two markers.
 * The replacements are given as functions, so a review or caption with "$&" or "$'"
 * in it is inserted as written, not read as a replacement pattern.
 */
export function fillTemplate(template, headHtml, appHtml) {
  return template.replace('<!--app-head-->', () => headHtml).replace('<!--app-html-->', () => appHtml);
}
