// Extra scenery and moving things for tracks that need more than the shared props: plan.theme picks one.
// Each gets the finished Track and adds meshes to track.group, walls with track.addWall and
// per-frame movement to track.animations.
import { buildCity } from './themes/city.js?v=20261223-cleanse';
import { buildDesert } from './themes/desert.js?v=20261223-cleanse';
import { buildMoonlight } from './themes/moonlight.js?v=20261223-cleanse';
import { buildOcean } from './themes/ocean.js?v=20261223-cleanse';
import { buildSky } from './themes/sky.js?v=20261223-cleanse';

export const THEMES = { city: buildCity, desert: buildDesert, sky: buildSky, ocean: buildOcean, moonlight: buildMoonlight };
