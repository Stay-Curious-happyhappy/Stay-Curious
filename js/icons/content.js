/**
 * js/icons/content.js
 * コンテンツ種別・人物・ラベル
 */
export const CONTENT_ICONS = {
  deckCard:   { emoji: '🃏', svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M10.271 5.22654L5.27309 7.04561C4.26936 7.41094 3.75184 8.52078 4.11716 9.52451L7.42458 18.6116C7.7899 19.6153 8.89974 20.1328 9.90347 19.7674L14.9013 17.9484C15.9051 17.583 16.4226 16.4733 16.0573 15.4696L12.7499 6.38246C12.3845 5.37874 11.2747 4.86121 10.271 5.22654Z" fill="white" stroke-width="2.2" stroke="#58637A"/>
<path d="M14.7539 4L16.4868 4.27459C16.7523 4.31666 16.994 4.45204 17.1686 4.65639L17.3032 4.81372C17.4779 5.01819 17.574 5.27831 17.5741 5.5473L17.5759 11.3436L14.7539 4Z" fill="#58637A"/>
<path d="M19.2734 5.97656L19.8162 6.29479C20.3908 6.63162 20.7806 7.21191 20.8751 7.8712C20.9356 8.29336 20.8714 8.724 20.6905 9.11014L19.2734 12.1326V5.97656Z" fill="#58637A"/>
</svg>
` },
  folder:     { emoji: '📁', svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M3 6.5C3 5.39543 3.89543 4.5 5 4.5H9.17157C9.70201 4.5 10.2107 4.71071 10.5858 5.08579L11.7071 6.20711C11.8946 6.39464 12.149 6.5 12.4142 6.5H19C20.1046 6.5 21 7.39543 21 8.5V17.5C21 18.6046 20.1046 19.5 19 19.5H5C3.89543 19.5 3 18.6046 3 17.5V6.5Z" fill="#D6D3C9" stroke-width="1.2" stroke-linejoin="round" stroke="#8C877C"/>
<path d="M3 9C3 8.17157 3.67157 7.5 4.5 7.5H19.5C20.3284 7.5 21 8.17157 21 9V17.5C21 18.6046 20.1046 19.5 19 19.5H5C3.89543 19.5 3 18.6046 3 17.5V9Z" fill="#F5F3EC" fill-opacity="0.83" stroke-width="1.2" stroke-linejoin="round" stroke="#8C877C"/>
</svg>
` },
  folderOpen: { emoji: '📂', svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M3 6.5C3 5.39543 3.89543 4.5 5 4.5H9.17157C9.70201 4.5 10.2107 4.71071 10.5858 5.08579L11.7071 6.20711C11.8946 6.39464 12.149 6.5 12.4142 6.5H18.5C19.6046 6.5 20.5 7.39543 20.5 8.5V18C20.5 18.8284 19.8284 19.5 19 19.5H4.5C3.67157 19.5 3 18.8284 3 18V6.5Z" fill="#D6D3C9" stroke-width="1.2" stroke-linejoin="round" stroke="#8C877C"/>
<path d="M3 19.5008L4.8 11.2008C4.98 10.3808 5.71 9.80078 6.55 9.80078H20.3C21.25 9.80078 21.95 10.6808 21.75 11.6108L20.25 18.4108C20.08 19.1608 19.42 19.5008 18.65 19.5008H3Z" fill="#F5F3EC" fill-opacity="0.83" stroke-width="1.2" stroke-linejoin="round" stroke="#8C877C"/>
</svg>
` },
  class:      { emoji: '🏫', svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M15.5 11C16.8807 11 18 9.88071 18 8.5C18 7.11929 16.8807 6 15.5 6C14.1193 6 13 7.11929 13 8.5C13 9.88071 14.1193 11 15.5 11Z" fill="#CBD5E1" stroke-width="1.2" stroke="#64748B"/>
<path d="M13 17.5C13 15.2909 14.567 13.5 16.5 13.5C18.433 13.5 20 15.2909 20 17.5" fill="#CBD5E1" stroke-width="1.2" stroke-linecap="round" stroke="#64748B"/>
<path d="M9.5 11C11.1569 11 12.5 9.65685 12.5 8C12.5 6.34315 11.1569 5 9.5 5C7.84315 5 6.5 6.34315 6.5 8C6.5 9.65685 7.84315 11 9.5 11Z" fill="#E2E8F0" stroke-width="1.3" stroke="#475569"/>
<path d="M4.5 18.5C4.5 15.7386 6.73858 13.5 9.5 13.5C12.2614 13.5 14.5 15.7386 14.5 18.5" fill="#E2E8F0" stroke-width="1.3" stroke-linecap="round" stroke="#475569"/>
</svg>
` },
  note:       { emoji: '📝', svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M16 3H6C4.89543 3 4 3.89543 4 5V19C4 20.1046 4.89543 21 6 21H16C17.1046 21 18 20.1046 18 19V5C18 3.89543 17.1046 3 16 3Z" fill="white" stroke-width="1.5" stroke="#1E293B"/>
<path d="M7 8.00078L8.3 9.30078L10.8 6.80078" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" stroke="#E04D4A"/>
<path d="M12.5 8H15" stroke-width="1.4" stroke-linecap="round" stroke="#64748B"/>
<path d="M7 12.5008L8.3 13.8008L10.8 11.3008" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" stroke="#E04D4A"/>
<path d="M12.5 12.5H15" stroke-width="1.4" stroke-linecap="round" stroke="#64748B"/>
<path d="M7 17H11.5" stroke-width="1.4" stroke-linecap="round" stroke="#64748B"/>
<path d="M21.4393 11.3032L20.2924 10.5002C19.9305 10.2468 19.4317 10.3348 19.1783 10.6967L14.9338 16.7584C14.6804 17.1203 14.7683 17.6192 15.1303 17.8726L16.2771 18.6756C16.639 18.929 17.1378 18.8411 17.3912 18.4791L21.6357 12.4174C21.8891 12.0555 21.8012 11.5567 21.4393 11.3032Z" fill="#FDE047" stroke-width="1.3" stroke="#1E293B"/>
<path d="M14.4748 17.418L14.2695 20.3262L16.9322 19.1387L14.4748 17.418Z" fill="#1E293B"/>
</svg>
` },
  bookOpen:   { emoji: '📖', svg: '' },
  personal:   { emoji: '📘', svg: '' },
  pin:        { emoji: '📌', svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M9.66797 13.2031L10.7993 14.3345L5.49604 18.9307C5.24855 19.1075 4.895 18.7539 5.07177 18.5064L9.66797 13.2031Z" fill="#E2E8F0" stroke-width="1.2" stroke-linejoin="round" stroke="#1E293B"/>
<path d="M14.4746 4.57636C15.0604 3.99057 16.0101 3.99057 16.5959 4.57636L19.4243 7.40479C20.0101 7.99056 20.0101 8.94032 19.4243 9.52611L18.3637 10.5868C17.9394 11.011 17.303 11.0817 16.7373 10.7989L13.7675 13.0616C14.5453 14.4051 14.4746 15.8901 13.626 16.7386C13.3136 17.051 12.8071 17.051 12.4947 16.7386L7.26208 11.506C6.94966 11.1936 6.94968 10.687 7.26208 10.3746C8.11061 9.52611 9.59554 9.4554 10.939 10.2332L13.2018 7.26337C12.9189 6.69768 12.9896 6.06128 13.4139 5.63702L14.4746 4.57636Z" fill="#F43F5E" stroke-width="1.4" stroke-linejoin="round" stroke="#1E293B"/>
<path d="M15.5352 6.34375L17.6565 8.46507" stroke-width="1.2" stroke-linecap="round" stroke="#FDA4AF"/>
</svg>
` },
  user:       { emoji: '👤', svg: '' },
  users:      { emoji: '👥', svg: '' }
};
