/**
 * Approved Brilliant Symphony track (Option 3 orchestral).
 * The MP3 bytes live server-side in brilliantSymphonyData.ts and are served
 * at this stable path by server.ts; the renderer decodes the data URI to a
 * temp file for ffmpeg. Keeping the path (not the 1.3MB data URI) in job
 * payloads avoids bloating drafts/localStorage/render requests.
 */
export const BRILLIANT_SYMPHONY_PATH = '/assets/music/brilliant-symphony-strings.mp3';
export const BRILLIANT_SYMPHONY_VOLUME = 0.2; // low under voice; not locked
