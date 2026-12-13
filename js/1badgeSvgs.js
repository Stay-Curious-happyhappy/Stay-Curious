// js/badgeSvgs.js
import { LEARNING_BADGE_SVGS } from './badges/learningMilestones.js';
import { STREAK_DAYS_SVGS } from './badges/streakDays.js';
import { STREAK_WEEKS_SVGS } from './badges/streakWeeks.js';
import { TOTAL_SOLVED_SVGS } from './badges/totalSolved.js';
import { TOTAL_CARDS_SVGS } from './badges/totalCards.js';
import { DECKS_COUNT_SVGS } from './badges/decksCount.js';

export const CUSTOM_BADGE_SVGS = {
  ...LEARNING_BADGE_SVGS,
  ...STREAK_DAYS_SVGS,
  ...STREAK_WEEKS_SVGS,
  ...TOTAL_SOLVED_SVGS,
  ...TOTAL_CARDS_SVGS,
  ...DECKS_COUNT_SVGS
};
