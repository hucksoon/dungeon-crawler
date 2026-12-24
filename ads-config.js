// 광고 설정
//
// 구글 AdSense H5 게임 광고(보상형, Ad Placement API)를 써요 (dc#118부터).
//   - client: AdSense 게시자 ID (ca-pub-로 시작). apacimtest.com/ads.txt · game.apacimtest.com/ads.txt와 같음
//   - test: true면 구글의 테스트 광고 (수익 없음). 실제 사이트에서 잠깐 확인할 때는 주소 뒤에 ?adtest=1
// 구글이 보여 줄 광고가 없다고 하면 5초 안내 화면으로 대신하고 보상은 그대로 줘요.
// 광고 차단으로 보이면(스크립트를 못 불러옴 · 구글이 아무 답도 없음) 보상이 없어요 (dc#183, H5 게임 광고 승인 뒤).
//   예전 테스트 광고(안내 화면만)로 돌리려면: window.ADS = { provider: "test" };
// 광고 상품·정책: 보상형 광고는 H5 게임 광고(Ad Placement API)로만 써야 해요. 일반 배너를 "보면 보상"으로 쓰면 정책 위반이에요.
window.ADS = { provider: "h5", client: "ca-pub-6503525638904411", test: false };
