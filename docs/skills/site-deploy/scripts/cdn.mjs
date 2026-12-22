// 公开站：私有 COS 桶前面接腾讯云 CDN。主账号密钥 TENCENTCLOUD_SECRET_ID / TENCENTCLOUD_SECRET_KEY 只在本机用
// 用法：
//   node scripts/cdn.mjs add <桶名> <地域> <域名> [授权范围…]   建私有桶（没有才建）→ 桶策略授权 CDN 只读 → 接入域名、开私有桶回源 → 归属校验 → CNAME → 等上线
//       授权范围是桶内路径，默认 *（整桶）；只想放开一部分就列出来，比如 index.html 'video/*'
//   node scripts/cdn.mjs cap <域名> <MB> [60|1440]               累计用量封顶：每 60 分钟或每 1440 分钟超过这么多 MB 就停用域名，过一个周期自动解封
//   node scripts/cdn.mjs cert <域名> <证书链文件> <私钥文件>      把证书推给域名，开 HTTPS 和 HTTP 跳转
//   node scripts/cdn.mjs purge <域名>                            部署后清全站缓存
// add 可重跑：做过的步骤会跳过。域名的 DNS 要在本账号的 DNSPod 里
import { readFileSync } from 'node:fs';
import { cos } from './cos.mjs';
import { credentials, sleep, tc3 } from './tencentcloud.mjs';

async function api(service, version, action, body = {}) {
  const r = await tc3(service, version, action, body);
  if (r.Error) throw new Error(`${service}.${action}：${r.Error.Code} ${r.Error.Message}`);
  return r;
}
const cdn = (action, body) => api('cdn', '2018-06-06', action, body);
const dnspod = (action, body) => api('dnspod', '2021-03-23', action, body);
const config = async (domain) => (await cdn('DescribeDomainsConfig', { Filters: [{ Name: 'domain', Value: [domain] }] })).Domains?.[0];
const split = (domain) => { const p = domain.split('.'); return { zone: p.slice(-2).join('.'), sub: p.slice(0, -2).join('.') }; };

async function ensureRecord(zone, sub, type, value) {
  const list = await tc3('dnspod', '2021-03-23', 'DescribeRecordList', { Domain: zone, Subdomain: sub, RecordType: type });
  if ((list.RecordList || []).some((r) => r.Value.replace(/\.$/, '') === value.replace(/\.$/, ''))) return;
  await dnspod('CreateRecord', { Domain: zone, SubDomain: sub, RecordType: type, RecordLine: '默认', Value: value, TTL: 600 });
  console.log(`  DNS 加 ${type} ${sub}.${zone}`);
}

