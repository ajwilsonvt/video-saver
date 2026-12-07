'use strict';

/*
 * Sample library: Blender Foundation open movies (Creative Commons), plus one
 * plain link, so every feature has data to show. Saved through the service,
 * so the samples go through the same validation as user input.
 */
const SAMPLES = [
    { url: 'https://youtu.be/aqz-KE-bpKQ', title: 'Big Buck Bunny', tags: ['animation', 'open-movie'],
        source: 'Blender open movie', status: 'watched', notes: 'A good test clip for the embed player.' },
    { url: 'https://www.youtube.com/watch?v=eRsGyueVLvQ&feature=share', title: 'Sintel',
        tags: ['animation', 'fantasy', 'open-movie'], source: 'Blender open movie', status: 'watching',
        notes: 'Stopped around the dragon scene.' },
    { url: 'https://m.youtube.com/watch?v=R6MlUcmOul8&t=1m30s', title: 'Tears of Steel',
        tags: ['sci-fi', 'open-movie', 'vfx'], source: 'Blender open movie', status: 'unwatched',
        notes: 'Starts 90 seconds in, after the intro.' },
    { url: 'https://vimeo.com/1084537', title: 'Big Buck Bunny (Vimeo upload)', tags: ['animation'],
        source: 'Vimeo', status: 'unwatched', notes: '' },
    { url: 'https://www.youtube.com/watch?v=WhWc3b3KhnY', title: 'Spring', tags: ['animation', 'open-movie'],
        source: 'Blender open movie', status: 'unwatched', notes: '' },
    { url: 'https://archive.org/details/BigBuckBunny_124?utm_source=newsletter', title: 'Big Buck Bunny on the Internet Archive',
        tags: ['archive'], source: 'Newsletter', status: 'unwatched', notes: 'Plain link: not embeddable here.' }
];

/** Adds every sample whose link is not already saved. Resolves to the number added. */
async function seed(service) {
    let added = 0;
    for (const sample of SAMPLES) {
        try {
            await service.create(sample);
            added += 1;
        } catch (error) {
            if (error.code !== 'duplicate_link') {
                throw error;
            }
        }
    }
    return added;
}

module.exports = { seed, SAMPLES };
