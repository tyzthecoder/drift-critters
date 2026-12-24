// Works out music and sounds away from the page: a tune is a few hundred milliseconds of sums, and the menu must not stand still for it.
import { makeMusic } from './music.js?v=20270104-records';
import { samplesFor } from './synth.js?v=20270104-records';
export const cook = ({ song, recipe }) => (song ? makeMusic(song) : samplesFor(recipe));
if (typeof document === 'undefined' && typeof postMessage === 'function') onmessage = ({ data: { id, ...job } }) => {
  const made = cook(job);
  postMessage({ id, made }, [made.samples.buffer, ...(made.right ? [made.right.buffer] : [])]);
};
