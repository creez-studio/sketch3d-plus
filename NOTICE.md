# Attribution & Licence

## Upstream project

This repository is a **fork / derivative work** of the Sketch3D web app by
**notebysebas** — <https://github.com/notebysebas/sketchbook-v8>.

The bulk of this project (`app/src/main/assets/www/index.html`, the icons, the
manifest and the service worker) is that author's original work, used here
essentially unchanged.

## Licence

The upstream project — and therefore this derivative — is licensed under the
**Polyform Noncommercial License 1.0.0**.

Full text: [`LICENSE.txt`](LICENSE.txt) ·
<https://polyformproject.org/licenses/noncommercial/1.0.0>
Usage clarification by the original author: [`LICENSE-USAGE.md`](LICENSE-USAGE.md)

In short:

| | |
|---|---|
| **Permitted** | Viewing, forking, modifying, self-hosting and testing for personal, educational, research or non-profit purposes. |
| **Not permitted** | Launching a commercial product, selling the software, charging for a hosted version, or any revenue-generating business use — without prior written permission from the original author. |
| **Your artwork** | You own 100% of anything you draw with the tool. The non-commercial restriction covers the *code*, not the *output*. |

If you received a copy of this software, you must also receive these terms —
that is a condition of the licence, so please keep `LICENSE.txt` alongside the
code if you pass it on.

## What was added in this fork

Three self-contained add-on modules, plus a one-line `<script>` include each in
`index.html`. No upstream application logic was modified.

| File | Purpose |
|---|---|
| `app/src/main/assets/www/refimg.js` | Reference-image system — upload PNG/JPG/WebP/GIF, place on any of the six world planes, adjust opacity / offset / size / rotation. |
| `app/src/main/assets/www/layers-plus.js` | Unlimited user-created drawing layers, with rename, show/hide and delete. |
| `app/src/main/assets/www/theme-bw.js` | Forces a strictly monochrome black-and-white theme across the UI and the 3D viewport. |
