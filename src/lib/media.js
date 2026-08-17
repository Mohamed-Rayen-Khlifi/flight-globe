// Media helpers. Type is derived from the file extension — never stored.
const VIDEO_EXT = new Set(['mp4', 'webm', 'mov', 'm4v']);

export function mediaType(file) {
  const ext = file.split('.').pop().toLowerCase();
  return VIDEO_EXT.has(ext) ? 'video' : 'image';
}

// kind: 'flights' | 'cities'; id: flight id | IATA code
export function mediaUrl(kind, id, file) {
  return `/media/${kind}/${encodeURIComponent(id)}/${encodeURIComponent(file)}`;
}
