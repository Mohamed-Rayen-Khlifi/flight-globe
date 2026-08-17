import { describe, it, expect } from 'vitest';
import { mediaType, mediaUrl } from '../src/lib/media.js';

describe('mediaType', () => {
  it('videos by extension', () => {
    expect(mediaType('landing.mp4')).toBe('video');
    expect(mediaType('clip.WEBM')).toBe('video');
    expect(mediaType('takeoff.mov')).toBe('video');
  });
  it('everything else is image', () => {
    expect(mediaType('sunset.jpg')).toBe('image');
    expect(mediaType('pano.jpeg')).toBe('image');
    expect(mediaType('shot.png')).toBe('image');
    expect(mediaType('noext')).toBe('image');
  });
});

describe('mediaUrl', () => {
  it('flight media path', () =>
    expect(mediaUrl('flights', '2026-08-14-TU723-CDG-TUN', 'a.jpg')).toBe(
      '/media/flights/2026-08-14-TU723-CDG-TUN/a.jpg',
    ));
  it('city media path', () =>
    expect(mediaUrl('cities', 'TUN', 'b.mp4')).toBe('/media/cities/TUN/b.mp4'));
  it('encodes odd filenames', () =>
    expect(mediaUrl('cities', 'TUN', 'my photo.jpg')).toBe('/media/cities/TUN/my%20photo.jpg'));
});
