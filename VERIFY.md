# Release verification

Use a disposable profile and non-sensitive drafts. Never send test messages. Do not paste account secrets into reports.

1. Run the x64 build and check dragging, maximize, restore, resize and DPI changes. Test close-to-tray, menu Show, Hide and Quit. Launch again and check saved bounds.
2. Open Hotkeys, record Ctrl + J, edit its value, try a duplicate and then disable it. Export preferences, import them and restart. Try an invalid file and verify existing preferences survive.
3. In Privacy choose your own temporary PIN. Verify locking hides the site, a wrong PIN fails, and unlocking restores the view. Repeat on minimize and after idle. Quit while locked and relaunch. Remove the PIN using the current PIN.
4. Sign in on Instagram's official page yourself. Complete any challenges normally. Quit from the tray, restart and verify the session persists.
5. In a DM draft place the caret between two words. Try F1, F11, stacked emoji and a multiline reply. Select one word and replace it. In Mini Chat assign Insert to Toggle emoji strip and press it twice. Verify F12 inserts ✨ with the strip open and closed. Verify no send and no duplicate insertion. Enable expansion and type :gm: between words. Try IME composition.
6. Toggle Ctrl + Shift + D twice and check navigation and account access. Check feed, stories, reels, Explore, profile, back, forward, reload and fullscreen. Choose a harmless upload and cancel before posting. Verify an unrelated HTTPS link opens externally.
7. Add another profile. Confirm that the first session is absent, then switch back and check the first session remains. Test cache clearing, sign-out and removal only on a disposable profile.
8. Verify the NSIS installation and uninstall on a clean Windows VM. Test startup registration with a stable installed path.
