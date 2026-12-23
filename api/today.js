// 搜尋頁最上面的「今天在看什麼」：各家媒體最新的文章標題。不用 AI，不花額度。
import { guard } from './_ai.js';
import { headlines } from './_news.js';

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  // 今天的新聞在前，後面接值得慢慢看的
  const now = await headlines([], { limit: 18, hours: 20 }), l = [...now, ...(await headlines([], { limit: 28 })).filter((x) => !now.some((y) => y.u === x.u))].slice(0, 32);
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.status(200).json({ list: l.map(({ n, h, u, at }) => ({ n, h, u, at })) });
}
