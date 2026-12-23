// 把喜好加密。這裡只有公鑰，只能上鎖不能開鎖；開鎖的私鑰只放在每天寫貼文的排程裡，不在這個 repo。
import crypto from 'node:crypto';
import zlib from 'node:zlib';
const PUB = 'MCowBQYDK2VuAyEA-IUeK819BFp2df3pb48xkaGPjYxKI_cDysP65gNJ22U';

export function seal(o) {
  const to = crypto.createPublicKey({ key: Buffer.from(PUB, 'base64url'), format: 'der', type: 'spki' });
  const me = crypto.generateKeyPairSync('x25519'), epk = me.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32);
  const k = Buffer.from(crypto.hkdfSync('sha256', crypto.diffieHellman({ privateKey: me.privateKey, publicKey: to }), epk, 'creads-taste-2', 44)); // 每次的鑰匙都是新的，iv 一起導出來就好
  const c = crypto.createCipheriv('aes-256-gcm', k.subarray(0, 32), k.subarray(32));
  const body = Buffer.concat([c.update(zlib.deflateRawSync(JSON.stringify(o), { level: 9 })), c.final()]);
  return Buffer.concat([epk, c.getAuthTag(), body]).toString('base64url');
}
// 排程是把這串文字抄下來再解開，所以切成短短的幾行，每行附檢查碼：哪一行抄錯一看就知道，只要重讀那一行
export const check = (n, x) => crypto.createHash('sha256').update(n + x).digest('base64url').slice(0, 5);
export function lines(s, only) {
  const l = s.match(/.{1,72}/g) || [], two = (n) => String(n).padStart(2, '0');
  return l.map((x, i) => [i + 1, `${two(i + 1)}/${two(l.length)} ${x} ${check(i + 1, x)}`]).filter(([n]) => !only || only.includes(n)).map((x) => x[1]).join('\n') + '\n';
}
