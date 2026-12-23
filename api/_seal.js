// 把喜好加密。這裡只有公鑰，只能上鎖不能開鎖；開鎖的私鑰只放在每天寫貼文的排程裡，不在這個 repo。
import crypto from 'node:crypto';
import zlib from 'node:zlib';
const PUB = 'MCowBQYDK2VuAyEA-IUeK819BFp2df3pb48xkaGPjYxKI_cDysP65gNJ22U';

export function seal(o) {
  const to = crypto.createPublicKey({ key: Buffer.from(PUB, 'base64url'), format: 'der', type: 'spki' });
  const me = crypto.generateKeyPairSync('x25519'), epk = me.publicKey.export({ type: 'spki', format: 'der' });
  const key = Buffer.from(crypto.hkdfSync('sha256', crypto.diffieHellman({ privateKey: me.privateKey, publicKey: to }), epk, 'creads-taste', 32));
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(zlib.deflateRawSync(JSON.stringify(o))), c.final()]);
  return 'TASTE1.' + Buffer.concat([epk, iv, c.getAuthTag(), body]).toString('base64url') + '.END';
}
