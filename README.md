# سفر سال نو مسکو

صفحه‌ی سه‌بعدی یک سفر شش‌روزه: ۳۶ مدل از جاهای دیدنی، مسیر هر روز، و مشخصات و لینک هر جا.

## گذاشتن روی Cloudflare

یک **Worker** بساز و به همین مخزن وصلش کن. تنظیم‌ها:

| | |
| --- | --- |
| Worker name | `moscow` (همون `name` توی `wrangler.jsonc`) |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |

بعد از اون هر push خودش سایت رو به‌روز می‌کنه.

## اجرا روی کامپیوتر

```sh
npm install
npm run dev
```

## فایل‌ها

- `src/trip.json`: برنامه، ساعت‌ها، قیمت‌ها و لینک‌ها. برای تغییر برنامه همین رو ویرایش کن.
- `src/marks.js`: مدل‌های سه‌بعدی
- `src/scene.js`، `src/layout.js`، `src/light.js`: شهر، دوربین، جای هر مدل و نور روز و شب
- `src/main.js`، `src/details.js`، `src/style.css`: دکمه‌ها و پنجره‌ی مشخصات

این مخزن عمومیه، پس اسم هتل و اطلاعات پرواز عمداً توش نیست.
