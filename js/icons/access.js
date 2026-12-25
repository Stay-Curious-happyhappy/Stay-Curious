/**
 * js/icons/access.js
 * 公開設定・権限・通知カテゴリ
 */
export const ACCESS_ICONS = {
  public:       { emoji: '🌐', svg: '' },
  code:         { emoji: '🔑', svg: '' },
  unlocked:     { emoji: '🔓', svg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://w3.org">
  <g transform="translate(5.5, 2.5)">
    <!-- シャックル（左の軸を中心に反時計回りに35度回転） -->
    <g transform="rotate(-35 4.5 7.5)">
      <path d="M4.5 7.5V4.5C4.5 3.43913 4.92143 2.42172 5.67157 1.67157C6.42172 0.921427 7.43913 0.5 8.5 0.5C9.56087 0.5 10.5783 0.921427 11.3284 1.67157C12.0786 2.42172 12.5 3.43913 12.5 4.5V7.5" stroke="black" stroke-opacity="0.71" stroke-width="2" stroke-linecap="round"/>
    </g>
    <!-- 本体 -->
    <path d="M13 7.5H4C2.067 7.5 0.5 9.067 0.5 11V15C0.5 16.933 2.067 18.5 4 18.5H13C14.933 18.5 16.5 16.933 16.5 15V11C16.5 9.067 14.933 7.5 13 7.5Z" fill="url(#paint0_linear_unlock_rot)" stroke="#CA8A04"/>
    <!-- 鍵穴 -->
    <path d="M8.50156 13.4016C9.27476 13.4016 9.90156 12.7748 9.90156 12.0016C9.90156 11.2284 9.27476 10.6016 8.50156 10.6016C7.72836 10.6016 7.10156 11.2284 7.10156 12.0016C7.10156 13.2748 7.72836 13.9016 8.50156 13.9016Z" fill="#713F12"/>
    <path d="M8.5 13V15" stroke="#713F12" stroke-width="1.6" stroke-linecap="round"/>
  </g>
  <defs>
    <linearGradient id="paint0_linear_unlock_rot" x1="0.5" y1="7.5" x2="16.5" y2="18.5" gradientUnits="userSpaceOnUse">
      <stop stop-color="#FDE047"/>
      <stop offset="0.5" stop-color="#FACC15"/>
      <stop offset="1" stop-color="#EAB308"/>
    </linearGradient>
  </defs>
</svg>
' },
  private:      { emoji: '🔒', svg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M8 10V7C8 5.93913 8.42143 4.92172 9.17157 4.17157C9.92172 3.42143 10.9391 3 12 3C13.0609 3 14.0783 3.42143 14.8284 4.17157C15.5786 4.92172 16 5.93913 16 7V10" stroke-width="2" stroke-linecap="round" stroke="black" stroke-opacity="0.71"/>
<path d="M16.5 10H7.5C5.567 10 4 11.567 4 13.5V17.5C4 19.433 5.567 21 7.5 21H16.5C18.433 21 20 19.433 20 17.5V13.5C20 11.567 18.433 10 16.5 10Z" fill="url(#paint0_linear_250_56)" stroke="#CA8A04"/>
<path d="M12.0016 15.9016C12.7748 15.9016 13.4016 15.2748 13.4016 14.5016C13.4016 13.7284 12.7748 13.1016 12.0016 13.1016C11.2284 13.1016 10.6016 13.7284 10.6016 14.5016C10.6016 15.2748 11.2284 15.9016 12.0016 15.9016Z" fill="#713F12"/>
<path d="M12 15.5V17.5" stroke-width="1.6" stroke-linecap="round" stroke="#713F12"/>
<defs>
<linearGradient id="paint0_linear_250_56" x1="4" y1="10" x2="20" y2="21" gradientUnits="userSpaceOnUse">
<stop stop-color="#FDE047"/>
<stop offset="0.5" stop-color="#FACC15"/>
<stop offset="1" stop-color="#EAB308"/>
</linearGradient>
</defs>
</svg>
' },
  owner:        { emoji: '👑', svg: '' },
  memberBadge:  { emoji: '🎓', svg: '' },
  announcement: { emoji: '📢', svg: '' },
  maintenance:  { emoji: '🛠️', svg: '' },
  support:      { emoji: '💬', svg: '' },
  osNotify:     { emoji: '📲', svg: '' }
};
