import { Collection } from 'discord.js';
import { UmaIndex, SkillIndex, CardIndex } from './types';

export const umaCache = new Collection<number, UmaIndex>();
export const skillCache = new Collection<number, SkillIndex>();
export const cardCache = new Collection<number, CardIndex>();

// Evolved skills that are out on global. A uma's skill list can't tell a released evolved skill
// from a JP-only one, so this is filled at start-up from the API's global skill list.
export const releasedEvoSkillIds = new Set<number>();
