import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
const DEFAULT_LOOKUP_TIMEOUT_MS = 5_000;
const IPV4_PRIVATE_RANGES = [
    [ipv4ToNumber('0.0.0.0'), 8],
    [ipv4ToNumber('10.0.0.0'), 8],
    [ipv4ToNumber('100.64.0.0'), 10],
    [ipv4ToNumber('127.0.0.0'), 8],
    [ipv4ToNumber('169.254.0.0'), 16],
    [ipv4ToNumber('172.16.0.0'), 12],
    [ipv4ToNumber('192.0.0.0'), 24],
    [ipv4ToNumber('192.0.2.0'), 24],
    [ipv4ToNumber('192.168.0.0'), 16],
    // 注意：198.18.0.0/15（RFC 2544 benchmark 段）已从黑名单移除。
    // 本地代理（Clash 等）的 fake-ip 模式默认把域名映射到该段（默认池 198.18.0.0/16），
    // 拦截它会导致开 VPN/TUN 的用户访问任意合法公网域名时被误判私网而拒绝（webFetch 全军覆没）。
    // 现实中无真实公网服务使用该 benchmark 段，移除后对真内网/metadata 段的防护不受影响。
    [ipv4ToNumber('198.51.100.0'), 24],
    [ipv4ToNumber('203.0.113.0'), 24],
    [ipv4ToNumber('224.0.0.0'), 4],
    [ipv4ToNumber('240.0.0.0'), 4],
];
const IPV6_BLOCKED_RANGES = [
    ['::', 128],
    ['::1', 128],
    ['::ffff:0:0', 96],
    ['64:ff9b::', 96],
    ['64:ff9b:1::', 48],
    ['100::', 64],
    ['2001::', 23],
    ['2001:db8::', 32],
    ['2002::', 16],
    ['fc00::', 7],
    ['fe80::', 10],
    ['ff00::', 8],
];
/** 判断一个 IP 字面量是否属于私有/环回/链路本地/保留范围（SSRF 防护核心） */
export function isPrivateIp(ip) {
    const normalizedIp = normalizeIpLiteral(ip);
    const version = isIP(normalizedIp);
    if (version === 4) {
        const value = ipv4ToNumber(normalizedIp);
        if (!Number.isFinite(value))
            return true;
        return IPV4_PRIVATE_RANGES.some(([base, bits]) => ipv4InCidr(value, base, bits));
    }
    if (version === 6) {
        const value = ipv6ToBigInt(normalizedIp);
        if (value === null)
            return true;
        return IPV6_BLOCKED_RANGES.some(([base, bits]) => ipv6InCidr(value, base, bits));
    }
    return true; // 非合法 IP → 视为不安全
}
/**
 * 是否为 Clash/Mihomo fake-ip v4 地址（198.18.0.0/16）。
 * getaddrinfo 返回该段地址 ⇒ DNS 被 fake-ip 代理接管（TUN 模式），此时伴随返回的
 * 已知 fake-ip v6 池中的伴随记录只用于代理映射，不作为连接目标。
 */
export function isFakeIpV4(ip) {
    const normalized = normalizeIpLiteral(ip);
    if (isIP(normalized) !== 4)
        return false;
    const value = ipv4ToNumber(normalized);
    return Number.isFinite(value) && ipv4InCidr(value, ipv4ToNumber('198.18.0.0'), 16);
}
/** 仅在同时出现 fake-IP v4 时过滤的合成 IPv6：ULA 与 Mihomo 的 2001:2::/64 池。 */
function isSyntheticFakeIpV6(ip) {
    const normalized = normalizeIpLiteral(ip);
    if (isIP(normalized) !== 6)
        return false;
    const value = ipv6ToBigInt(normalized);
    return value !== null && (ipv6InCidr(value, 'fc00::', 7) || ipv6InCidr(value, '2001:2::', 64));
}
/**
 * 校验 URL 是否可安全抓取：仅 http/https，且主机解析到的所有地址均为公网。
 * @param lookupFn 可注入用于测试；默认使用 node:dns 的 lookup
 */
