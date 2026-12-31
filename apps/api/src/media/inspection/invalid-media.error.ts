/** The file itself is unusable. The message is shown to the person who uploaded it. */
export class InvalidMediaError extends Error {
  override readonly name = 'InvalidMediaError';
}
