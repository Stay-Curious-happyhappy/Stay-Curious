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
<path d="M8.80246 11.654L7.56123 8.92282C7.1223 7.95701 7.08502 6.85641 7.45757 5.86311C7.83013 4.86981 8.58201 4.0652 9.54782 3.62627C10.5136 3.18734 11.6143 3.15005 12.6075 3.52263C13.3762 3.81093 14.0339 4.33979 14.4865 5.00662" stroke-width="2" stroke-linecap="round" stroke="black" stroke-opacity="0.71"/>
<path d="M16.5 11.332H7.5C5.567 11.332 4 12.899 4 14.832V18.832C4 20.765 5.567 22.332 7.5 22.332H16.5C18.433 22.332 20 20.765 20 18.832V14.832C20 12.899 18.433 11.332 16.5 11.332Z" fill="url(#paint0_linear_250_62)" stroke="#CA8A04"/>
<path d="M12.0016 17.2336C12.7748 17.2336 13.4016 16.6068 13.4016 15.8336C13.4016 15.0604 12.7748 14.4336 12.0016 14.4336C11.2284 14.4336 10.6016 15.0604 10.6016 15.8336C10.6016 16.6068 11.2284 17.2336 12.0016 17.2336Z" fill="#713F12"/>
<path d="M12 16.832V18.832" stroke-width="1.6" stroke-linecap="round" stroke="#713F12"/>
<defs>
<linearGradient id="paint0_linear_250_62" x1="4" y1="11.332" x2="20" y2="22.332" gradientUnits="userSpaceOnUse">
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