export async function assertPublicUrl(url, lookupFn = lookup, options = {}) {
    let parsed;
    try {
        parsed = new URL(url);
    }
    catch {
        return false;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
        return false;
    const host = normalizeHostname(parsed.hostname);
    if (isIP(host))
        return !isPrivateIp(host);
    const lowered = host.toLowerCase();
    if (lowered === 'localhost' || lowered.endsWith('.localhost') ||
        lowered.endsWith('.local') || lowered === '0.0.0.0')
        return false;
    try {
        const publicLookup = createPublicLookup(lookupFn, options);
        await publicLookup(host, { all: true });
        return true;
    }
    catch {
        return false;
    }
}
export function createPublicLookup(lookupFn = lookup, options = {}) {
    const cache = new Map();
    return async (hostname, _opts) => {
        const host = normalizeHostname(hostname);
        const literalVersion = isIP(host);
        if (literalVersion) {
            if (isPrivateIp(host))
                throw new Error(`Unsafe IP address: ${host}`);
            return [{ address: host, family: literalVersion }];
        }
        const lowered = host.toLowerCase();
        if (lowered === 'localhost' || lowered.endsWith('.localhost') ||
            lowered.endsWith('.local') || lowered === '0.0.0.0') {
            throw new Error(`Unsafe hostname: ${host}`);
        }
        const cached = cache.get(lowered);
        if (cached)
            return cached;
        const records = await lookupWithTimeout(lookupFn, host, options.lookupTimeoutMs ?? DEFAULT_LOOKUP_TIMEOUT_MS);
        if (!records || records.length === 0)
            throw new Error(`No DNS records for ${host}`);
        // Retain fake-IP IPv4 compatibility, but never connect to accompanying private IPv6.
        const fakeIpMode = records.some(r => isFakeIpV4(r.address));
        const candidates = fakeIpMode ? records.filter(r => !isSyntheticFakeIpV6(r.address)) : records;
        const offenders = candidates.filter(r => isPrivateIp(r.address));
        if (offenders.length > 0) {
            throw new Error(`Unsafe DNS record for ${host}`);
        }
        if (!candidates.length)
            throw new Error(`No public DNS records for ${host}`);
        cache.set(lowered, candidates);
        return candidates;
    };
}
export async function createPublicLookupForUrl(url, lookupFn = lookup, options = {}) {
    let parsed;
    try {
        parsed = new URL(url);
    }
    catch {
        return null;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
        return null;
    const publicLookup = createPublicLookup(lookupFn, options);
    try {
        await publicLookup(parsed.hostname, { all: true });
        return publicLookup;
    }
    catch {
        return null;
    }
}
async function lookupWithTimeout(lookupFn, hostname, timeoutMs) {
    let timer;
    try {
        return await Promise.race([
            lookupFn(hostname, { all: true }),
            new Promise((_resolve, reject) => {
                timer = setTimeout(() => reject(new Error('DNS lookup timed out')), timeoutMs);
            }),
        ]);
    }
    finally {
        if (timer)
            clearTimeout(timer);
    }
}
function normalizeHostname(hostname) {
    return normalizeIpLiteral(hostname).toLowerCase();
}
function normalizeIpLiteral(ip) {
    const trimmed = ip.trim();
    const unbracketed = trimmed.startsWith('[') && trimmed.endsWith(']')
        ? trimmed.slice(1, -1)
        : trimmed;
    const zoneIndex = unbracketed.indexOf('%');
    return zoneIndex >= 0 ? unbracketed.slice(0, zoneIndex) : unbracketed;
}
function ipv4ToNumber(ip) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255))
        return Number.NaN;
    return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}
function ipv4InCidr(value, base, bits) {
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (value & mask) === (base & mask);
}
function ipv6ToBigInt(ip) {
    let normalized = normalizeIpLiteral(ip).toLowerCase();
    const dottedIpv4 = normalized.match(/(.+:)(\d+\.\d+\.\d+\.\d+)$/);
    if (dottedIpv4) {
        const ipv4 = ipv4ToNumber(dottedIpv4[2]);
        if (!Number.isFinite(ipv4))
            return null;
        const high = ((ipv4 >>> 16) & 0xffff).toString(16);
        const low = (ipv4 & 0xffff).toString(16);
        normalized = `${dottedIpv4[1]}${high}:${low}`;
    }
    const halves = normalized.split('::');
    if (halves.length > 2)
        return null;
    const left = halves[0] ? halves[0].split(':') : [];
    const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
    const fillCount = halves.length === 2 ? 8 - left.length - right.length : 0;
    if (fillCount < 0)
        return null;
    const hextets = halves.length === 2
        ? [...left, ...Array(fillCount).fill('0'), ...right]
        : left;
    if (hextets.length !== 8)
        return null;
    let value = 0n;
    for (const part of hextets) {
        if (!/^[0-9a-f]{1,4}$/.test(part))
            return null;
        value = (value << 16n) + BigInt(parseInt(part, 16));
    }
    return value;
}
function ipv6InCidr(value, baseIp, bits) {
    const base = ipv6ToBigInt(baseIp);
    if (base === null)
        return false;
    const shift = BigInt(128 - bits);
    return (value >> shift) === (base >> shift);
}
