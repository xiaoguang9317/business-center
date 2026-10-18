package images

import (
	"bytes"
	"errors"
	"testing"
)

func TestCheck(t *testing.T) {
	png := append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, 64)...)
	jpeg := append([]byte{0xFF, 0xD8, 0xFF, 0xE0}, make([]byte, 64)...)
	gif := append([]byte("GIF89a"), make([]byte, 64)...)
	webp := append([]byte("RIFF\x00\x00\x00\x00WEBPVP8 "), make([]byte, 64)...)
	for name, data := range map[string][]byte{"png": png, "jpeg": jpeg, "gif": gif, "webp": webp} {
		if _, err := check(data); err != nil {
			t.Errorf("%s: %v", name, err)
		}
	}
	svg := []byte(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`)
	if _, err := check(svg); !errors.Is(err, ErrType) {
		t.Errorf("svg: got %v, want ErrType", err)
	}
	if _, err := check(nil); !errors.Is(err, ErrEmpty) {
		t.Errorf("empty: got %v", err)
	}
	big := append(png, bytes.Repeat([]byte{0}, MaxBytes)...)
	if _, err := check(big); !errors.Is(err, ErrTooLarge) {
		t.Errorf("big: got %v, want ErrTooLarge", err)
	}
}
