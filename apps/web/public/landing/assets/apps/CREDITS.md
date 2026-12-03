# App icon credits

The start-page showcase renders real macOS app artwork for the sites it pins.
Every file in this folder comes from [macosicons](https://macosicons.com) — the
same provider the extension's icon resolver uses — fetched through its search
API (`POST https://api.macosicons.com/api/v1/search`, `x-api-key`, body
`{"query": "<app name>"}`).

Each icon was downloaded as the 1024px PNG inside the entry's `.icns`, then
normalised to the macOS icon grid: the visible 824px body is centred on a
1024px transparent canvas (100px margin) so every icon has the same optical
size in a row, and the result is saved at 512px webp. No recolouring, plate,
ring or drop shadow is added.

Brand artwork remains the trademark of its owner and is used here only to
depict the site it belongs to. Uploader credit follows the API's `uploadedBy`
and `credit` fields.

| File | App | Source entry | Official | Credit |
| --- | --- | --- | --- | --- |
| `figma.webp` | Figma | [macOSicons](https://macosicons.com/#/u/macOSicons) | yes | [figma.com](https://www.figma.com/) |
| `slack.webp` | Slack | [macOSicons](https://macosicons.com/#/u/macOSicons) | yes | [slack.com](https://slack.com) |
| `linear.webp` | Linear | [Brad Kins](https://macosicons.com/#/u/Brad%20Kins) | no | [bradkinsbeats.com](https://bradkinsbeats.com) |
| `notion.webp` | Notion | [patrickplaggenborg](https://macosicons.com/#/u/patrickplaggenborg) | no | Patrick Plaggenborg |
| `raycast.webp` | Raycast | [macOSicons](https://macosicons.com/#/u/macOSicons) | yes | [raycast.com](https://www.raycast.com/) |
| `spotify.webp` | Spotify | [zabriskije](https://macosicons.com/#/u/zabriskije) | no | [Zabriskije/macOS-Icons](https://github.com/Zabriskije/macOS-Icons) |
| `github.webp` | GitHub | [zabriskije](https://macosicons.com/#/u/zabriskije) | no | [Zabriskije/MacOS-Icons](https://github.com/Zabriskije/MacOS-Icons) |
| `loom.webp` | Loom | [macOSicons](https://macosicons.com/#/u/macOSicons) | yes | [loom.com](https://loom.com) |
| `dropbox.webp` | Dropbox | [macOSicons](https://macosicons.com/#/u/macOSicons) | yes | [dropbox.com](https://www.dropbox.com) |

The page thumbnails in `../thumbs/` are separate browser captures of each
site's public homepage, not macosicons artwork.
