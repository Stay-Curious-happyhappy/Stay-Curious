/**
 * js/icons/access.js
 * 公開設定・権限・通知カテゴリ
 */
export const ACCESS_ICONS = {
  public: {
    emoji: '🌐',
    svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M12 21.5C17.2467 21.5 21.5 17.2467 21.5 12C21.5 6.75329 17.2467 2.5 12 2.5C6.75329 2.5 2.5 6.75329 2.5 12C2.5 17.2467 6.75329 21.5 12 21.5Z" fill="#E0F2FE" stroke-width="1.4" stroke="#0284C7"/>
<path d="M12 2.5V21.5" stroke-width="1.2" stroke="#0284C7"/>
<path d="M16.5 12C16.5 17.2467 14.4853 21.5 12 21.5C9.51472 21.5 7.5 17.2467 7.5 12C7.5 6.75329 9.51472 2.5 12 2.5C14.4853 2.5 16.5 6.75329 16.5 12Z" stroke-width="1.2" stroke="#0284C7"/>
<path d="M2.5 12H21.5" stroke-width="1.2" stroke="#0284C7"/>
<path d="M4.19922 7.19922H19.7992" stroke-width="1.2" stroke="#0284C7"/>
<path d="M4.19922 16.8008H19.7992" stroke-width="1.2" stroke="#0284C7"/>
</svg>`
  },
  code: {
    emoji: '🔑',
    svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M19.4254 11.6449C21.378 9.69229 21.378 6.52646 19.4254 4.57384C17.4728 2.62124 14.307 2.62122 12.3543 4.57384C10.7712 6.15694 10.4722 8.53717 11.4557 10.4222L8.8188 13.0591L7.40459 11.6449C7.01405 11.2544 6.38091 11.2544 5.99038 11.6449L5.28327 12.352C4.89273 12.7426 4.89273 13.3757 5.28327 13.7662L6.69748 15.1804L5.99038 15.8875L4.22261 14.1198C3.83207 13.7292 3.19893 13.7292 2.80839 14.1198L2.10129 14.8269C1.71075 15.2174 1.71075 15.8506 2.10129 16.2411L4.92971 19.0695C5.51548 19.6553 6.46527 19.6553 7.05104 19.0695L13.5771 12.5435C15.4621 13.5271 17.8423 13.228 19.4254 11.6449ZM15.2535 6.48303C14.6286 7.10787 14.6286 8.1209 15.2535 8.74577C15.8783 9.37064 16.8914 9.37061 17.5162 8.74577C18.1411 8.12093 18.1411 7.1079 17.5162 6.48303C16.8913 5.85816 15.8783 5.85819 15.2535 6.48303Z" fill-rule="evenodd" clip-rule="evenodd" fill="#FACC15" stroke-linejoin="round" stroke="#CA8A04"/>
</svg>`
  },
  unlocked: {
    emoji: '🔓',
    svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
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
</svg>`
  },
  private: {
    emoji: '🔒',
    svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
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
</svg>`
  },
  owner: { emoji: '👑', svg: `` },
  memberBadge: { emoji: '🎓', svg: `` },
  announcement: { emoji: '📢', svg: `` },
  maintenance: { emoji: '🛠️', svg: `` },
  support: { emoji: '💬', svg: `` },
  osNotify: { emoji: '📲', svg: `` }
};
