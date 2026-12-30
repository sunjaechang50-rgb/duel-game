// 끝난 뒤 친구에게 붙여 넣을 글. 정답은 넣지 않는다. 색은 우리 게임 색(파랑, 주황)이다.
const BOX = ['⬜', '🟧', '🟦'];
export function shareText({ title, hard, result, rows, seconds, coins, url }) {
  const time = seconds >= 0 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : '';
  return [
    `Cloudywordy ${title}${hard ? ' · 하드 모드' : ''}`, result, ...rows.map((r) => r.marks.map((m) => BOX[m]).join('')),
    [time && `걸린 시간 ${time}`, coins ? `위스프 +${coins}` : ''].filter(Boolean).join(' · '), url,
  ].filter(Boolean).join('\n');
}
