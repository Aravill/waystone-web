package api

import (
	"bytes"
	"encoding/binary"
	"errors"
	"image"
	"image/jpeg"
	"image/png"
	"sync"

	"golang.org/x/image/draw"
)

// Image compression (docs/design/image-compression.md): uploaded pictures, map images and Discord
// event covers are stored as JPEG when that is smaller, scaled down to a cap, with their metadata
// removed. GIFs are never touched.

// imageKind says how large a stored image of one kind may be.
type imageKind struct {
	maxSide   int // long edge after compression
	maxPixels int // refused above this, before decoding
	label     string
}

var (
	pictureImage = imageKind{maxSide: 2560, maxPixels: 50_000_000, label: "50"}
	mapImageKind = imageKind{maxSide: 6000, maxPixels: 100_000_000, label: "100"}
	coverImage   = imageKind{maxSide: 2560, maxPixels: 50_000_000, label: "50"}
)

const jpegQuality = 82

// compressMu keeps one decode at a time in the process (uploads and the migration), so two big
// images never sit in memory together.
var compressMu sync.Mutex

var errTooManyPixels = errors.New("too many pixels")

// compressedImage is what to store: data with the extension ext (".jpg", ".png", ".webp" or
// ".gif") and the stored size. changed is false when data is the input unchanged.
type compressedImage struct {
	data          []byte
	ext           string
	width, height int
	changed       bool
}

// compressImage applies the rules of the design doc to an image of the given extension (as sniffed).
func compressImage(data []byte, ext string, kind imageKind) (compressedImage, error) {
	cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return compressedImage{}, err
	}
	keep := compressedImage{data: data, ext: ext, width: cfg.Width, height: cfg.Height}
	if ext == ".gif" {
		return keep, nil
	}
	if cfg.Width*cfg.Height > kind.maxPixels {
		return compressedImage{}, errTooManyPixels
	}
	orientation := 1
	if ext == ".jpg" {
		orientation = jpegOrientation(data)
	}

	compressMu.Lock()
	defer compressMu.Unlock()
	src, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return compressedImage{}, err
	}
	src = asRGBA(src)
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	resize := w > kind.maxSide || h > kind.maxSide
	if resize {
		if w >= h {
			w, h = kind.maxSide, max(1, h*kind.maxSide/b.Dx())
		} else {
			w, h = max(1, w*kind.maxSide/b.Dy()), kind.maxSide
		}
	}
	stripped := func() compressedImage {
		out := stripImageMetadata(data, ext)
		keep.data, keep.changed = out, len(out) != len(data)
		return keep
	}

	if !isOpaque(src) {
		// A JPEG can't hold transparency: keep it, or shrink it as a PNG if that is smaller.
		if !resize {
			return stripped(), nil
		}
		var buf bytes.Buffer
		if err := (&png.Encoder{CompressionLevel: png.BestCompression}).Encode(&buf, scaleImage(src, w, h)); err != nil {
			return compressedImage{}, err
		}
		if buf.Len() >= len(data) {
			return stripped(), nil
		}
		return compressedImage{data: buf.Bytes(), ext: ".png", width: w, height: h, changed: true}, nil
	}

	img := src
	if resize {
		img = scaleImage(src, w, h)
	}
	if orientation > 1 {
		img = orient(img, orientation)
	}
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, img, &jpeg.Options{Quality: jpegQuality}); err != nil {
		return compressedImage{}, err
	}
	if !resize && orientation <= 1 && buf.Len() >= len(data) {
		return stripped(), nil
	}
	ob := img.Bounds()
	return compressedImage{data: buf.Bytes(), ext: ".jpg", width: ob.Dx(), height: ob.Dy(), changed: true}, nil
}

// asRGBA turns an opaque NRGBA (the same bytes) into an RGBA, so the scaler and the JPEG encoder
// take their fast paths; other images that have no fast path are copied into an RGBA.
func asRGBA(m image.Image) image.Image {
	switch t := m.(type) {
	case *image.RGBA, *image.YCbCr, *image.Gray:
		return m
	case *image.NRGBA:
		if t.Opaque() {
			return &image.RGBA{Pix: t.Pix, Stride: t.Stride, Rect: t.Rect}
		}
		return m
	}
	b := m.Bounds()
	dst := image.NewNRGBA(b)
	draw.Draw(dst, b, m, b.Min, draw.Src)
	return asRGBA(dst)
}

func isOpaque(m image.Image) bool {
	if o, ok := m.(interface{ Opaque() bool }); ok {
		return o.Opaque()
	}
	b := m.Bounds()
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			if _, _, _, a := m.At(x, y).RGBA(); a != 0xffff {
				return false
			}
		}
	}
	return true
}

func scaleImage(src image.Image, w, h int) image.Image {
	dst := image.NewRGBA(image.Rect(0, 0, w, h))
	draw.CatmullRom.Scale(dst, dst.Bounds(), src, src.Bounds(), draw.Src, nil)
	return dst
}

