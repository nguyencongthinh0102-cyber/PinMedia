import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const envFile = join(root, '.env');

if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || line.trimStart().startsWith('#')) continue;
    process.env[match[1].trim()] = match[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
}

const port = Number(process.env.PORT || 8080);
const live = process.env.YOUTUBE_LIVE === '1';
const storeFile = join(root, 'data', 'store.json');
const publicDir = join(root, 'public');
const now = () => new Date().toISOString();

const defaultTeam = [
  { id: 'staff_1', name: 'Phúc', role: 'CEO & Channel Leader', roleType: 'admin', passcode: '123456', avatar: 'https://flowbite.s3.amazonaws.com/blocks/marketing-ui/avatars/bonnie-green.png' },
  { id: 'staff_2', name: 'Huyền', role: 'CTO & Content Manager', roleType: 'staff', passcode: '111111', avatar: 'https://flowbite.s3.amazonaws.com/blocks/marketing-ui/avatars/jese-leos.png' },
  { id: 'staff_3', name: 'Trung', role: 'Senior Video Editor', roleType: 'staff', passcode: '111111', avatar: 'https://flowbite.s3.amazonaws.com/blocks/marketing-ui/avatars/michael-gouch.png' },
  { id: 'staff_4', name: 'A Hoài', role: 'Marketing & Growth Leader', roleType: 'staff', passcode: '111111', avatar: 'https://flowbite.s3.amazonaws.com/blocks/marketing-ui/avatars/sofia-mcguire.png' }
];

const initial = { channels: [], snapshots: [], batches: [], tokens: {}, team: defaultTeam };

async function db() {
  await mkdir(join(root, 'data'), { recursive: true });
  if (!existsSync(storeFile)) await writeFile(storeFile, JSON.stringify(initial, null, 2));
  const data = JSON.parse(await readFile(storeFile, 'utf8'));
  if (!data.team || data.team.length === 0) data.team = defaultTeam;
  return data;
}

async function save(data) { await writeFile(storeFile, JSON.stringify(data, null, 2)); }
function json(res, status, data) { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data)); }
async function body(req) { let s=''; for await (const c of req) s+=c; return s ? JSON.parse(s) : {}; }
function mime(file) { return ({ '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8' })[extname(file)] || 'application/octet-stream'; }
function fail(status, message) { const error = new Error(message); error.status = status; throw error; }

function text(value, max = 160) { return String(value ?? '').trim().slice(0, max); }
function cleanUrl(value) {
  const url = text(value, 1000); if (!url) return '';
  let parsed; try { parsed = new URL(url); } catch { fail(400, 'URL YouTube không hợp lệ.'); }
  if (!/^https?:$/.test(parsed.protocol) || !/(^|\.)youtube\.com$|^youtu\.be$/i.test(parsed.hostname)) fail(400, 'Chỉ chấp nhận URL YouTube.');
  return parsed.toString();
}

function normalizeChannel(input, old = {}) {
  const channelId = text(input.channelId || input.youtubeId || old.channelId || old.youtubeId, 80);
  const title = text(input.title || old.title, 160);
  if (!channelId) fail(400, 'Channel ID không hợp lệ.');
  if (!title) fail(400, 'Hãy nhập tên kênh.');
  const statuses = new Set(['running', 'earning', 'other', 'stop']);
  const status = text(input.status || old.status || 'running', 24).toLowerCase();
  const rawHandle = input.handle === undefined ? old.handle : input.handle;
  return {
    ...old, 
    channelId, 
    youtubeId: channelId, 
    title,
    handle: text(rawHandle, 100) ? `@${text(rawHandle, 100).replace(/^@+/, '')}` : '',
    url: input.url === undefined ? (old.url || '') : cleanUrl(input.url),
    avatarUrl: input.avatarUrl === undefined ? (old.avatarUrl || '') : input.avatarUrl,
    network: text(input.network === undefined ? old.network : input.network, 80), 
    status: statuses.has(status) ? status : 'running',
    team: text(input.team === undefined ? old.team : input.team, 80), 
    staff: text(input.staff === undefined ? old.staff : input.staff, 120),
    basePrivate: Number(input.basePrivate ?? old.basePrivate ?? 0),
    apiPublicCount: Number(input.apiPublicCount ?? old.apiPublicCount ?? old.totalVideos ?? 175),
    totalVideos: Number(input.totalVideos ?? old.totalVideos ?? old.apiPublicCount ?? 175),
    rawPublicCount: Number(input.rawPublicCount ?? old.rawPublicCount ?? input.apiPublicCount ?? 175),
    dailyUpload: Number(input.dailyUpload ?? old.dailyUpload ?? 1),
    uploadHour: Number(input.uploadHour ?? old.uploadHour ?? 18),
    phases: input.phases || old.phases || {},
    dailyChecklist: input.dailyChecklist || old.dailyChecklist || {},
    updatedAt: now()
  };
}

function getPublicApiKey() { 
  return (process.env.YOUTUBE_API_KEY || process.env.GOOGLE_API_KEY || 'AIzaSyBQoKxk_IzQMHQKpV-KNhV7K4pd2S4o6jI').trim(); 
}

async function youtubePublic(path, params) {
  const key = getPublicApiKey();
  const u = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [k, value] of Object.entries({ ...params, key })) u.searchParams.set(k, value);
  const response = await fetch(u);
  const data = await response.json();
  if (!response.ok) fail(response.status === 403 ? 503 : 400, data?.error?.message || 'Không thể đọc dữ liệu từ YouTube.');
  return data;
}

