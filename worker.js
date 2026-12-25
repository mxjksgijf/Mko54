export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      const PASSWORD = (env && env.PASSWORD) ? env.PASSWORD : "admin123";
      const COOKIE_NAME = "wg_auth";

      const isAuthed = () => {
        const cookie = request.headers.get("Cookie") || "";
        return cookie.includes(COOKIE_NAME + "=" + encodeURIComponent(PASSWORD));
      };

      // ورود
      if (url.pathname === "/api/login" && request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        if (body.password === PASSWORD) {
          return new Response(JSON.stringify({ ok: true }), {
            headers: {
              "content-type": "application/json",
              "Set-Cookie": COOKIE_NAME + "=" + encodeURIComponent(PASSWORD) + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400",
            },
          });
        }
        return new Response(JSON.stringify({ ok: false, error: "رمز عبور اشتباه است" }), {
          status: 401,
          headers: { "content-type": "application/json" },
        });
      }

      // خروج
      if (url.pathname === "/api/logout" && request.method === "POST") {
        return new Response(JSON.stringify({ ok: true }), {
          headers: {
            "content-type": "application/json",
            "Set-Cookie": COOKIE_NAME + "=; Path=/; HttpOnly; Max-Age=0",
          },
        });
      }

      // ثبت‌نام خودکار WARP
      if (url.pathname === "/api/warp" && request.method === "POST") {
        if (!isAuthed()) {
          return new Response(JSON.stringify({ ok: false, error: "ابتدا وارد شوید" }), {
            status: 401,
            headers: { "content-type": "application/json" },
          });
        }

        const body = await request.json().catch(() => ({}));
        if (!body.publicKey) {
          return new Response(JSON.stringify({ ok: false, error: "کلید عمومی ارسال نشد" }), {
            status: 400,
            headers: { "content-type": "application/json" },
          });
        }

        const warpRes = await fetch("https://api.cloudflareclient.com/v0a2158/reg", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "okhttp/3.12.1",
            "CF-Client-Version": "a-6.11-2223",
          },
          body: JSON.stringify({
            key: body.publicKey,
            install_id: "",
            fcm_token: "",
            tos: new Date().toISOString(),
            type: "Android",
            locale: "en_US",
          }),
        });

        if (!warpRes.ok) {
          return new Response(
            JSON.stringify({ ok: false, error: "خطای API کلودفلر: " + warpRes.status }),
            { status: 502, headers: { "content-type": "application/json" } }
          );
        }

        const data = await warpRes.json();
        const peer = data && data.config && data.config.peers ? data.config.peers[0] : null;
        const addr = data && data.config && data.config.interface ? data.config.interface.addresses : null;

        return new Response(
          JSON.stringify({
            ok: true,
            id: data.id || "",
            v4: (addr && addr.v4) ? addr.v4 : "172.16.0.2",
            v6: (addr && addr.v6) ? addr.v6 : "",
            peerPublicKey: (peer && peer.public_key) ? peer.public_key : "bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=",
            endpoint: (peer && peer.endpoint && peer.endpoint.host) ? peer.endpoint.host : "engage.cloudflareclient.com:2408",
          }),
          { headers: { "content-type": "application/json" } }
        );
      }

      // نمایش صفحه لاگین یا پنل
      return new Response(isAuthed() ? PANEL_HTML : LOGIN_HTML, {
        headers: { "content-type": "text/html;charset=UTF-8" },
      });
    } catch (err) {
      return new Response("Worker Error: " + (err && err.message ? err.message : String(err)), {
        status: 500,
        headers: { "content-type": "text/plain;charset=UTF-8" },
      });
    }
  },
};

