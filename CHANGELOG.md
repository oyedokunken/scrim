# Changelog

All notable changes to Scrim are documented here.

## Unreleased

## 1.1.4 (2026-12-05)

A fix from a user whose voice broke up in recordings.

### Fixed

- A voice no longer breaks up in a recording. Scrim was recording the microphone with the browser's own echo cancellation, noise suppression and automatic gain turned on, which can cut a voice in and out. They are now off for the recording. The Audio page still sets how loud the microphone is

## 1.1.3 (2026-11-27)

### Changed

- The Built by card now shows the website, GitHub, LinkedIn and WhatsApp, the same four links as the website. The Instagram and X links are gone from the site

## 1.1.2 (2026-11-27)

A fix from a Linux user.

### Fixed

- On Linux, a second camera bubble no longer shows in the middle of the recorded video. The live bubble window was told to hide before its page had loaded, then showed itself anyway while capture ran. A hide asked for early now holds

## 1.1.1 (2026-11-26)

Fixes from the first user feedback, and security updates.

### Fixed

- A long recording no longer ends with "Scrim could not make your video". When the video encoder stops partway, Scrim starts over with the next encoder, ending with the software one, before it shows an error. An encoder that had already stopped could also leave the export waiting for ever, and it now fails at once
- Tab now moves through every item in the left sidebar one at a time, instead of focusing the whole bar. The arrow keys still work
- The sidebar is wider so "Background" fits, its items fit a short window, and the three buttons in the Settings credits wrap instead of running off the card
- Linux no longer asks Google's servers for a spelling dictionary. Scrim makes no network request while you record
- Discarding a recording from the recording bar right after it stops no longer fails on Windows with "Operation was aborted"

### Security

- Next.js 16.4.5, Nodemailer 10.1.4 and Electron 44.9.1, with patched versions of the packages the build tools use. This clears 24 of 27 open advisories. Two have no fix yet, in a download helper of the Lighthouse tool, and one needs a major version change in several tools
- The bundled FFmpeg moves to a newer build of the same 8.1 release, still the LGPL build

## 1.1.0 (2026-11-05)

Scrim for Linux, plus the fixes since 1.0.0.

### Linux

- Linux x64 builds as an AppImage and a deb package. X11 gets every feature. On Wayland, auto zoom and cursor effects are off, because Wayland does not let apps watch the mouse, and recording goes through the system screen sharing portal
- The deb declares its dependencies, installs a desktop entry and icons, removes all of it on uninstall, and installs a small AppArmor profile so the Chromium sandbox works on Ubuntu 24.04. The sandbox is never turned off. The website help gives the AppImage steps for Ubuntu 24.04
- H.264 on Linux comes from the graphics chip through VA-API where there is one, and from the libopenh264 software encoder otherwise. The bundled FFmpeg is the pinned LGPL build. See ADR 0009
- A deb install shows "A new version of Scrim is out" with a link to the release page. The AppImage updates itself
- The download dialog asks which Linux package you want, and the release lists a SHA256SUMS.txt file for checking a download

### All systems

- Microphone and camera buttons on the recording pill
- Your voice plays in every preview, in one shared player with a full screen view
- The edit page has a Back button, and the explaining texts are gone
- A finished page sidebar, a link from the Library back to a recording's project, and a reason shown whenever a button is disabled
- A Built by card and small polish in Settings
- The website has a Downloads page with counts only, a 404 page, and the download email shows the full logo

## 1.0.0 (2026-11-03)

Scrim for Windows.

### Added (desktop app)

- Electron app with a locked down baseline: sandboxed renderer, context isolation, a strict content security policy on the `app://` protocol, navigation and permission guards, one allowlisted link opener, a single instance lock, and Electron fuses checked in the packaged binary
- Typed IPC bridge with zod schemas on every channel, a settings store that recovers from a damaged file, and a local logger that never writes a path or a window title
- Recording engine: screen, camera and microphone as separate tracks streamed to disk, a mouse input log, pause and resume with a clock that excludes paused time, disk space checks, crash recovery, and plain error messages for a full disk, folder problems, unplugged devices, a removed display and a recorder crash
- Working files live in the app's own projects folder (`%LOCALAPPDATA%\Scrim\Projects`), so the folder you choose only receives finished exports and screenshots
- Area overlay: dim the screen, draw a region with handles, pick a window or the full screen, toggle camera and microphone, then a 3, 2, 1 countdown that cannot be skipped and can be turned off
- Floating recording pill with a blinking record dot, timer, pause, stop and a confirmed discard, hidden from capture
- Live camera bubble with a microphone level dot that snaps to corners, moves away from the cursor and records its positions as keyframes
- Screenshots of a region, a window or the full screen, saved as one PNG and copied to the clipboard, with a crop that is exact at every display scale
- Bundled LGPL FFmpeg build pinned by checksum, used for remux and verification
- Camera, audio and background pages with live previews, plus cursor and zoom pages
- Global shortcuts for start, stop and screenshot, and a first run check for camera and microphone
- App icon generated from the brand mark for every window, the installer and the tray
- Settings in two equal columns with green buttons, and an About card with the version, release date, last updated time and the computer name and system (shown only on that screen, never sent or logged)
- In-app update check from GitHub Releases: a Check for updates button, an optional check at start (off by default), a New update available pill, and an update window with the notes, size and a download progress bar. Nothing is downloaded or installed until you press Update now and then the restart. No check runs while recording, editing or exporting
- Shared session format in `@scrim/core` with a bubble keyframe list, window bounds, display ids and the edit list
- Stop now writes the finished MP4 to your recordings folder by itself. The finished page opens at once with a live preview, the video renders in the background with the percent and time left on the page and in the status bar, and a toast says where it was saved. Renders run one at a time, so you can start a new recording meanwhile. Cancel keeps the recording, a failed render shows the reason with Try again and Details, and a render that Scrim did not live to finish is offered again on the next launch

### Added

- Landing page: hero with a live auto zoom demo, eight stacking feature cards numbered 01/08 to 08/08, use cases, download, FAQ, contribute and contact sections
- Download dialog with React Hook Form and zod, system detection, and an error under each field
- Download API with origin check, honeypot, rate limit, hashed IP and release lookup
- Confirmation email for visitors, with a Support link, and a note email for the owner, both sent with Nodemailer
- Unsubscribe page and endpoint, POST only
- Floating back to top button styled as a recording, with a timer and progress ring
- Footer with the full white logo, a Show your Support button and a Built by popover with five social icons
- Header Download button at every width, and a Support button in the mobile menu
- Palette: green, butter, black and white, plus a record red for recording indicators

- Initial project documentation
- Repository development guidance
- Security reporting policy
- MIT license
- Project wiki overview
- Developer information in the README

### Changed

- External links now open in a new tab with `rel="noopener noreferrer"`
- Form errors show in red
- Footer social icons are green by default and black on hover, in a single row
- The footer legal lines are centered on phones
