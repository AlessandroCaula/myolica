/** The message to show for anything thrown: an Error's own message, or the value as text. */
export const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));
