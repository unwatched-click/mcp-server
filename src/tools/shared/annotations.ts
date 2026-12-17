export const READ_EXTERNAL = { readOnlyHint: true, destructiveHint: false, openWorldHint: true };
export const READ_OWN = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
/** Spent credits are not refunded, so OpenAI counts the call as an irreversible transaction. */
export const SPENDS_CREDITS = { readOnlyHint: false, destructiveHint: true, openWorldHint: true };

/** Public docs of the first-party API every tool calls; directories ask open-world tools to cite it. */
export const API_DOCS_NOTE = 'Backed by the Unwatched API: https://unwatched.click/en/api-docs.';
