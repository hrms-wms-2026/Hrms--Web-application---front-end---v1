/** Image types every supported browser can show, and the only ones chat previews. */
const PREVIEWABLE_IMAGE_TYPES: readonly string[] = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
];

/** Whether a file of this content type can be shown as a picture (parameters after ";" are ignored). */
export function isPreviewableImage(contentType: string | null | undefined): boolean {
  const type = (contentType ?? '').split(';')[0].trim().toLowerCase();
  return PREVIEWABLE_IMAGE_TYPES.includes(type);
}
