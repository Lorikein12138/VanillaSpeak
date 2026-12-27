# Host chrome toolbar example

This schema v3 open skin demonstrates compact, host-owned recovery buttons. The skin declares the anchor, appearance and tokens in its [source](./host-chrome-toolbar/). The [importable package](./host-chrome-toolbar.wskin) requires VanillaSpeak 0.3.4 or later. Its author is WebSpeak Community and its license is AGPL-3.0-only.

Run `npm run skin:host-chrome:build` to rebuild the three documentation examples. Import the toolbar package through Extension Preferences and allow third-party extensions. Check the voice header after connecting to a server with the application library available. The default connection page keeps the host’s separate header, so the example uses the floating recovery capsule on that page. Skinned layouts can provide their own in-scope home and voice header anchors.

The grouped `host.recovery` slot uses `mode: "toolbar"`, `appearance: "icon"`, and an ordered anchor list. The two actions retain localized names while using transparent backgrounds, 22px height and 16px icons. When both the toolbar and application library are available, the toolbar owns the library entry. The floating capsule keeps the library entry if its anchor fails. Extension Preferences and revocation remain available through the host.

Hide the anchor, restore it and check that the toolbar docks again. Press Ctrl+Alt+Shift+R (⌘+⌥+⇧+R on macOS) to open the full-text capsule and focus its first action. Press Escape to return to the controls for the current layout. Check narrow viewports and localized accessible names.

See the [skin development guide](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/blob/v0.3.6/docs/SKIN_DEVELOPMENT.md) for separate built-in and library slots and the declarative app rail.