async function add(bucket, region, domain, scopes) {
  const cred = credentials();
  const host = `${bucket}.cos.${region}.myqcloud.com`;
  const appid = bucket.slice(bucket.lastIndexOf('-') + 1);
  const { OwnerUin } = await api('cam', '2019-01-16', 'GetUserAppId');

  const head = await cos(cred, host, 'HEAD', '');
  if (head.status === 404) {
    const r = await cos(cred, host, 'PUT', '');
    if (!r.ok) throw new Error(`建桶 ${bucket}：${r.status} ${(await r.text()).slice(0, 200)}`);
    console.log(`1. 建私有桶 ${bucket}`);
  } else if (head.ok) console.log(`1. 桶 ${bucket} 已在`);
  else throw new Error(`桶 ${bucket}：${head.status}`);

  // 桶策略是整份覆盖写的：留住别的语句，只换掉给 CDN 的那一条
  const principal = `qcs::cam::uin/${OwnerUin}:service/cdn`;
  const old = await cos(cred, host, 'GET', '', { policy: '' });
  const policy = old.ok ? await old.json() : { version: '2.0', Statement: [] };
  policy.Statement = (policy.Statement || []).filter((s) => !(s.Principal?.qcs || []).includes(principal));
  policy.Statement.push({
    Effect: 'allow',
    Principal: { qcs: [principal] },
    Action: ['name/cos:GetObject', 'name/cos:HeadObject', 'name/cos:OptionsObject'],
    Resource: scopes.map((s) => `qcs::cos:${region}:uid/${appid}:${bucket}/${s}`),
  });
  const put = await cos(cred, host, 'PUT', '', { policy: '' }, { body: JSON.stringify(policy), headers: { 'Content-Type': 'application/json' } });
  if (!put.ok) throw new Error(`写桶策略：${put.status} ${(await put.text()).slice(0, 200)}`);
  console.log(`2. 桶策略授权 CDN 只读：${scopes.join('、')}`);

  const { zone, sub } = split(domain);
  if (!(await config(domain))) {
    const body = {
      Domain: domain, ServiceType: 'web', Area: 'mainland', ProjectId: 0,
      Origin: { Origins: [host], OriginType: 'cos', ServerName: host, CosPrivateAccess: 'on', OriginPullProtocol: 'https' },
    };
    let r = await tc3('cdn', '2018-06-06', 'AddCdnDomain', body);
    if (r.Error?.Code === 'ResourceNotFound.CdnUserNotExists') throw new Error('账号还没开通 CDN，请用户去控制台开通，计费方式选按流量');
    if (r.Error?.Code === 'UnauthorizedOperation.CdnDomainRecordNotVerified') {
      // 主域名第一次接入要过归属校验：加一条 TXT，轮询到通过
      const v = await cdn('CreateVerifyRecord', { Domain: domain });
      await ensureRecord(zone, v.SubDomain, v.RecordType, v.Record);
      for (let i = 0; i < 20; i++) {
        await sleep(15000);
        const ok = await tc3('cdn', '2018-06-06', 'VerifyDomainRecord', { Domain: domain });
        if (String(ok.Result) === 'true') break;
      }
      r = await tc3('cdn', '2018-06-06', 'AddCdnDomain', body);
    }
    if (r.Error) throw new Error(`AddCdnDomain：${r.Error.Code} ${r.Error.Message}`);
    console.log(`3. 提交接入 ${domain}，私有桶回源已开`);
  } else console.log(`3. 域名 ${domain} 已接入`);

  await ensureRecord(zone, sub, 'CNAME', (await config(domain)).Cname);
  console.log('4. CNAME 就位，等域名上线（约 5 分钟）');
  for (let i = 0; i < 60; i++) {
    if ((await config(domain)).Status === 'online') return console.log(`5. ${domain} 已上线`);
    await sleep(15000);
  }
  throw new Error('等了 15 分钟还没上线，稍后重跑');
}

async function cap(domain, mb, cycle = '1440') {
  const minutes = Number(cycle);
  if (![60, 1440].includes(minutes)) throw new Error('周期只能是 60 或 1440（分钟）');
  await cdn('UpdateDomainConfig', {
    Domain: domain,
    BandwidthAlert: {
      Switch: 'off',
      StatisticItems: [{
        Type: 'total', Cycle: minutes, Metric: 'flux', BpsThreshold: Number(mb) * 1024 * 1024,
        CounterMeasure: 'RETURN_404', UnBlockTime: minutes, Switch: 'on', AlertSwitch: 'off',
      }],
    },
  });
  console.log(`封顶已配：每 ${minutes} 分钟累计超过 ${mb} MB 就停用 ${domain}，${minutes} 分钟后自动解封`);
}

async function cert(domain, chainFile, keyFile) {
  await cdn('UpdateDomainConfig', {
    Domain: domain,
    Https: { Switch: 'on', Http2: 'on', CertInfo: { Certificate: readFileSync(chainFile, 'utf8'), PrivateKey: readFileSync(keyFile, 'utf8') } },
    ForceRedirect: { Switch: 'on', RedirectType: 'https', RedirectStatusCode: 301 },
  });
  console.log(`证书已推给 ${domain}，HTTP 跳 HTTPS 已开`);
}

async function purge(domain) {
  await cdn('PurgePathCache', { Paths: [`https://${domain}/`, `http://${domain}/`], FlushType: 'flush' });
  console.log(`已提交清缓存：${domain}`);
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'add' && args.length >= 3) await add(args[0], args[1], args[2], args.length > 3 ? args.slice(3) : ['*']);
else if (cmd === 'cap' && args.length >= 2) await cap(...args);
else if (cmd === 'cert' && args.length === 3) await cert(...args);
else if (cmd === 'purge' && args.length === 1) await purge(args[0]);
else throw new Error('用法见本文件开头的注释');
