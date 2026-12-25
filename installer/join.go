// Rebuilds a known, content-verified Setup from adjacent parts. No network or shell.
package main

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
)

var expectedHash, totalBytes, volumeCount string

const volumeSize int64 = 24 * 1024 * 1024

func restore(input, output string) (result error) {
	total, err := strconv.ParseInt(totalBytes, 10, 64)
	if err != nil || total < 1 {
		return errors.New("Invalid setup size.")
	}
	count, err := strconv.Atoi(volumeCount)
	if err != nil || count != int((total-1)/volumeSize)+1 {
		return errors.New("Invalid setup parts count.")
	}
	target, err := os.OpenFile(output, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return errors.New("Cannot open a temporary location for Setup.")
	}
	defer func() {
		if err := target.Close(); result == nil && err != nil {
			result = err
		}
		if result != nil {
			_ = os.Remove(output)
		}
	}()
	sum := sha256.New()
	w := io.MultiWriter(target, sum)
	for i := 1; i <= count; i++ {
		name := fmt.Sprintf("Setup-data-%02d.bin", i)
		piece, err := os.Open(filepath.Join(input, name))
		if err != nil {
			return fmt.Errorf("Missing %s. Extract every Setup file to the same folder.", name)
		}
		want := volumeSize
		if i == count {
			want = total - int64(i-1)*volumeSize
		}
		stat, err := piece.Stat()
		if err != nil || !stat.Mode().IsRegular() || stat.Size() != want {
			_ = piece.Close()
			return fmt.Errorf("Invalid file size for %s. Download it again.", name)
		}
		n, err := io.Copy(w, io.LimitReader(piece, want+1))
		_ = piece.Close()
		if err != nil || n != want {
			return fmt.Errorf("Could not read %s or write Setup. Check disk space.", name)
		}
	}
	if tex := hex.EncodeToString(sum.Sum(nil)); tex != expectedHash {
		return errors.New("Setup integrity check failed. Download the files again.")
	}
	return target.Sync()
}

func main() {
	if len(os.Args) != 3 {
		fmt.Fprintln(os.Stderr, "Invalid Setup arguments.")
		os.Exit(2)
	}
	if err := restore(os.Args[1], os.Args[2]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
