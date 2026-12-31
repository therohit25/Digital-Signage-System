export type MediaKind = 'image' | 'video';

/**
 * - `uploading`: waiting for the browser to send the file.
 * - `processing`: the API is checking the file.
 * - `failed`: rejected, see `failureReason`. The file is already deleted.
 */
export type MediaStatus = 'uploading' | 'processing' | 'ready' | 'failed';

export type MediaContentType = 'image/jpeg' | 'image/png' | 'image/webp' | 'video/mp4';

export interface MediaResponse {
  id: string;
  name: string;
  kind: MediaKind;
  contentType: MediaContentType;
  sizeBytes: number;
  status: MediaStatus;
  failureReason: string | null;
  /** This and the fields below are null until the file is ready. */
  width: number | null;
  height: number | null;
  /** Null for images. */
  durationSeconds: number | null;
  /** Lowercase hexadecimal. */
  sha256: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMediaRequest {
  name: string;
  contentType: MediaContentType;
  sizeBytes: number;
}

export interface CreateMediaResponse {
  media: MediaResponse;
  /** Send the file here with PUT and its Content-Type, then call `complete`. */
  uploadUrl: string;
}

export interface UpdateMediaRequest {
  name: string;
}

export interface MediaUrlResponse {
  /** Works for anyone who has it until it expires. */
  url: string;
  expiresAt: string;
}
