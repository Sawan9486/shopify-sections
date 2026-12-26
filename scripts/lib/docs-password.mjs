// Where a password may stand in the built docs site. Nothing here prints one.

/** The one page that shows the demo shop's password, on purpose. */
export const DEMO_PAGE = 'demo/index.html';

/** As it stands in HTML. @param {string} text */
const escaped = (text) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * `shown` (PUBLIC_DEMO_STORE_PASSWORD) belongs on the demo page and nowhere else. `store` (the one
 * the previews use) belongs nowhere, unless it is that same password.
 * @param {{ name: string, text: string }[]} files Built text files, named from the site's root
 * @param {{ store?: string, shown?: string }} passwords
 * @returns {string[]} Problems, without the password itself
 */
export function passwordProblems(files, passwords) {
  const store = passwords.store?.trim();
  const shown = passwords.shown?.trim();
  /** @param {string} text @param {string} secret */
  const has = (text, secret) => text.includes(secret) || text.includes(escaped(secret));
  const problems = [];
  for (const { name, text } of files) {
    if (store && has(text, store) && !(store === shown && name === DEMO_PAGE))
      problems.push(`${name} contains the store password`);
    else if (shown && has(text, shown) && name !== DEMO_PAGE)
      problems.push(`${name} contains the demo password, which belongs on ${DEMO_PAGE} only`);
  }
  const demo = files.find(({ name }) => name === DEMO_PAGE);
  if (shown && !(demo && has(demo.text, shown)))
    problems.push(`${DEMO_PAGE} doesn't show PUBLIC_DEMO_STORE_PASSWORD. Build again with it set.`);
  return problems;
}
