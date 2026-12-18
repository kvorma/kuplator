// Additions to the Kita HTML JSX types (@kitajs/html). Attribute names with a dash
// (hx-*, data-*) are never type-checked by TS, so only plain names need declaring.
// (hx-partial is declared in htmx/lib/partial.tsx)

declare namespace JSX {
  interface HtmlInputTag {
    // file input: open the camera (front or rear) instead of the file picker
    capture?: undefined | boolean | 'user' | 'environment'
  }
}
