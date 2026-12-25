# Formats, safety and limits (0.2.1)

| Format | Input | Output | Notes |
|---|---|---|---|
| JPEG / JPG | Yes | Yes | Lossy quality 1–100; transparent input is composited onto the chosen color. |
| PNG | Yes | Yes | Lossless, optional alpha; animated PNG is first frame only with opt-in. |
| WebP | Yes | Yes | Lossy quality 1–100; alpha supported; animated input is first frame only with opt-in. |
| AVIF (AV1 container) | Yes | Yes | Lossy quality 1–100; alpha supported; sequences are first-frame only if reported by the decoder. |
| TIFF | Yes | Yes | LZW output; multi-page input is first page only with opt-in. |
| GIF | Yes | No | Still image or explicitly selected first frame. No animation is exported. |
| BMP, ICO, SVG, HEIC/HEIF, RAW | No | No | Not accepted in this trial. AVIF is independently checked; its HEIF container alone does not imply HEVC/HEIC support. |

The app verifies encoder and decoder round trips locally before showing output formats. It accepts matching raster signatures only, ignores symbolic-link folder entries, and has a 96 MiB / 45 MP per-file limit. The workspace accepts up to 1,000 items, and the folder scan stops after 12,000 entries or 24 directory levels. Images are rendered as small thumbnails in the list. No image contents or conversion analytics are sent to a server.

Output defaults to stripping EXIF/XMP/IPTC and ICC. Preserving metadata can keep GPS; leave this setting off if sharing photos. Support for metadata varies by format. Color profiles are a separate opt-in. Orientation is applied to pixels before export. The app writes a temporary file in the chosen destination and publishes it under a unique name with an atomic hard link; use an NTFS output folder. Originals and pre-existing outputs are never overwritten. Cancellation never removes outputs already completed. Active jobs finish or hit their decode/encode timeout before being discarded; a forced shutdown can leave a hidden `.mezo-*.tmp` in the chosen output folder. You can remove such files after closing the app.

The app is unsigned. The ZIP build needs no installer. Do not turn off Windows protection. Packaged codec checks and the compatibility test are separate from a native Windows 10/11 hardware run.

## Processing modes added in 0.2.1

Compression leaves pixel dimensions unchanged. WebP and AVIF offer lossless or lossy output, and PNG/TIFF are lossless by default. A lossy target size searches within the selected quality limit and verifies the result on disk; it writes nothing for that image if no tested setting fits. A compressed result can be larger than its source with different settings, so the result shows the actual direction and size.

Resize supports fit inside, fill canvas with background, centered crop to fill and stretch, six presets, custom size and percentage. Manual pixel input caps at 16,000 per edge and output caps at 45 MP. Optional print density is separate from pixel size, and supported only for JPG/PNG/TIFF. A temporary lossless intermediate is used when changing print density with source metadata preservation off, to prevent carrying EXIF/GPS or other source metadata into the output.
