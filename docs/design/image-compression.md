# Image compression

Uploaded images are often phone photos or large PNG exports. They cost bandwidth on every page
view and disk on the data volume and in the backup mirror. From now on the server compresses
every uploaded image it stores (page pictures, map images, Discord event covers) and, once, the
images already stored.

## What is compressed

| Upload | Route | Long-edge cap | Pixel limit |
|---|---|---|---|
| Page picture | `POST /api/codices/pages/{id}/pictures` | 2560 px | 50 MP |
| Map image | `POST /api/codices/pages/{id}/images` | 6000 px | 100 MP |
| Discord event cover | `POST /api/admin/discord/games/{id}/cover` | 2560 px | 50 MP |

- **Codex attachments are never touched**: they are downloads and keep their exact bytes, even
  when they are images.
- **GIFs are never touched**, still or animated: stored exactly as uploaded, with today's checks
  (`gifFramesFit`, 16384 px a side). The pixel limit does not apply to them (they are never
  decoded in full).
- All three routes keep going through the shared `receiveCodexImage`; the kind of upload picks
  the cap and the limit.

## Rules for one image

1. **Pixel limit before decoding.** `image.DecodeConfig` reads the size from the header; above
   the limit the upload is refused (400): "The image is too large (over 50 megapixels); scale it
   down first." (100 for maps). The 16384 px a side limit stays.
2. **One at a time.** A process-wide lock serialises decoding and encoding (uploads and the
   migration share it), so two big uploads can't double the memory.
3. **Orientation.** A JPEG's EXIF orientation (1-8) is applied to the pixels before anything
   else; Go's decoder ignores it. Width and height stored in the row are the oriented ones.
4. **Transparency.** If any pixel is not fully opaque (PNG or WebP with real alpha), the image
   can't become a JPEG:
   - within the cap: the original is kept (metadata stripped, below);
   - over the cap: it is downscaled and stored as PNG (Go can't write WebP), but only if that
     PNG is smaller than the upload; otherwise the original is kept as is.
5. **Opaque images** (any PNG, JPEG or WebP without alpha): downscaled to the cap if larger
   (CatmullRom from `golang.org/x/image/draw`), encoded as JPEG at quality 82.
6. **Keep whichever is smaller.** If nothing had to change (within the cap, no rotation needed)
   and the JPEG is not smaller than the upload, the original is kept. When the image had to be
   downscaled or rotated the re-encoded file is used.
7. **Metadata is always stripped.** Re-encoding drops EXIF/XMP by itself. A kept original has
   its metadata removed byte for byte, without re-encoding: JPEG `APP1` (EXIF, XMP) and `APP13`
   segments; PNG `eXIf`, `tEXt`, `zTXt`, `iTXt` chunks; WebP `EXIF` and `XMP ` chunks (and their
   `VP8X` flags). A JPEG whose orientation isn't 1 is never kept as an original (rule 6), so
   dropping its EXIF can't turn it sideways. ICC colour profiles stay in kept originals; a
   re-encoded file loses them (rare for uploads; acceptable).
8. The stored file's extension follows what was stored (`.jpg`, `.png`, `.webp`), as today.

Why JPEG: the build has no cgo, and pure-Go WebP/AVIF encoders don't exist in the standard or
`golang.org/x` libraries, so JPEG is the only well-compressing format Go writes. Decoding WebP
uses `golang.org/x/image/webp`, already a dependency.

## Names, dimensions and text

- The picture's `name` (what `![[photo.png]]` refers to) stays as uploaded; only the stored
  `file` changes, so `![[photo.png]]` may point at a `.jpg` file. Nothing derives behaviour from
  the name's extension: serving uses the file's extension, the attachment fallback only applies
  when no picture of that name exists.
- `width`/`height` in `page_images`/`map_images` are the stored file's, so the lightbox shows the
  stored size ("photo.png · 2560×1920"). Map pins and scales are fractions of the image, so a
  smaller map keeps them in place.
- Copying a page duplicates the stored files as they are (already compressed).

## Errors and messages

- Over the pixel limit: 400 with the message above.
- Anything that fails while compressing (a decoder error on a file whose header was fine)
  refuses the upload: 400 "the image could not be read".
- The help text (English and Czech) mentions that large pictures are scaled down and stored as
  JPEG, and that location data is removed.
- The 25 MB upload limit and the 8 MB cover limit are unchanged; the cover limit is checked after
  compression, so a 12 MB cover photo now goes in.

## Migration of stored images (once)

A background job, started from `main.go` after the server is up, converts the images already
stored, then sets `app_settings` `images_compressed` so it never runs again.

- **Only with `BACKUP_DIR`.** Without it (local dev) the job does nothing and logs why (the flag
  is not set, so it runs once `BACKUP_DIR` is set).
- **Before converting** it writes a DB snapshot `before-compression-….db` to `BACKUP_DIR` and runs
  a mirror pass (`mirrorUploads`). If the snapshot fails, nothing is converted.
- **What:** every distinct file referenced by `page_images.file`, `map_images.file` (empty `file`
  rows skipped) and `campaigns.discord_event_cover`, processed with the same rules as an upload
  for its kind (a file used by a map row uses the map cap and limit). GIFs, files over the pixel
  limit and files that would not change are skipped. Removed pictures and old map images in the
  history are converted too, so history and restore keep working.
- **Per file:** compress into a new random name, then in one transaction point every row using the
  old file at the new one (and update `width`/`height` in its rows). If no row uses it any more
  (deleted meanwhile), the new file is removed. A kept original with only its metadata stripped
  also gets a new name (files are immutable; browsers cache them for a year).
- **Originals:** deleted only when a same-sized copy is in `BACKUP_DIR/uploads`; otherwise kept
  and logged. The mirror never deletes, so the originals stay there.
- **Logging:** one summary line (files converted, skipped, MB before and after).
- A crash midway is harmless: every finished file is already consistent, the flag isn't set, and
  the next start resumes (converting a JPEG twice at quality 82 is skipped by rule 6 when it no
  longer shrinks; at worst one more generation).
- **Before deploying:** run the build against a copy of the latest `./backups` snapshot plus its
  uploads mirror and compare file counts and total size before and after.

## Configuration

No env vars. Caps, limits and quality are constants in `api/image_compress.go`.

## Tests

- E2E (`e2e/codices.spec.js`): upload a 3000-px-wide noisy PNG as a picture and get a `.jpg`
  file 2560 px wide back, smaller than the upload. Existing picture, map and cover specs keep
  passing (their tiny PNGs are kept as is).

*Later:* a display-size copy (≤1600 px) for pictures shown in page text, with the full image only
in the lightbox: a second file per picture, so a new column, renderer, copy, delete and backup
changes.
