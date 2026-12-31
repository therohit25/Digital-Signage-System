import type { MediaContentType } from '@signage/shared-types';
import type { ActionResult, Failure } from './action-result';
import { completeUpload, deleteMedia, startUpload } from './actions';

/** Sends one file from the browser straight to storage. `onProgress` receives 0 to 1. */
export async function uploadFile(
  organizationId: string,
  file: File,
  onProgress: (fraction: number) => void,
): Promise<ActionResult> {
  const started = await startUpload(organizationId, {
    name: file.name,
    // The API rejects any other type.
    contentType: file.type as MediaContentType,
    sizeBytes: file.size,
  });
  if (!started.ok) return started;

  const { media, uploadUrl } = started.data;
  const failure = await send(uploadUrl, file, onProgress);
  if (failure) {
    await deleteMedia(organizationId, media.id);
    return failure;
  }
  return completeUpload(organizationId, media.id);
}

/** XMLHttpRequest, because fetch cannot report upload progress. */
function send(url: string, file: File, onProgress: (fraction: number) => void): Promise<Failure | null> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    request.setRequestHeader('Content-Type', file.type);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) return resolve(null);
      const tooLarge = request.status === 413 || request.responseText.includes('413');
      resolve({
        ok: false,
        message: tooLarge
          ? 'The storage service does not accept files this large'
          : `The storage service rejected the file (${request.status})`,
      });
    };
    request.onerror = () => resolve({ ok: false, message: 'The connection was lost. Try again' });
    request.send(file);
  });
}
