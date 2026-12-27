# MIZAN Quick Lookup (Chrome / Edge, Manifest V3)

Select text on any page, right-click, choose **Verify with MIZAN**, then open the extension to see the
scholar-verified verdict, its primary sources and a link to the evidence card.

## Permissions

| Permission | Why |
|---|---|
| `contextMenus` | The "Verify with MIZAN" menu item |
| `activeTab` | Read the text you selected, only when you use the menu |
| `storage` | Your MIZAN address (sync) and the last result (session only) |
| optional host access | Requested for the single MIZAN address you enter in Settings |

The extension has no content scripts, does not read pages on its own and sends only the selected text.

## Install

Easiest: download `mizan-chrome-extension.zip` from the `/extension` page of any MIZAN deployment, unzip it, then load the folder unpacked as below. That package already contains the site's address.

## Build from source

```bash
pnpm --filter @mizan/extension build
```

Open `chrome://extensions` (or `edge://extensions`), enable Developer mode, choose **Load unpacked** and
select `extension/dist`. Then open the extension's Settings and enter your MIZAN address.
