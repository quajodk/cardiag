// Package database provides SQLite-backed data stores.
package database

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"

	_ "modernc.org/sqlite"
)

// openOrCreate opens a SQLite database file. If the dtc table doesn't exist,
// the provided seed SQL is executed to create and populate the schema.
func openOrCreate(dbPath string, seedSQL string) (*sql.DB, error) {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, fmt.Errorf("create db dir: %w", err)
	}

	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		return nil, fmt.Errorf("open sqlite %s: %w", dbPath, err)
	}

	// Check if the dtc table already exists.
	var count int
	row := db.QueryRow("SELECT count(*) FROM sqlite_master WHERE type='table' AND name='dtc'")
	_ = row.Scan(&count)

	if count == 0 && seedSQL != "" {
		if _, err := db.Exec(seedSQL); err != nil {
			_ = db.Close()
			return nil, fmt.Errorf("seed db: %w", err)
		}
	}

	return db, nil
}
