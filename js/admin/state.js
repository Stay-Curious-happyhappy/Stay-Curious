export const state = {
  supabase: null,
  currentAdminUserId: null,
  allFeedbacks: [],
  repliesByFeedback: {}, // ← 追加
  voteCounts: {},
  profilesMap: {},
  allProfilesList: [],
  totalProfilesCount: 0,
  catFilter: 'all',
  statusFilter: 'unfinished',
  sortBy: 'newest',
  allAnnouncements: [],
  publicDecksList: [],
  allDecksCache: [],
  user14dLogsCountMap: {},
  adminNotifLogsList: []
};
