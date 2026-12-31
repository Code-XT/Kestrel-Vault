# Kestrel Vault

An encrypted wallet for payment cards, bank details, ID documents, loyalty cards and tickets. Everything stays on the phone: there's no account and no server.

## Features

- **13 item types with their own fields**: payment card, bank account, ID document, loyalty & membership, insurance, flight, train, bus, movie, concert, sports, event, other. Add custom fields of any kind: text, code, password, PIN, date, phone or email.
- **Masking where it matters.** Card numbers, CVVs, PINs, account numbers, IBANs and document numbers are masked by default (`•••• 1111`). Ticket and pass details (seat, gate, booking ref) are never masked. You can change masking for any single field.
- **Items look like the real thing.** Cards render as a card face with the network detected from the number, a chip, the holder name and expiry. Tickets render as a boarding-pass style stub with the route (`SFO → LIS`), date, time and seat.
- **Scan to fill in.** On-device OCR (ML Kit) reads the card number, expiry and holder from a photo. The card number has to pass the Luhn check, so random digit runs aren't picked up.
- **Barcodes.** Scan QR, PDF417, Aztec, Code 128, EAN and more with the camera, or type the code in. A full-screen *Present* mode turns brightness up and keeps the screen awake at the gate or till.
- **A wallet, not a list.** Cards, IDs and tickets stand in pockets you can pull them out of. Tap a pocket to see it as a list. Each kind of card has its own printed design.
- **Light and dark.** Follows the phone, or pick one in Settings. Barcodes stay black on white either way, so scanners can read them.
- **Up next and expiry.** The next ticket sits on top of the wallet; today's and tomorrow's show the gate, seat and a one-tap code. Cards and IDs that are expiring or expired are flagged.
- **Fast search** across names, routes, venues, booking refs and a card's last 4 digits. Masked values are never searchable.
- **Star, filter and group** your items: Cards / IDs / Tickets / Starred.
- **Encrypted backups** to Google Drive (hidden app folder) or to a `.kvault` file you can share anywhere. Photos are included. Restoring merges with what's on the phone and never deletes anything.

## Security model

| Layer | What it does |
|---|---|
| Vault key | A 256-bit random key stored in the iOS Keychain or Android Keystore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`). It never leaves the device. |
| Session | After biometric or passcode unlock, the key is kept in memory. On lock it is zero-filled, decrypted items, photos and the image cache are cleared, and the navigation stack is unmounted. |
| Records | Each item, **including its title and category**, is sealed with AES-256-GCM using a fresh IV and the item id as AAD. A ciphertext copied onto another row fails to decrypt. The database holds only `id, updated_at, cipher, iv`. |
| Photos | Re-encoded (which strips EXIF and GPS), sealed to `<id>.enc` with AAD, and the plaintext temp files are deleted. Photos of sensitive items aren't decrypted until you tap to reveal. |
| Auto-lock | Locks instantly or after 30 s, 1 min or 5 min in the background. While the system camera, a picker or the share sheet is open, the grace period is stretched to 2 min, never switched off. A privacy shield covers the app-switcher snapshot. |
| Screen capture | Screenshots and recording are blocked by default (FLAG_SECURE on Android). |
| Clipboard | Copied secrets are wiped after 20, 45 or 90 s, and on lock, but only if the clipboard still holds the value Kestrel put there. |
| Reveal | Optionally asks for biometrics again before showing or copying a masked value. Revealed values hide themselves again after a delay. |
| Backups | PBKDF2-SHA256 (600k iterations, stored in the file so it can be raised later) followed by AES-256-GCM. The file header is bound as AAD. The passphrase must be at least 10 characters and is entered twice. |
| Android | `allowBackup=false`. RECORD_AUDIO and storage permissions are blocked. |

**Upgrading from 1.x:** at the first unlock, every 1.x record is converted to the new format, the plaintext photos 1.x left in the cache are encrypted, and the old table (which held titles in plaintext) is dropped and the database vacuumed. A record that can't be read is left in place rather than deleted. Backups made with 1.x can still be restored.

## Development

Native modules (quick-crypto, ML Kit, Google Sign-In) mean the app needs a development build. It won't run in Expo Go.

```bash
npm install
npx expo prebuild --clean  # native deps changed in 2.0; or: eas build --profile development
npm run android            # / npm run ios
npm test                   # domain + crypto + backup tests (Node crypto stands in for quick-crypto)
npm run typecheck
npm run lint
```

### Google Drive backup setup

1. In Google Cloud, create OAuth clients: **Web** (required), **Android** (package `com.kestrelvault.app` plus your signing SHA-1), and **iOS** if you ship iOS.
2. Enable the Drive API. The only scope used is `drive.appdata`.
3. Put the web and iOS client IDs in `App.tsx`, and the iOS URL scheme in `app.json`.

## Layout

```
src/
  domain/      pure logic: types, categories, field kinds & masking, card networks,
               dates, item summaries/search, OCR parsing, 1.x migration  (unit-tested)
  services/    crypto, keystore, storage (SQLite), encrypted images, backup format,
               Drive/file transport, biometrics, clipboard, OCR, migration
  store/       sessionStore (lock state, settings), vaultStore (decrypted items + summaries)
  hooks/       auto-lock & privacy, reveal timers, lazy image decryption
  components/  Wallet (pockets), CardFace, CardArt, TicketView, TicketStub, BarcodeView, FieldRow/FieldEditor, … and ui/ kit
  screens/     Lock, Home, Detail, Editor, Present, Settings
```
