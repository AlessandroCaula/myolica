// What counts as a web address wherever something from the internet becomes a link or a fetched image: http(s)
// only, never `javascript:`, `file:` or `data:`. Shared by the page (links) and the server (images).

/** Whether `text` is an http(s) address. */
export const isWebAddress = (text: string): boolean => /^https?:\/\//i.test(text);
