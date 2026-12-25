export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const PANEL_PASSWORD = env.PASSWORD || "admin123"; // بهتر است در Variables کلودفلر تنظیم شود
    const COOKIE_NAME = "wg_panel_auth";

    // بررسی وضعیت لاگین
    const isAuthed = (req) => {
      const cookie = req.headers.get("Cookie") || "";
      return cookie.split(";").some((c) => c.trim() === `${COOKIE_NAME}=${encodeURIComponent(PANEL_PASSWORD)}`);
    };

    // مسیر لاگین
    if (url.pathname === "/api/login" && request.method === "POST") {
      try {
        const body = await request.json();
        if (body.password === PANEL_PASSWORD) {
          return new Response(JSON.stringify({ ok: true }), {
            headers: {
              "content-type": "application/json",
              "Set-Cookie": `${COOKIE_NAME}=${encodeURIComponent(PANEL_PASSWORD)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`,
            },
          });
        }
        return new Response(JSON.stringify({ ok: false, error: "رمز عبور اشتباه است" }), {
          status: 401,
          headers: { "content-type": "application/json" },
        });
      } catch {
        return new Response(JSON.stringify({ ok: false, error: "درخواست نامعتبر" }), { status: 400 });
      }
    }

    // مسیر خروج
    if (url.pathname === "/api/logout" && request.method === "POST") {
      return new Response(JSON.stringify({ ok: true }), {
        headers: {
          "content-type": "application/json",
          "Set-Cookie": `${COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0`,
        },
      });
    }

    // مسیر ثبت‌نام خودکار اکانت Cloudflare WARP (نیازمند لاگین)
    if (url.pathname === "/api/warp" && request.method === "POST") {
      if (!isAuthed(request)) {
        return new Response(JSON.stringify({ ok: false, error: "ابتدا وارد شوید" }), {
          status: 401,
          headers: { "content-type": "application/json" },
        });
      }

      try {
        const { publicKey } = await request.json();
        if (!publicKey) {
          return new Response(JSON.stringify({ ok: false, error: "PublicKey ارسال نشده است" }), { status: 400 });
        }

        const now = new Date().toISOString();
        const warpRes = await fetch("https://api.cloudflareclient.com/v0a2158/reg", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "okhttp/3.12.1",
            "CF-Client-Version": "a-6.11-2223",
          },
          body: JSON.stringify({
            key: publicKey,
            install_id: "",
            fcm_token: "",
            tos: now,
            type: "Android",
            locale: "en_US",
          }),
        });

        if (!warpRes.ok) {
          const errText = await warpRes.text();
          return new Response(
            JSON.stringify({ ok: false, error: `خطای API کلودفلر (${warpRes.status})`, details: errText }),
            { status: 502, headers: { "content-type": "application/json" } }
          );
        }

        const data = await warpRes.json();
        const peer = data?.config?.peers?.[0];
        const addresses = data?.config?.interface?.addresses;

        return new Response(
          JSON.stringify({
            ok: true,
            id: data?.id || "",
            license: data?.account?.license || "",
            v4: addresses?.v4 || "172.16.0.2",
            v6: addresses?.v6 || "",
            peerPublicKey: peer?.public_key || "bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=",
            endpoint: peer?.endpoint?.host || "engage.cloudflareclient.com:2408",
          }),
          { headers: { "content-type": "application/json" } }
        );
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, error: err.message || "خطا در ارتباط با WARP" }), {
          status: 500,
          headers: { "content-type": "application/json" },
        });
      }
    }

    // اگر لاگین نیست، صفحه ورود نمایش داده شود
    if (!isAuthed(request)) {
      return new Response(loginHtml, {
        headers: { "content-type": "text/html;charset=UTF-8" },
      });
    }

    // اگر لاگین است، پنل اصلی نمایش داده شود
    return new Response(panelHtml, {
      headers: { "content-type": "text/html;charset=UTF-8" },
    });
  },
};

