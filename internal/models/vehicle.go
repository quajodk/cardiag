package models

// Vehicle holds decoded vehicle information.
type Vehicle struct {
	VIN   string `json:"vin"`
	Year  int    `json:"year"`
	Make  string `json:"make"`
	Model string `json:"model"`
}