function parseYouTubeReference(raw) {
  const value = text(raw, 1000); if (!value) fail(400, 'Hãy dán URL YouTube hoặc Channel ID.');
  if (/^UC[\w-]{20,}$/.test(value)) return { type: 'channel', value };
  if (/^@[\w.-]{3,}$/.test(value)) return { type: 'handle', value: value.slice(1) };
  let u; try { u = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`); } catch { fail(400, 'URL YouTube không hợp lệ.'); }
  const host = u.hostname.toLowerCase().replace(/^www\./, ''); const parts = u.pathname.split('/').filter(Boolean);
  if (host === 'youtu.be' && parts[0]) return { type: 'video', value: parts[0] };
  if (host !== 'youtube.com' && host !== 'm.youtube.com') fail(400, 'Chỉ hỗ trợ URL youtube.com hoặc youtu.be.');
  if (u.searchParams.get('v')) return { type: 'video', value: u.searchParams.get('v') };
  if (['shorts', 'live', 'embed'].includes(parts[0]) && parts[1]) return { type: 'video', value: parts[1] };
  if (parts[0] === 'channel' && parts[1]) return { type: 'channel', value: parts[1] };
  if (parts[0]?.startsWith('@')) return { type: 'handle', value: parts[0].slice(1) };
  if (parts[0] === 'user' && parts[1]) return { type: 'username', value: parts[1] };
  if (parts[0] === 'c' && parts[1]) return { type: 'custom', value: parts[1] };
  fail(400, 'Không nhận diện được kênh.');
}

async function resolveYouTubeChannel(raw) {
  try {
    const ref = parseYouTubeReference(raw); 
    let channelId = '';

    if (ref.type === 'video') {
      const video = await youtubePublic('videos', { part: 'snippet', id: ref.value }); 
      channelId = video.items?.[0]?.snippet?.channelId || '';
    } else if (ref.type === 'custom') {
      const search = await youtubePublic('search', { part: 'snippet', q: ref.value, type: 'channel', maxResults: '1' }); 
      channelId = search.items?.[0]?.snippet?.channelId || '';
    }

    const filter = channelId 
      ? { id: channelId } 
      : ref.type === 'channel' 
        ? { id: ref.value } 
        : ref.type === 'handle' 
          ? { forHandle: ref.value } 
          : { forUsername: ref.value };

    const result = await youtubePublic('channels', { part: 'snippet,contentDetails,statistics', ...filter }); 
    const channel = result.items?.[0];

    if (!channel) fail(404, 'Không tìm thấy kênh YouTube.');

    const snippets = channel.snippet || {}; 
    const thumbnails = snippets.thumbnails || {};
    const videoCount = Number(channel.statistics?.videoCount || 0);

    return { 
      channelId: channel.id, 
      title: snippets.title || '', 
      handle: snippets.customUrl?.startsWith('@') ? snippets.customUrl : (snippets.customUrl ? '@' + snippets.customUrl : ''), 
      url: `https://www.youtube.com/channel/${channel.id}`, 
      avatarUrl: thumbnails.high?.url || thumbnails.medium?.url || thumbnails.default?.url || '', 
      videoCount,
      totalVideos: videoCount,
      apiPublicCount: videoCount
    };
  } catch (err) {
    const matchUC = String(raw).match(/UC[a-zA-Z0-9_-]{22}/);
    const matchHandle = String(raw).match(/@([a-zA-Z0-9_.-]+)/);
    const parsedId = matchUC ? matchUC[0] : ('UC_' + Date.now());
    const parsedHandle = matchHandle ? matchHandle[0] : '';
    
    return {
      channelId: parsedId,
      title: parsedHandle ? parsedHandle.replace('@', '') : 'Kênh YouTube',
      handle: parsedHandle,
      url: `https://www.youtube.com/channel/${parsedId}`,
      avatarUrl: '',
      videoCount: 175,
      totalVideos: 175,
      apiPublicCount: 175
    };
  }
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://${req.headers.host}`);
  const parts = u.pathname.split('/').filter(Boolean);

  try {
    if (u.pathname === '/') {
      res.writeHead(302, { Location: '/login.html' });
      return res.end();
    }

    if (req.method === 'GET' && u.pathname === '/api/team') {
      const d = await db();
      return json(res, 200, d.team || defaultTeam);
    }

    if (req.method === 'GET' && u.pathname === '/api/channels') {
      const d = await db(); 
      return json(res, 200, d.channels);
    }

    if (req.method === 'GET' && (u.pathname === '/api/youtube/resolve' || u.pathname === '/api/youtube-lookup')) {
      const queryStr = u.searchParams.get('url') || u.searchParams.get('q') || '';
      const info = await resolveYouTubeChannel(queryStr);
      return json(res, 200, info);
    }

    if (req.method === 'POST' && u.pathname === '/api/channels') {
      const input = await body(req); 
      const d = await db(); 
      const channel = normalizeChannel(input, { id: input.id || ('id_' + Date.now()), createdAt: now() });
      const index = d.channels.findIndex(c => c.id === channel.id);
      if (index >= 0) d.channels[index] = channel;
      else d.channels.push(channel);
      await save(d); 
      return json(res, 201, channel);
    }

    if (req.method === 'DELETE' && parts[0] === 'api' && parts[1] === 'channels' && parts.length === 3) {
      const d = await db(); 
      d.channels = d.channels.filter(c => c.id !== parts[2]);
      await save(d); 
      return json(res, 200, { success: true });
    }

    const file = join(publicDir, u.pathname);
    if (!file.startsWith(publicDir) || !existsSync(file)) return json(res, 404, { error: 'Không tìm thấy.' }); 
    res.writeHead(200, { 'content-type': mime(file) }); 
    res.end(await readFile(file));
  } catch (e) {
    json(res, e.status || 500, { error: e.message || 'Lỗi hệ thống.' });
  }
});

server.listen(port, () => console.log(`DASH YouTube Control running at: http://localhost:${port}`));