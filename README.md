# Mezo Image Converter

[العربية](#عن-البرنامج) | [English](#what-it-does)

## What it does

Mezo Image Converter is an offline desktop app for Windows 10 and 11 x64. Convert or resize a batch of images, compress to a target size where supported, and preview results without overwriting the originals. The interface supports English and Arabic with right-to-left layout, and light and dark themes.

- Writes JPG, PNG, WebP, AVIF and TIFF. See the [format notes](docs/FORMATS.md) for input support and limits.
- Image processing is local. The app does not send image or usage data to a server. It keeps preferences and count-only job history on the computer. Installing developer dependencies requires internet access.
- This is an early release; the editor and watermark tools are not included. The current trial is unsigned. Do not turn off Windows security to run it.

### Build and test

Install Node.js 22.12 or later and run:

```sh
npm ci
npm run build
npm test
npm start
```

On Linux with Xvfb and Electron's system libraries, `npm run test:ui`, `npm run test:phase5`, and `npm run test:appearance` test the desktop interface. UI screenshot artifacts go to `artifacts/screenshots/` by default. Automated tests use fixed paths in place of native file picker responses, not a native Windows picker test.

On Windows x64, `npm run win` creates `release/win-unpacked`. For the per-user NSIS installer, install Python 3.8+ and NSIS 3, then run:

```text
python installer/build-setups.py --app-dir release/win-unpacked --output release/Mezo-Image-Converter-0.2.1-Setup.exe --version 0.2.1
```

The installer adds a Start menu shortcut and an uninstall entry. See the [Windows instructions](docs/QUICK-START.txt) and [release notes](RELEASE-STATUS.md).

### Code signing status

This version is unsigned. No code-signing provider has been approved for this project. Signing status will be documented for each release.

### License

Project code and original assets are available under the [MIT License](LICENSE). Third-party components, including Cairo, keep their own [licenses](docs/licenses/Index.txt).

## عن البرنامج

Mezo Image Converter برنامج لتحويل الصور من غير إنترنت على ويندوز ١٠ و١١ بمعمارية x64. يقدر يحوّل مجموعة صور، ويغيّر مقاسها، ويضغطها لحجم محدد في الصيغ المدعومة من غير ما يكتب فوق الصور الأصلية. الواجهة بالعربي والإنجليزي، وفيها وضع فاتح وداكن.

- يحفظ بصيغ JPG وPNG وWebP وAVIF وTIFF. راجع [الصيغ والحدود](docs/FORMATS.md) لمعرفة الملفات اللي يقدر يفتحها.
- معالجة الصور على جهازك فقط. البرنامج لا يرسل صورك أو بيانات استخدامك إلى خادم. الإعدادات وسجلّ عدد الصور بتفضل على الجهاز. تنزيل أدوات البناء يحتاج إنترنت.
- النسخة تجريبية وغير موقّعة. أدوات تحرير الصور والعلامة المائية مش ضمن النسخة. لا توقف حماية ويندوز لو ظهرت رسالة منع.

### البناء من المصدر

ثبّت Node.js 22.12 أو أحدث، ثم شغّل `npm ci` و`npm run build` و`npm test` و`npm start`. تعليمات بناء مثبّت ويندوز موجودة في القسم الإنجليزي، و[تعليمات التشغيل بالعربي هنا](docs/QUICK-START-AR.txt).

### الترخيص

كود المشروع ورسوماته الأصلية بترخيص [MIT](LICENSE). المكوّنات الخارجية لها [تراخيصها الأصلية](docs/licenses/Index.txt).
