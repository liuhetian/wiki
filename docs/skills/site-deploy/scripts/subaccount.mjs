// 建一个只开编程访问的 CAM 子账号，只给一个桶里一段路径的权限，密钥追加到当前目录的 .env，不打印
// 用法：node scripts/subaccount.mjs <子账号名> <桶名> <地域> <范围> <ro|rw|sync> <变量前缀>
//   范围是桶内路径：* 是整桶，lfs/myproject/* 是一个前缀
//   ro   只读：GetObject、HeadObject
//   rw   读写不删：再加 PutObject 和分块上传
//   sync 读写删列：镜像同步用，范围写 *
//   密钥写成 <变量前缀>_SECRET_ID、<变量前缀>_SECRET_KEY
// 主账号密钥 TENCENTCLOUD_SECRET_ID / TENCENTCLOUD_SECRET_KEY 只在本机用。子账号已存在时报错：密钥只在创建时给一次
import { appendFileSync, chmodSync } from 'node:fs';
import { tc3 } from './tencentcloud.mjs';

async function cam(action, body) {
  const r = await tc3('cam', '2019-01-16', action, body);
  if (r.Error) throw new Error(`cam.${action}：${r.Error.Code} ${r.Error.Message}`);
  return r;
}

const READ = ['name/cos:GetObject', 'name/cos:HeadObject'];
const WRITE = ['name/cos:PutObject', 'name/cos:InitiateMultipartUpload', 'name/cos:UploadPart', 'name/cos:CompleteMultipartUpload', 'name/cos:ListParts', 'name/cos:AbortMultipartUpload'];
const ACTIONS = { ro: READ, rw: [...READ, ...WRITE], sync: [...READ, ...WRITE, 'name/cos:DeleteObject', 'name/cos:GetBucket'] };

const [name, bucket, region, scope, mode, prefix] = process.argv.slice(2);
if (!prefix || !ACTIONS[mode]) throw new Error('用法：node scripts/subaccount.mjs <子账号名> <桶名> <地域> <范围> <ro|rw|sync> <变量前缀>');
const base = `qcs::cos:${region}:uid/${bucket.slice(bucket.lastIndexOf('-') + 1)}:${bucket}/`;

const user = await cam('AddUser', { Name: name, Remark: `${bucket}/${scope} ${mode}`, ConsoleLogin: 0, UseApi: 1 });
const doc = {
  version: '2.0',
  // 列对象（GetBucket）的资源是桶本身，所以 sync 多带一条 base
  statement: [{ effect: 'allow', action: ACTIONS[mode], resource: mode === 'sync' ? [base, base + scope] : [base + scope] }],
};
const policy = await cam('CreatePolicy', { PolicyName: `${name}-${mode}`, PolicyDocument: JSON.stringify(doc), Description: `${bucket}/${scope} ${mode}` });
await cam('AttachUserPolicy', { PolicyId: policy.PolicyId, AttachUin: user.Uin });

appendFileSync('.env', `\n${prefix}_SECRET_ID=${user.SecretId}\n${prefix}_SECRET_KEY=${user.SecretKey}\n`);
chmodSync('.env', 0o600);
console.log(`子账号 ${name} 已建，策略 ${name}-${mode}：${bucket}/${scope}；密钥写进 .env 的 ${prefix}_SECRET_ID、${prefix}_SECRET_KEY`);
