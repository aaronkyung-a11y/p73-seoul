/* 게임이 놓인 주소. 어디로 옮겨도 공유 링크와 초대 링크가 그 주소를 따라간다. 클로드 안에서 열렸을 때만 정해 둔 앱 주소를 쓴다 */
export const HOME = 'https://aaronkyung-a11y.github.io/p73-seoul/';
export const emb = !!self.claude?.use || !/^https?:$/.test(location.protocol) || /(^|\.)claude(usercontent)?\.(ai|com)$/.test(location.hostname);
export const SITE = emb ? HOME : new URL('./', location.href.split(/[?#]/)[0]).href;