const loginHtml = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ورود به پنل WireGuard</title>
  <style>
    :root { --bg:#0f172a; --card:#1e293b; --text:#f8fafc; --muted:#94a3b8; --accent:#38bdf8; --border:#334155; --danger:#f87171; }
    * { box-sizing:border-box; font-family:Tahoma, Arial, sans-serif; }
    body { margin:0; background:var(--bg); color:var(--text); min-height:100vh; display:flex; align-items:center; justify-content:center; padding:20px; }
    .box { width:100%; max-width:360px; background:var(--card); border:1px solid var(--border); border-radius:14px; padding:24px; }
    h2 { margin:0 0 8px; color:var(--accent); font-size:20px; text-align:center; }
    p { margin:0 0 18px; color:var(--muted); font-size:12px; text-align:center; }
    input { width:100%; padding:11px; border-radius:8px; border:1px solid var(--border); background:#0b1220; color:var(--text); font-size:14px; direction:ltr; text-align:center; margin-bottom:12px; }
    input:focus { outline:none; border-color:var(--accent); }
    button { width:100%; padding:11px; border:none; border-radius:8px; background:var(--accent); color:#0f172a; font-weight:bold; cursor:pointer; font-size:14px; }
    .err { color:var(--danger); font-size:12px; text-align:center; margin-top:10px; min-height:16px; }
  </style>
</head>
<body>
  <div class="box">
    <h2>ورود به پنل</h2>
    <p>برای مدیریت و ساخت کانفیگ WireGuard / WARP رمز عبور را وارد کنید</p>
    <input id="pw" type="password" placeholder="رمز عبور" onkeydown="if(event.key==='Enter') login()" />
    <button onclick="login()">ورود</button>
    <div class="err" id="err"></div>
  </div>
  <script>
    async function login() {
      const password = document.getElementById('pw').value;
      const err = document.getElementById('err');
      err.textContent = '';
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      if (res.ok) {
        location.reload();
      } else {
        const data = await res.json().catch(() => ({}));
        err.textContent = data.error || 'رمز عبور اشتباه است';
      }
    }
  </script>
</body>
</html>`;

const panelHtml = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>پنل ساخت کانفیگ WireGuard و WARP</title>
  <script src="https://cdn.jsdelivr.net/npm/tweetnacl@1.0.3/nacl-fast.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js"></script>
  <style>
    :root { --bg:#0f172a; --card:#1e293b; --text:#f8fafc; --muted:#94a3b8; --accent:#38bdf8; --accent-hover:#0ea5e9; --border:#334155; --success:#22c55e; --orange:#fb923c; --danger:#f87171; }
    * { box-sizing:border-box; font-family:Tahoma, Arial, sans-serif; }
    body { margin:0; padding:20px; background:var(--bg); color:var(--text); min-height:100vh; }
    .container { max-width:920px; margin:0 auto; }
    .header { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:20px; flex-wrap:wrap; }
    h1 { color:var(--accent); margin:0; font-size:22px; }
    .subtitle { color:var(--muted); margin-top:4px; font-size:12px; }
    .card { background:var(--card); border:1px solid var(--border); border-radius:12px; padding:20px; margin-bottom:20px; }
    .grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:14px; }
    label { display:block; font-size:12px; color:var(--muted); margin-bottom:6px; }
    input, textarea { width:100%; background:#0b1220; color:var(--text); border:1px solid var(--border); border-radius:8px; padding:10px; font-size:13px; direction:ltr; text-align:left; }
    input:focus, textarea:focus { outline:none; border-color:var(--accent); }
    .btns { display:flex; flex-wrap:wrap; gap:10px; margin-top:16px; }
    button { background:var(--accent); color:#0f172a; border:none; border-radius:8px; padding:10px 16px; font-weight:bold; cursor:pointer; font-size:13px; transition:0.2s; }
    button:hover { opacity:0.9; }
    button:disabled { opacity:0.5; cursor:wait; }
    button.warp { background:var(--orange); color:#431407; }
    button.secondary { background:transparent; color:var(--text); border:1px solid var(--border); }
    button.success { background:var(--success); color:#052e16; }
    button.danger { background:transparent; color:var(--danger); border:1px solid var(--danger); padding:7px 14px; font-size:12px; }
    .output-grid { display:grid; grid-template-columns:1fr 220px; gap:20px; align-items:start; }
    @media (max-width: 700px) { .output-grid { grid-template-columns:1fr; } }
    textarea#configOut { height:240px; font-family:monospace; font-size:12px; line-height:1.5; }
    #qrcode { background:#fff; padding:10px; border-radius:8px; width:220px; height:220px; display:flex; align-items:center; justify-content:center; margin:0 auto; }
    .status { font-size:12px; color:var(--muted); margin-top:10px; min-height:18px; }
    .toast { position:fixed; bottom:20px; left:50%; transform:translateX(-50%); background:var(--success); color:#052e16; padding:10px 20px; border-radius:8px; font-weight:bold; font-size:13px; display:none; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <h1>پنل ساخت کانفیگ WireGuard & WARP</h1>
        <div class="subtitle">ساخت کانفیگ دستی یا ثبت‌نام خودکار اکانت Cloudflare WARP با یک کلیک</div>
      </div>
      <button class="danger" onclick="logout()">خروج</button>
    </div>

    <div class="card">
      <div class="grid">
        <div>
          <label>نام کانفیگ (برای فایل دانلودی)</label>
          <input id="cfgName" value="warp-cloudflare" />
        </div>
        <div>
          <label>آدرس کلاینت (Interface Address)</label>
          <input id="address" value="172.16.0.2/32" />
        </div>
        <div>
          <label>DNS</label>
          <input id="dns" value="1.1.1.1, 1.0.0.1" />
        </div>
        <div>
          <label>MTU</label>
          <input id="mtu" value="1280" />
        </div>
        <div>
          <label>Endpoint (IP:Port سرور)</label>
          <input id="endpoint" value="162.159.192.1:2408" />
        </div>
        <div>
          <label>AllowedIPs</label>
          <input id="allowedIps" value="0.0.0.0/0, ::/0" />
        </div>
        <div>
          <label>Peer PublicKey (کلید عمومی سرور)</label>
          <input id="peerPub" value="bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=" />
        </div>
        <div>
          <label>Keepalive (ثانیه)</label>
          <input id="keepalive" value="25" />
        </div>
      </div>

      <div class="btns">
        <button class="warp" id="btnWarp" onclick="registerWarp()">ثبت‌نام خودکار WARP و ساخت کانفیگ</button>
        <button onclick="generateManual()">ساخت کلید دستی</button>
        <button class="secondary" onclick="copyConfig()">کپی کانفیگ</button>
        <button class="success" onclick="downloadConfig()">دانلود فایل .conf</button>
      </div>
      <div class="status" id="status"></div>
    </div>

    <div class="card">
      <div class="output-grid">
        <div>
          <label>خروجی کانفیگ WireGuard</label>
          <textarea id="configOut" readonly></textarea>
        </div>
        <div>
          <label style="text-align:center;">QR Code برای موبایل</label>
          <div id="qrcode"></div>
        </div>
      </div>
    </div>
  </div>

  <div class="toast" id="toast">کپی شد!</div>

  <script>
    function toBase64(u8) {
      let s = '';
      for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
      return btoa(s);
    }

    function renderConfig(privKey, pubKey, extraComment = '') {
      const address = document.getElementById('address').value.trim();
      const dns = document.getElementById('dns').value.trim();
      const mtu = document.getElementById('mtu').value.trim();
      const endpoint = document.getElementById('endpoint').value.trim();
      const allowedIps = document.getElementById('allowedIps').value.trim();
      const peerPub = document.getElementById('peerPub').value.trim();
      const keepalive = document.getElementById('keepalive').value.trim();

      const lines = [
        '[Interface]',
        'PrivateKey = ' + privKey,
        'Address = ' + address,
        dns ? 'DNS = ' + dns : null,
        mtu ? 'MTU = ' + mtu : null,
        '',
        '[Peer]',
        'PublicKey = ' + peerPub,
        'AllowedIPs = ' + allowedIps,
        'Endpoint = ' + endpoint,
        keepalive ? 'PersistentKeepalive = ' + keepalive : null,
        '',
        '# Client PublicKey: ' + pubKey,
        extraComment || null
      ].filter(v => v !== null);

      const cfg = lines.join('\n');
      document.getElementById('configOut').value = cfg;

      const qrContainer = document.getElementById('qrcode');
      qrContainer.innerHTML = '';
      new QRCode(qrContainer, {
        text: cfg,
        width: 200,
        height: 200,
        correctLevel: QRCode.CorrectLevel.L
      });
    }

    function generateManual() {
      const kp = nacl.box.keyPair();
      renderConfig(toBase64(kp.secretKey), toBase64(kp.publicKey));
      document.getElementById('status').textContent = 'کلید جدید دستی ساخته شد.';
    }

    async function registerWarp() {
      const btn = document.getElementById('btnWarp');
      const status = document.getElementById('status');
      btn.disabled = true;
      status.textContent = 'در حال ثبت‌نام اکانت جدید روی Cloudflare WARP...';

      try {
        const kp = nacl.box.keyPair();
        const privKey = toBase64(kp.secretKey);
        const pubKey = toBase64(kp.publicKey);

        const res = await fetch('/api/warp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ publicKey: pubKey })
        });
        const data = await res.json();

        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'خطا در ثبت‌نام WARP');
        }

        const addrParts = [data.v4 + '/32'];
        if (data.v6) addrParts.push(data.v6 + '/128');
        document.getElementById('address').value = addrParts.join(', ');
        document.getElementById('peerPub').value = data.peerPublicKey;
        document.getElementById('endpoint').value = data.endpoint;

        renderConfig(privKey, pubKey, data.id ? '# WARP Device ID: ' + data.id : '');
        status.textContent = 'اکانت WARP با موفقیت ثبت شد! می‌توانید دانلود یا اسکن کنید.';
      } catch (e) {
        status.textContent = 'خطا: ' + e.message;
      } finally {
        btn.disabled = false;
      }
    }

    function copyConfig() {
      const text = document.getElementById('configOut').value;
      if (!text) return;
      navigator.clipboard.writeText(text);
      const toast = document.getElementById('toast');
      toast.style.display = 'block';
      setTimeout(() => toast.style.display = 'none', 1800);
    }

    function downloadConfig() {
      const text = document.getElementById('configOut').value;
      if (!text) return;
      const name = (document.getElementById('cfgName').value.trim() || 'warp') + '.conf';
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    }

    async function logout() {
      await fetch('/api/logout', { method: 'POST' });
      location.reload();
    }

    generateManual();
  </script>
</body>
</html>`;