const LOGIN_HTML = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ورود به پنل</title>
  <style>
    body { margin:0; background:#0f172a; color:#f8fafc; font-family:Tahoma,sans-serif; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:16px; }
    .box { width:100%; max-width:340px; background:#1e293b; border:1px solid #334155; border-radius:12px; padding:22px; }
    h2 { margin:0 0 12px; color:#38bdf8; text-align:center; font-size:19px; }
    input, button { width:100%; padding:10px; border-radius:8px; font-size:14px; box-sizing:border-box; }
    input { border:1px solid #334155; background:#0b1220; color:#fff; text-align:center; direction:ltr; margin-bottom:10px; }
    button { border:none; background:#38bdf8; color:#0f172a; font-weight:bold; cursor:pointer; }
    .err { color:#f87171; font-size:12px; text-align:center; margin-top:8px; min-height:16px; }
  </style>
</head>
<body>
  <div class="box">
    <h2>ورود به پنل WARP</h2>
    <input id="pw" type="password" placeholder="رمز عبور" onkeydown="if(event.key==='Enter')go()" />
    <button onclick="go()">ورود</button>
    <div class="err" id="err"></div>
  </div>
  <script>
    async function go() {
      const err = document.getElementById('err');
      err.textContent = '';
      const r = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: document.getElementById('pw').value })
      });
      if (r.ok) location.reload();
      else err.textContent = 'رمز عبور اشتباه است';
    }
  </script>
</body>
</html>`;

const PANEL_HTML = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>پنل WireGuard و WARP</title>
  <script src="https://cdn.jsdelivr.net/npm/tweetnacl@1.0.3/nacl-fast.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js"></script>
  <style>
    * { box-sizing:border-box; font-family:Tahoma,sans-serif; }
    body { margin:0; padding:16px; background:#0f172a; color:#f8fafc; }
    .wrap { max-width:860px; margin:0 auto; }
    .top { display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; }
    h1 { margin:0; color:#38bdf8; font-size:20px; }
    .card { background:#1e293b; border:1px solid #334155; border-radius:12px; padding:16px; margin-bottom:14px; }
    .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:10px; }
    label { display:block; font-size:12px; color:#94a3b8; margin-bottom:4px; }
    input, textarea { width:100%; background:#0b1220; color:#f8fafc; border:1px solid #334155; border-radius:8px; padding:9px; direction:ltr; text-align:left; font-size:13px; }
    .btns { display:flex; flex-wrap:wrap; gap:8px; margin-top:12px; }
    button { border:none; border-radius:8px; padding:9px 14px; font-weight:bold; cursor:pointer; font-size:13px; }
    .b-warp { background:#fb923c; color:#431407; }
    .b-main { background:#38bdf8; color:#0f172a; }
    .b-dl { background:#22c55e; color:#052e16; }
    .b-out { background:transparent; color:#f87171; border:1px solid #f87171; }
    .b-copy { background:#334155; color:#fff; }
    textarea { height:210px; font-family:monospace; font-size:12px; margin-top:6px; }
    #qr { background:#fff; padding:8px; border-radius:8px; width:200px; height:200px; margin:12px auto 0; display:flex; align-items:center; justify-content:center; }
    .status { font-size:12px; color:#cbd5e1; margin-top:8px; min-height:16px; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="top">
      <h1>پنل ساخت کانفیگ WireGuard / WARP</h1>
      <button class="b-out" onclick="logout()">خروج</button>
    </div>

    <div class="card">
      <div class="grid">
        <div><label>نام فایل</label><input id="name" value="warp-cloudflare" /></div>
        <div><label>Address</label><input id="address" value="172.16.0.2/32" /></div>
        <div><label>DNS</label><input id="dns" value="1.1.1.1, 1.0.0.1" /></div>
        <div><label>MTU</label><input id="mtu" value="1280" /></div>
        <div><label>Endpoint</label><input id="endpoint" value="162.159.192.1:2408" /></div>
        <div><label>AllowedIPs</label><input id="allowed" value="0.0.0.0/0, ::/0" /></div>
        <div><label>Peer PublicKey</label><input id="peerPub" value="bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=" /></div>
        <div><label>Keepalive</label><input id="keepalive" value="25" /></div>
      </div>
      <div class="btns">
        <button class="b-warp" id="btnWarp" onclick="regWarp()">ثبت‌نام خودکار WARP</button>
        <button class="b-main" onclick="genManual()">ساخت کلید دستی</button>
        <button class="b-copy" onclick="copyCfg()">کپی</button>
        <button class="b-dl" onclick="dlCfg()">دانلود .conf</button>
      </div>
      <div class="status" id="status"></div>
    </div>

    <div class="card">
      <label>خروجی کانفیگ</label>
      <textarea id="out" readonly></textarea>
      <div id="qr"></div>
    </div>
  </div>

  <script>
    const NL = String.fromCharCode(10);

    function b64(u8) {
      let s = '';
      for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
      return btoa(s);
    }

    function render(priv, pub, note) {
      const lines = [
        '[Interface]',
        'PrivateKey = ' + priv,
        'Address = ' + document.getElementById('address').value.trim(),
        'DNS = ' + document.getElementById('dns').value.trim(),
        'MTU = ' + document.getElementById('mtu').value.trim(),
        '',
        '[Peer]',
        'PublicKey = ' + document.getElementById('peerPub').value.trim(),
        'AllowedIPs = ' + document.getElementById('allowed').value.trim(),
        'Endpoint = ' + document.getElementById('endpoint').value.trim(),
        'PersistentKeepalive = ' + document.getElementById('keepalive').value.trim(),
        '',
        '# Client PublicKey: ' + pub
      ];
      if (note) lines.push(note);

      const cfg = lines.join(NL);
      document.getElementById('out').value = cfg;

      const qr = document.getElementById('qr');
      qr.innerHTML = '';
      if (window.QRCode) {
        new QRCode(qr, { text: cfg, width: 184, height: 184, correctLevel: QRCode.CorrectLevel.L });
      }
    }

    function genManual() {
      const kp = nacl.box.keyPair();
      render(b64(kp.secretKey), b64(kp.publicKey), '');
      document.getElementById('status').textContent = 'کانفیگ دستی ساخته شد.';
    }

    async function regWarp() {
      const btn = document.getElementById('btnWarp');
      const st = document.getElementById('status');
      btn.disabled = true;
      st.textContent = 'در حال ارتباط با کلودفلر...';
      try {
        const kp = nacl.box.keyPair();
        const priv = b64(kp.secretKey);
        const pub = b64(kp.publicKey);
        const r = await fetch('/api/warp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ publicKey: pub })
        });
        const d = await r.json();
        if (!r.ok || !d.ok) throw new Error(d.error || 'خطای نامشخص');
        document.getElementById('address').value = d.v4 + '/32' + (d.v6 ? ', ' + d.v6 + '/128' : '');
        document.getElementById('peerPub').value = d.peerPublicKey;
        document.getElementById('endpoint').value = d.endpoint;
        render(priv, pub, d.id ? '# WARP ID: ' + d.id : '');
        st.textContent = 'اکانت WARP با موفقیت ثبت شد.';
      } catch (e) {
        st.textContent = 'خطا: ' + e.message;
      } finally {
        btn.disabled = false;
      }
    }

    function copyCfg() {
      navigator.clipboard.writeText(document.getElementById('out').value);
      document.getElementById('status').textContent = 'کپی شد.';
    }

    function dlCfg() {
      const name = (document.getElementById('name').value.trim() || 'warp') + '.conf';
      const blob = new Blob([document.getElementById('out').value], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
    }

    async function logout() {
      await fetch('/api/logout', { method: 'POST' });
      location.reload();
    }

    genManual();
  </script>
</body>
</html>`;
