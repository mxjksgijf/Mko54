# پنل ساخت کانفیگ WireGuard و Cloudflare WARP

این پروژه یک پنل تک‌فایلی برای **Cloudflare Workers** است که امکانات زیر را دارد:
- صفحه لاگین با رمز عبور
- ساخت کلید دستی WireGuard (X25519)
- ثبت‌نام خودکار اکانت **Cloudflare WARP** و دریافت آدرس IPv4/IPv6
- تولید QR Code و دانلود فایل `.conf`

## نحوه راه‌اندازی از طریق GitHub روی Cloudflare
1. این فایل‌ها را داخل یک مخزن (Repository) جدید در **GitHub** آپلود کنید.
2. وارد داشبورد **Cloudflare** شوید و به بخش **Workers & Pages** بروید.
3. روی **Create** و سپس **Connect to Git** کلیک کرده و مخزن گیت‌هاب خود را انتخاب کنید.
4. در تنظیمات Build/Deploy، نام فایل اصلی را `worker.js` بگذارید (فایل `wrangler.toml` به‌صورت خودکار این تنظیم را دارد) و **Deploy** را بزنید.
5. برای تغییر رمز عبور، در تنظیمات Worker به مسیر **Settings → Variables and Secrets** بروید و متغیر `PASSWORD` (ترجیحاً از نوع **Secret**) را با رمز دلخواهتان اضافه کنید. (رمز پیش‌فرض: `admin123`)
