package api

import (
	"context"
	"io"
	"log"
	"os"
	"path/filepath"
	"time"
	"waystone-web/db"
)

// imagesCompressedKey in app_settings marks that the images stored before compression existed have
// been compressed (docs/design/image-compression.md, "Migration of stored images").
const imagesCompressedKey = "images_compressed"

// StartImageCompression compresses the stored images once, in the background, by the same rules
// as an upload. It needs BACKUP_DIR: it writes a database snapshot and mirrors the uploads first,
// and deletes an original only once its copy is in the mirror.
func StartImageCompression(ctx context.Context) {
	done, err := db.GetAppSetting(imagesCompressedKey)
	if err != nil {
		log.Printf("Image compression: %v", err)
		return
	}
	if done != "" {
		return
	}
	if os.Getenv("BACKUP_DIR") == "" {
		log.Println("Stored images are not compressed: BACKUP_DIR is unset, and the originals need a backup")
		return
	}
	go compressStoredImages(ctx)
}

func compressStoredImages(ctx context.Context) {
	dir := os.Getenv("BACKUP_DIR")
	snap := filepath.Join(dir, "before-compression-"+time.Now().UTC().Format("20060102-150405")+".db")
	err := os.MkdirAll(dir, 0o755)
	if err == nil {
		err = db.Backup(snap)
	}
	if err != nil {
		log.Printf("Stored images are not compressed, the snapshot before it failed: %v", err)
		return
	}
	log.Printf("Snapshot before compressing stored images: %s", snap)
	mirror := db.MirrorUploadsNow()
	uploads, err := db.UploadDir()
	if err != nil {
		log.Printf("Image compression: %v", err)
		return
	}
	files, err := db.ImageFilesInUse()
	if err != nil {
		log.Printf("Image compression: %v", err)
		return
	}
	var converted, skipped, kept int
	var before, after int64
	for _, f := range files {
		if ctx.Err() != nil {
			log.Printf("Image compression stopped after %d file(s); it goes on at the next start", converted)
			return
		}
		if !db.UploadFileRe.MatchString(f.File) {
			skipped++
			continue
		}
		path := filepath.Join(uploads, f.File)
		data, err := os.ReadFile(path)
		if err != nil {
			log.Printf("Image compression: %s: %v", f.File, err)
			skipped++
			continue
		}
		kind := pictureImage
		if f.IsMap {
			kind = mapImageKind
		}
		out, err := compressImage(data, filepath.Ext(f.File), kind)
		if err != nil || !out.changed {
			skipped++
			continue
		}
		newFile := db.GenerateUUID() + out.ext
		if err := db.WriteUpload(newFile, func(w io.Writer) error { _, err := w.Write(out.data); return err }); err != nil {
			log.Printf("Image compression: %s: %v", f.File, err)
			skipped++
			continue
		}
		if n, err := db.ReplaceImageFile(f.File, newFile, out.width, out.height); err != nil || n == 0 {
			// Gone meanwhile (its page was deleted), or the update failed: drop the new file.
			if err != nil {
				log.Printf("Image compression: %s: %v", f.File, err)
			}
			removeCodexFiles([]string{newFile})
			skipped++
			continue
		}
		converted++
		before += int64(len(data))
		after += int64(len(out.data))
		if st, err := os.Stat(filepath.Join(mirror, f.File)); err == nil && st.Size() == int64(len(data)) {
			if err := os.Remove(path); err != nil {
				log.Printf("Image compression: could not remove %s: %v", f.File, err)
				kept++
			}
		} else {
			log.Printf("Image compression: kept the original %s, it isn't in %s", f.File, mirror)
			kept++
		}
	}
	if err := db.SetAppSetting(imagesCompressedKey, time.Now().UTC().Format(time.RFC3339)); err != nil {
		log.Printf("Image compression: %v", err)
	}
	log.Printf("Image compression: %d file(s) compressed (%.1f MB to %.1f MB), %d unchanged, %d original(s) kept",
		converted, float64(before)/(1<<20), float64(after)/(1<<20), skipped, kept)
}
