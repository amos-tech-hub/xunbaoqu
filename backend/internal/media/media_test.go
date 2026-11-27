package media

import "testing"

func TestValidName(t *testing.T) {
	ok := []string{
		"0123456789abcdef0123456789abcdef.png",
		"0123456789abcdef0123456789abcdef.webp",
		"banner-20261117150027.png",
		"banner-20261117150027.jpeg",
	}
	for _, name := range ok {
		if !ValidName(name) {
			t.Errorf("ValidName(%q) = false, want true", name)
		}
	}
	bad := []string{
		"",
		"../secret.png",
		"/etc/passwd",
		"0123456789abcdef0123456789abcdef.gif", // 新上传不支持 gif
		"banner-2026.png",
		"banner-20261117150027.svg",
	}
	for _, name := range bad {
		if ValidName(name) {
			t.Errorf("ValidName(%q) = true, want false", name)
		}
	}
}
