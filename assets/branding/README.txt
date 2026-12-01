Skill Scout screens display the app name as text; the logo image is not shown
inside the app.

For the launcher icon, add a square, high-contrast PNG at assets/icon.png (the
icon path configured in app.json). That file is not present yet. Expo also
references assets/adaptive-icon.png, assets/splash.png, and assets/favicon.png
for Android adaptive icons, the splash screen, and web; those files are also
not present yet.

The sample skill-scout-logo.png in this folder is a horizontal placeholder, not
an app icon. Keep it as a source file or replace it with your original artwork;
it is not currently loaded by the app.

Dark mode changes app colors, not the launcher icon. A single logo is usually
enough if it remains legible on both light and dark backgrounds. Android themed
icons are optional and use a separate monochrome foreground asset.
