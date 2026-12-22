// 搜尋頁最上面的「今天在看什麼」：各家媒體最新的文章標題。不用 AI，不花額度。
import { guard } from './_ai.js';
import { headlines } from './_news.js';

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  const l = await headlines([], { limit: 28 });
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.status(200).json({ list: l.map(({ n, h, u, at }) => ({ n, h, u, at })) });
}
