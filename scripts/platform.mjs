// OS differences in one place (macOS / Windows / Linux): Chrome/Edge, the venv's Python, the Claude CLI, opening/revealing
// files, clipboard, notifications and links. Everything else in the app calls these instead of `open`, `osascript`, …
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFile, execFileSync } from 'node:child_process';

export const IS_WIN = process.platform === 'win32', IS_MAC = process.platform === 'darwin';

const winDirs = () => [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
export function findChrome() {
  const c = [process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    ...winDirs().flatMap(d => ['Google/Chrome/Application/chrome.exe', 'Chromium/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'].map(f => path.join(d, f))),
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'];
  return c.find(f => f && fs.existsSync(f));
}
export const CHROME = findChrome();

// Python of scripts/.venv (setup). A git worktree (.claude/worktrees/<name>/) has no venv of its own, so when `root`
// has none the main checkout's (parent of `git --git-common-dir`) is used. Never link .venv/node_modules across:
// `git worktree remove --force` on Windows follows a junction and empties its target.
export const venvRel = (platform = process.platform) => (platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python');
const MAIN = new Map();
export function mainCheckout(dir) {
  if (!MAIN.has(dir)) {
    let main = null;
    try {
      const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000, windowsHide: true }).trim();
      if (common) main = path.dirname(path.resolve(common));
    } catch { /* not a git checkout, or no git */ }
    MAIN.set(dir, main);
  }
  return MAIN.get(dir);
}
// usable = the interpreter and the venv's pyvenv.cfg both exist (a half-deleted .venv is skipped)
const venvOk = py => fs.existsSync(py) && fs.existsSync(path.join(path.dirname(path.dirname(py)), 'pyvenv.cfg'));
/** Python of the first usable venv: `root/.venv`, `root/scripts/.venv`, then the main checkout's scripts/.venv; null if none.
 *  `root` may be the skill root or scripts/. o.main overrides the main checkout (tests), o.platform the OS layout. */
export function findVenvPython(root, o = {}) {
  const rel = venvRel(o.platform);
  const main = 'main' in o ? o.main : mainCheckout(path.resolve(root));
  const c = [path.join(root, rel), path.join(root, 'scripts', rel)];
  if (main) c.push(path.join(main, 'scripts', rel));
  return c.find(venvOk) || null;
}
// Venv Python for running scripts, or the system Python when there is no venv anywhere.
export function pyBin(dir) {
  return findVenvPython(dir) || (IS_WIN ? 'python' : 'python3');
}

// Claude Code CLI. On Windows an npm install is a claude.cmd shim, which spawn() cannot run without a shell (and a shell
// would mangle prompts passed as arguments), so it resolves to `node …/cli.js`.
function whichAll(name) {
  try { return execFileSync(IS_WIN ? 'where' : '/bin/sh', IS_WIN ? [name] : ['-lc', `command -v ${name}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/).map(s => s.trim()).filter(Boolean); } catch { return []; }
}
let CLAUDE = null;
export function claudeCmd() {
  if (CLAUDE) return CLAUDE;
  // CLAUDE_BIN may point at the CLI's cli.js (or any .js/.mjs stand-in, as the tests do): run it with this Node.
  if (process.env.CLAUDE_BIN) return (CLAUDE = /\.[cm]?js$/i.test(process.env.CLAUDE_BIN) ? [process.execPath, [process.env.CLAUDE_BIN]] : [process.env.CLAUDE_BIN, []]);
  const home = os.homedir();
  if (IS_WIN) {
    const found = [...whichAll('claude'), path.join(home, '.local/bin/claude.exe'), path.join(process.env.APPDATA || '', 'npm/claude.cmd')].filter(f => fs.existsSync(f));
    const exe = found.find(f => /\.exe$/i.test(f));
    if (exe) return (CLAUDE = [exe, []]);
    for (const cmd of found.filter(f => /\.(cmd|bat)$/i.test(f))) {
      const pkg = path.join(path.dirname(cmd), 'node_modules/@anthropic-ai/claude-code');
      // newer npm releases ship a native bin/claude.exe (the shim calls it) instead of cli.js
      const bin = path.join(pkg, 'bin/claude.exe');
      if (fs.existsSync(bin)) return (CLAUDE = [bin, []]);
      const cli = path.join(pkg, 'cli.js');
      if (fs.existsSync(cli)) return (CLAUDE = [process.execPath, [cli]]);
    }
    return (CLAUDE = ['claude.exe', []]);
  }
  const p = whichAll('claude')[0] || [path.join(home, '.local/bin/claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude'].find(f => fs.existsSync(f));
  return (CLAUDE = [p || 'claude', []]);
}
export const claudeBin = () => claudeCmd()[0];
// Claude subscription for the app: a long-lived token from `claude setup-token` in ~/.ai-video-studio/claude-token
// (or CLAUDE_CODE_OAUTH_TOKEN) so the app does not share the CLI's rotating login. Session variables inherited from a
// Claude Code session that started the server are dropped (they die with that session). --setting-sources "" keeps the
// user's ~/.claude/CLAUDE.md and settings out of video prompts. ANTHROPIC_API_KEY, if set, still wins (billed API).
// Lượt kiểm "người dùng mới" (worktree, subagent) chạy Studio với USERPROFILE/HOME/AVS_HOME trong thư mục tạm, nơi không có
// token lẫn đăng nhập của CLI → "Claude Code chưa đăng nhập". Token lấy thêm ở home thật của tài khoản (os.userInfo, không
// theo biến môi trường), và khi không có CLAUDE_CONFIG_DIR thì CLI con chạy với home thật để thấy ~/.claude của người dùng.
export const realHome = () => { try { return os.userInfo().homedir || os.homedir(); } catch { return os.homedir(); } };
const tokenFiles = (env, home) => [...new Set([path.join(env.AVS_HOME || path.join(os.homedir(), '.ai-video-studio'), 'claude-token'),
  path.join(home, '.ai-video-studio', 'claude-token')])];
export function claudeEnv(env = process.env, o = {}) {
  const e = { ...env }, home = o.home || realHome();
  for (const k of Object.keys(e)) if (k === 'CLAUDECODE' || (k.startsWith('CLAUDE_CODE_') && k !== 'CLAUDE_CODE_OAUTH_TOKEN')) delete e[k];
  for (const f of tokenFiles(env, home)) {
    if (e.CLAUDE_CODE_OAUTH_TOKEN) break;
    try { const t = fs.readFileSync(f, 'utf8').trim(); if (t) e.CLAUDE_CODE_OAUTH_TOKEN = t; } catch { /* CLI login */ }
  }
  if (!e.CLAUDE_CONFIG_DIR && home) {
    const same = a => !a || path.resolve(a).toLowerCase() === path.resolve(home).toLowerCase();
    if (!same(e.USERPROFILE) || !same(e.HOME)) { if (IS_WIN) e.USERPROFILE = home; e.HOME = home; }
  }
  return e;
}
const claudeArgs = args => (args.includes('--setting-sources') ? args : [...args, '--setting-sources', '']);
export function spawnClaude(args, opts = {}) { const [exe, pre] = claudeCmd(); return spawn(exe, [...pre, ...claudeArgs(args)], { ...opts, env: claudeEnv(opts.env) }); }
export function execClaude(args, opts = {}, cb) { const [exe, pre] = claudeCmd(); return execFile(exe, [...pre, ...claudeArgs(args)], { ...opts, env: claudeEnv(opts.env) }, cb); }

// Stop a child and everything it started. On Windows kill() is a hard TerminateProcess that skips the child's own cleanup
// (render.mjs closing its Chromes/ffmpeg), so the whole tree goes through taskkill instead.
// `group: true` (POSIX): the child was spawned `detached`, so it leads its own process group — signal the whole group.
// Resolves once taskkill has returned (Windows) or the signal was sent.
export function killTree(p, { group = false } = {}) {
  if (!p || p.exitCode != null || p.signalCode != null) return Promise.resolve();
  if (IS_WIN && p.pid) {
    return new Promise(ok => {
      try { execFile('taskkill', ['/pid', String(p.pid), '/t', '/f'], { windowsHide: true }, () => ok()); }
      catch { try { p.kill('SIGTERM'); } catch { /* already gone */ } ok(); }
    });
  }
  if (group && p.pid) { try { process.kill(-p.pid, 'SIGTERM'); return Promise.resolve(); } catch { /* no group → plain kill */ } }
  try { p.kill('SIGTERM'); } catch { /* already gone */ }
  return Promise.resolve();
}
// No windowsHide here: Explorer (and the app opening a URL) takes it as SW_HIDE and opens its window hidden.
const bg = (cmd, args) => { try { const p = spawn(cmd, args, { stdio: 'ignore', detached: true }); p.on('error', () => {}); p.unref(); } catch { /* no opener */ } };
// Windows: Explorer started by the (background) server opens behind the browser, and every click adds another window.
// This PowerShell reuses the window already showing the folder (or opens one), optionally selects a file in it, and brings
// it to the front, showing it if hidden (Alt tap lets SetForegroundWindow pass the focus-stealing guard). Paths go in env vars, the script as
// -EncodedCommand, so no quoting of user paths. Falls back to plain explorer.exe if PowerShell fails.
const WIN_FRONT = String.raw`$ErrorActionPreference='Stop'
$d=$env:AVS_OPEN_DIR; $f=$env:AVS_OPEN_SEL; $sh=New-Object -ComObject Shell.Application
function Find { foreach($w in @($sh.Windows())){ try{ if($w.Document.Folder.Self.Path -eq $d){ return $w } }catch{} } }
$w=Find
if(-not $w){ $sh.Open($d); for($i=0;$i -lt 50 -and -not $w;$i++){ Start-Sleep -Milliseconds 100; $w=Find } }
if(-not $w){ exit 2 }
if($f){ for($i=0;$i -lt 30;$i++){ try{ $it=$w.Document.Folder.ParseName($f); if($it){ $w.Document.SelectItem($it,29); break } }catch{}; Start-Sleep -Milliseconds 100 } }
Add-Type -Namespace AVS -Name U -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int n); [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h); [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h); [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, int f, IntPtr e);'
$h=[IntPtr]$w.HWND
# ShowWindowAsync: this process starts hidden, and its first ShowWindow call would be turned into SW_HIDE
if([AVS.U]::IsIconic($h)){ [void][AVS.U]::ShowWindowAsync($h,9) } elseif(-not [AVS.U]::IsWindowVisible($h)){ [void][AVS.U]::ShowWindowAsync($h,5); Start-Sleep -Milliseconds 100 }
[AVS.U]::keybd_event(0x12,0,0,[IntPtr]::Zero); [AVS.U]::keybd_event(0x12,0,2,[IntPtr]::Zero)
[void][AVS.U]::SetForegroundWindow($h)`;
export const winFrontArgs = () => ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(WIN_FRONT, 'utf16le').toString('base64')];
function winFront(dir, sel, fallback) {
  try {
    const p = spawn('powershell.exe', winFrontArgs(), { stdio: 'ignore', windowsHide: true, env: { ...process.env, AVS_OPEN_DIR: dir, AVS_OPEN_SEL: sel || '' } });
    p.on('error', () => bg('explorer.exe', fallback)); p.on('close', c => { if (c) bg('explorer.exe', fallback); });
  } catch { bg('explorer.exe', fallback); }
}
const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
// Open a file, folder or URL with the system's default app.
export function openPath(target) {
  if (IS_MAC) return bg('open', [target]);
  if (IS_WIN) {
    if (/^https?:/i.test(target)) return bg('rundll32', ['url.dll,FileProtocolHandler', target]);
    const t = path.resolve(target);
    return isDir(t) ? winFront(t, '', [t]) : bg('explorer.exe', [t]);
  }
  bg('xdg-open', [target]);
}
// Show a file selected in Finder / Explorer.
export function revealPath(file) {
  if (IS_MAC) return bg('open', ['-R', file]);
  if (IS_WIN) { const f = path.resolve(file); return winFront(path.dirname(f), path.basename(f), [`/select,${f}`]); }
  bg('xdg-open', [path.dirname(file)]);
}
export function copyText(text) {
  const [cmd, args] = IS_MAC ? ['pbcopy', []] : IS_WIN ? ['powershell.exe', ['-NoProfile', '-Command', '$input | Set-Clipboard']] : ['xclip', ['-selection', 'clipboard']];
  return new Promise(ok => { try { const p = spawn(cmd, args, { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true }); p.on('error', () => ok(false)); p.on('close', c => ok(c === 0)); p.stdin.end(text); } catch { ok(false); } });
}
// Desktop notification (macOS: Notification Center, Windows: tray balloon). Resolves true when shown.
export function notifyDesktop(title, msg) {
  return new Promise(ok => {
    if (IS_MAC) {
      const q = s => JSON.stringify(String(s));
      return execFile('osascript', ['-e', `display notification ${q(msg)} with title ${q(title)}`], { timeout: 5000 }, e => ok(!e));
    }
    if (IS_WIN) {
      // tiêu đề / nội dung có thể đến từ ngoài (tên video của kênh tham khảo): truyền qua biến môi trường, không ghép vào lệnh
      // (PowerShell coi cả ‘ ’ ‚ ‛ là nháy đơn, thoát riêng ' không đủ)
      const ps = `Add-Type -AssemblyName System.Windows.Forms;$n=New-Object System.Windows.Forms.NotifyIcon;$n.Icon=[System.Drawing.SystemIcons]::Information;$n.Visible=$true;$n.ShowBalloonTip(6000,$env:AVS_NOTIFY_TITLE,$env:AVS_NOTIFY_MSG,'Info');Start-Sleep 7;$n.Dispose()`;
      const env = { ...process.env, AVS_NOTIFY_TITLE: String(title ?? '').slice(0, 220) || ' ', AVS_NOTIFY_MSG: String(msg ?? '').slice(0, 220) || ' ' };
      return execFile('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], { timeout: 15000, windowsHide: true, env }, e => ok(!e));
    }
    execFile('notify-send', [title, msg], { timeout: 5000 }, e => ok(!e));
  });
}
// Symlink, or what Windows allows without admin rights: a junction for folders, a copy for files.
export function linkPath(src, dst) {
  const dir = fs.statSync(src).isDirectory();
  try { fs.symlinkSync(src, dst, IS_WIN ? (dir ? 'junction' : 'file') : undefined); }
  catch (e) { if (!IS_WIN) throw e; dir ? fs.cpSync(src, dst, { recursive: true }) : fs.copyFileSync(src, dst); }
}
