// Frontend mode names -> Backend mode names
export const MODE_MAPPING: Record<string, string> = {
  'text-to-video': 'text2video',
  'all-around': 'all_ref',
  'image-to-video': 'image2video_first',
  'first-last-frame': 'image2video_first_last',
};

export const BACKEND_TO_FRONTEND: Record<string, string> = {
  'text2video': 'text-to-video',
  'all_ref': 'all-around',
  'image2video_first': 'image-to-video',
  'image2video_first_last': 'first-last-frame',
};

export function toBackendMode(frontendMode: string): string {
  return MODE_MAPPING[frontendMode] || frontendMode;
}

export function toFrontendMode(backendMode: string): string {
  return BACKEND_TO_FRONTEND[backendMode] || backendMode;
}