// orient applies an EXIF orientation (2-8) to an opaque image.
func orient(src image.Image, o int) image.Image {
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	dw, dh := w, h
	if o >= 5 {
		dw, dh = h, w
	}
	rgba, ok := src.(*image.RGBA)
	if !ok || b.Min != (image.Point{}) {
		rgba = image.NewRGBA(image.Rect(0, 0, w, h))
		draw.Draw(rgba, rgba.Bounds(), src, b.Min, draw.Src)
	}
	dst := image.NewRGBA(image.Rect(0, 0, dw, dh))
	for y := 0; y < h; y++ {
		row := rgba.Pix[y*rgba.Stride:]
		for x := 0; x < w; x++ {
			var dx, dy int
			switch o {
			case 2:
				dx, dy = w-1-x, y
			case 3:
				dx, dy = w-1-x, h-1-y
			case 4:
				dx, dy = x, h-1-y
			case 5:
				dx, dy = y, x
			case 6:
				dx, dy = h-1-y, x
			case 7:
				dx, dy = h-1-y, w-1-x
			case 8:
				dx, dy = y, w-1-x
			default:
				dx, dy = x, y
			}
			copy(dst.Pix[dy*dst.Stride+dx*4:dy*dst.Stride+dx*4+4], row[x*4:x*4+4])
		}
	}
	return dst
}

// jpegOrientation reads the EXIF orientation tag (1-8) of a JPEG, or 1 without one.
func jpegOrientation(data []byte) int {
	for _, seg := range jpegSegments(data) {
		if seg.marker != 0xE1 || len(seg.body) < 14 || string(seg.body[:6]) != "Exif\x00\x00" {
			continue
		}
		t := seg.body[6:]
		var bo binary.ByteOrder
		switch string(t[:2]) {
		case "II":
			bo = binary.LittleEndian
		case "MM":
			bo = binary.BigEndian
		default:
			return 1
		}
		ifd := int(bo.Uint32(t[4:8]))
		if ifd < 8 || ifd+2 > len(t) {
			return 1
		}
		n := int(bo.Uint16(t[ifd:]))
		for i := 0; i < n; i++ {
			e := ifd + 2 + i*12
			if e+12 > len(t) {
				return 1
			}
			if bo.Uint16(t[e:]) == 0x0112 {
				if v := int(bo.Uint16(t[e+8:])); v >= 1 && v <= 8 {
					return v
				}
				return 1
			}
		}
		return 1
	}
	return 1
}

type jpegSegment struct {
	marker byte
	start  int // offset of the 0xFF
	end    int // offset after the segment
	body   []byte
}

// jpegSegments lists the marker segments before the scan data; nil if the file isn't laid out
// as expected.
func jpegSegments(data []byte) []jpegSegment {
	if len(data) < 4 || data[0] != 0xFF || data[1] != 0xD8 {
		return nil
	}
	var segs []jpegSegment
	i := 2
	for i+4 <= len(data) {
		if data[i] != 0xFF {
			return nil
		}
		m := data[i+1]
		if m == 0xFF { // fill byte
			i++
			continue
		}
		if m == 0xDA || m == 0xD9 { // start of scan, end of image: the rest is image data
			return segs
		}
		n := int(binary.BigEndian.Uint16(data[i+2:]))
		if n < 2 || i+2+n > len(data) {
			return nil
		}
		segs = append(segs, jpegSegment{marker: m, start: i, end: i + 2 + n, body: data[i+4 : i+2+n]})
		i += 2 + n
	}
	return nil
}

// stripImageMetadata removes EXIF, XMP and text metadata without re-encoding (JPEG APP1 and APP13;
// PNG eXIf, tEXt, zTXt and iTXt; WebP EXIF and XMP). Anything it can't parse is returned as is.
func stripImageMetadata(data []byte, ext string) []byte {
	switch ext {
	case ".jpg":
		segs := jpegSegments(data)
		if segs == nil {
			return data
		}
		var out bytes.Buffer
		out.Write(data[:2])
		pos := 2
		for _, s := range segs {
			out.Write(data[pos:s.start])
			if s.marker != 0xE1 && s.marker != 0xED {
				out.Write(data[s.start:s.end])
			}
			pos = s.end
		}
		out.Write(data[pos:])
		return out.Bytes()
	case ".png":
		if len(data) < 8 || string(data[:8]) != "\x89PNG\r\n\x1a\n" {
			return data
		}
		var out bytes.Buffer
		out.Write(data[:8])
		for i := 8; i < len(data); {
			if i+12 > len(data) {
				return data
			}
			n := int(binary.BigEndian.Uint32(data[i:]))
			end := i + 12 + n
			if n < 0 || end > len(data) {
				return data
			}
			switch string(data[i+4 : i+8]) {
			case "eXIf", "tEXt", "zTXt", "iTXt":
			default:
				out.Write(data[i:end])
			}
			i = end
		}
		return out.Bytes()
	case ".webp":
		if len(data) < 12 || string(data[:4]) != "RIFF" || string(data[8:12]) != "WEBP" {
			return data
		}
		var out bytes.Buffer
		out.Write(data[:12])
		for i := 12; i < len(data); {
			if i+8 > len(data) {
				return data
			}
			n := int(binary.LittleEndian.Uint32(data[i+4:]))
			end := i + 8 + n + n%2
			if n < 0 || end > len(data) {
				return data
			}
			switch string(data[i : i+4]) {
			case "EXIF", "XMP ":
			case "VP8X":
				chunk := append([]byte(nil), data[i:end]...)
				if len(chunk) > 8 {
					chunk[8] &^= 0x08 | 0x04 // EXIF and XMP flags
				}
				out.Write(chunk)
			default:
				out.Write(data[i:end])
			}
			i = end
		}
		b := out.Bytes()
		binary.LittleEndian.PutUint32(b[4:], uint32(len(b)-8))
		return b
	}
	return data
}
