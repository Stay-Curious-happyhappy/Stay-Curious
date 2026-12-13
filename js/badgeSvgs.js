// js/badgeSvgs.js
import { LEARNING_MILESTONES_SVGS } from './badges/learningMilestones.js';
import { LIFESTYLE_TIME_SVGS } from './badges/lifestyleTime.js';
import { ACCURACY_MASTERY_SVGS } from './badges/accuracyMastery.js';
import { COMMUNITY_GOALS_SVGS } from './badges/communityGoals.js';
import { STREAK_DAYS_SVGS } from './badges/streakDays.js';
import { STREAK_WEEKS_SVGS } from './badges/streakWeeks.js';
import { TOTAL_SOLVED_SVGS } from './badges/totalSolved.js';
import { TOTAL_CARDS_SVGS } from './badges/totalCards.js';
import { CREATED_DECKS_SVGS } from './badges/createdDecks.js';
import { STUDIED_DECKS_SVGS } from './badges/studiedDecks.js';

export const CUSTOM_BADGE_SVGS = {
  ...LEARNING_MILESTONES_SVGS,
  ...LIFESTYLE_TIME_SVGS,
  ...ACCURACY_MASTERY_SVGS,
  ...COMMUNITY_GOALS_SVGS,
  ...STREAK_DAYS_SVGS,
  ...STREAK_WEEKS_SVGS,
  ...TOTAL_SOLVED_SVGS,
  ...TOTAL_CARDS_SVGS,
  ...CREATED_DECKS_SVGS,
  ...STUDIED_DECKS_SVGS
};
