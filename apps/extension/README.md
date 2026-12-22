# Spots Extension

Spots is a local-only MV3 browser dashboard (new-tab replacement and speed dial) for Chrome and Firefox.
The app icon is the two diagonal glass bars (`public/icon/spots-icon-dark.svg` is the source of truth;
the PNG set in the same folder is generated from it).

The visible name changed from kTab to Spots; internal identifiers (storage and IndexedDB keys, the
Firefox gecko id, backup-format ids and the `@ktab/ui` workspace package) intentionally did not, so
existing saves, backups and installs keep loading unchanged.
