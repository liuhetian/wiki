// COS XML API 的请求签名和最小调用；直接运行时生成限时分享地址
// 用法：node scripts/cos.mjs presign <桶名> <地域> <对象路径> [有效秒数，默认 3600]
//   密钥读 READER_SECRET_ID / READER_SECRET_KEY（只读子账号），只打印地址
import { createHash, createHmac } from 'node:crypto';
import { fileURLToPath } from 'node:url';

// COS 要的 URL 编码：比 encodeURIComponent 多转 ! ' ( ) *
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const hmac = (k, s) => createHmac('sha1', k).update(s).digest('hex');
const path = (key) => '/' + key.split('/').map(encodeURIComponent).join('/');

/** 返回 { auth, query }：auth 放 Authorization 头，或拼在地址后面当预签名；query 是参与签名的查询串 */
export function sign({ secretId, secretKey }, method, key, query = {}, expires = 600) {
  const start = Math.floor(Date.now() / 1000) - 60;
  const keyTime = `${start};${start + 60 + expires}`;
  const pairs = Object.entries(query)
    .map(([k, v]) => ({ lower: enc(k).toLowerCase(), key: enc(k), value: enc(v) }))
    .sort((a, b) => (a.lower < b.lower ? -1 : a.lower > b.lower ? 1 : 0));
  // 签名用路径原文，请求地址用编码后的
  const httpString = `${method.toLowerCase()}\n/${key}\n${pairs.map((p) => `${p.lower}=${p.value}`).join('&')}\n\n`;
  const signature = hmac(hmac(secretKey, keyTime), `sha1\n${keyTime}\n${createHash('sha1').update(httpString).digest('hex')}\n`);
  const auth = [
    'q-sign-algorithm=sha1', `q-ak=${secretId}`, `q-sign-time=${keyTime}`, `q-key-time=${keyTime}`,
    'q-header-list=', `q-url-param-list=${pairs.map((p) => p.lower).join(';')}`, `q-signature=${signature}`,
  ].join('&');
  return { auth, query: pairs.map((p) => `${p.key}=${p.value}`).join('&') };
}

/** 带签名的请求；host 是 <桶名>.cos.<地域>.myqcloud.com，key 为空串时操作桶本身。返回 Response，状态码由调用方看 */
export async function cos(cred, host, method, key, query = {}, init = {}) {
  const s = sign(cred, method, key, query);
  return fetch(`https://${host}${path(key)}${s.query ? '?' + s.query : ''}`, { ...init, method, headers: { ...init.headers, Authorization: s.auth } });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, bucket, region, key, seconds = '3600'] = process.argv.slice(2);
  if (cmd !== 'presign' || !key) throw new Error('用法：node scripts/cos.mjs presign <桶名> <地域> <对象路径> [有效秒数]');
  const secretId = process.env.READER_SECRET_ID;
  const secretKey = process.env.READER_SECRET_KEY;
  if (!secretId || !secretKey) throw new Error('缺 READER_SECRET_ID / READER_SECRET_KEY（只读子账号）');
  console.log(`https://${bucket}.cos.${region}.myqcloud.com${path(key)}?${sign({ secretId, secretKey }, 'GET', key, {}, Number(seconds)).auth}`);
}
