package obd

import (
	"fmt"
	"sort"
	"strconv"
	"strings"
)

// ─── Response parsing helpers ─────────────────────────────────────────────────
//
// The app runs the ELM327 with headers on (ATH1), so a CAN reply looks like
//
//	7E8 10 0C 43 05 00 31 00 37      ← ISO-TP first frame: 12 bytes follow
//	7E8 21 01 02 01 13 05 00 00      ← consecutive frame #1
//
// The header ("7E8") and the ISO-TP PCI bytes ("10 0C", "21") are framing,
// not data. parseMessages strips them and reassembles one payload per ECU.

// message is one complete OBD reply from one ECU, starting at the service byte.
type message struct {
	ecu  string // CAN header such as "7E8"; empty when the line had no CAN header
	can  bool   // payload was reassembled from ISO-TP frames (exact length known)
	data []byte // e.g. 43 05 00 31 00 37 ...
}

// parseMessages turns a raw ELM327 reply into per-ECU messages.
//
// Lines with a CAN header are reassembled with ISO-TP. Other lines (headers
// off, or legacy K-line/J1850 protocols) are returned as raw bytes with
// can=false, and callers search them for the service byte as before.
func parseMessages(response string) []message {
	// Cheap WiFi clones re-send stale bytes from an earlier, longer reply after
	// the prompt. Nothing valid ever follows '>', so drop it.
	if i := strings.IndexByte(response, '>'); i >= 0 {
		response = response[:i]
	}

	type partial struct {
		want int
		next byte
		buf  []byte
	}
	var out []message
	open := map[string]*partial{}
	var indexed []byte // headers-off multi-frame lines ("0: 49 02 01 ...")
	haveIndexed := false

	for _, line := range splitLines(response) {
		fields := strings.Fields(line)
		hdr, rest, ok := canHeader(fields)
		if !ok {
			if strings.HasSuffix(fields[0], ":") {
				indexed = append(indexed, parseHexLine(strings.Join(fields[1:], " "))...)
				haveIndexed = true
				continue
			}
			if b := parseHexLine(line); len(b) > 0 {
				out = append(out, message{data: b})
			}
			continue
		}

		frame, ok := strictHex(rest)
		if !ok || len(frame) == 0 {
			continue
		}
		pci := frame[0]
		switch pci >> 4 {
		case 0x0: // single frame
			n := int(pci & 0x0F)
			if n == 0 || 1+n > len(frame) {
				continue
			}
			out = append(out, message{ecu: hdr, can: true, data: frame[1 : 1+n]})
		case 0x1: // first frame
			if len(frame) < 2 {
				continue
			}
			n := int(pci&0x0F)<<8 | int(frame[1])
			p := &partial{want: n, next: 1, buf: append([]byte{}, frame[2:]...)}
			if len(p.buf) >= n {
				out = append(out, message{ecu: hdr, can: true, data: p.buf[:n]})
				continue
			}
			open[hdr] = p
		case 0x2: // consecutive frame
			p := open[hdr]
			if p == nil {
				continue
			}
			if pci&0x0F != p.next { // lost a frame: the message can't be trusted
				delete(open, hdr)
				continue
			}
			p.buf = append(p.buf, frame[1:]...)
			p.next = (p.next + 1) & 0x0F
			if len(p.buf) >= p.want {
				out = append(out, message{ecu: hdr, can: true, data: p.buf[:p.want]})
				delete(open, hdr)
			}
		}
		// 0x3 (flow control) carries no data.
	}

	if haveIndexed && len(indexed) > 0 {
		out = append(out, message{data: indexed})
	}
	return out
}

// canHeader recognises an 11-bit ("7E8") or 29-bit ("18 DA F1 10") CAN header
// and returns it with the remaining tokens.
func canHeader(fields []string) (string, []string, bool) {
	if len(fields) >= 2 && len(fields[0]) == 3 && isHex(fields[0]) {
		return fields[0], fields[1:], true
	}
	if len(fields) >= 5 && fields[0] == "18" && (fields[1] == "DA" || fields[1] == "DB") {
		return strings.Join(fields[:4], " "), fields[4:], true
	}
	return "", nil, false
}

// payloadFrom returns the part of m starting at the service byte svc followed by
// sub (when sub >= 0). CAN payloads must start there; raw lines are searched.
func payloadFrom(m message, svc byte, sub int) []byte {
	matches := func(d []byte, i int) bool {
		if d[i] != svc {
			return false
		}
		return sub < 0 || (i+1 < len(d) && d[i+1] == byte(sub))
	}
	if m.can {
		if len(m.data) > 0 && matches(m.data, 0) {
			return m.data
		}
		return nil
	}
	for i := range m.data {
		if matches(m.data, i) {
			return m.data[i:]
		}
	}
	return nil
}

// hasService reports whether any ECU in the reply answered with service byte svc.
func hasService(response string, svc byte) bool {
	for _, m := range parseMessages(response) {
		if payloadFrom(m, svc, -1) != nil {
			return true
		}
	}
	return false
}

// extractDataBytes returns the data bytes that follow the service response
// byte and PID echo, e.g. "7E8 04 41 0C 1A F8" → [0x1A, 0xF8].
func extractDataBytes(response string, serviceResp, pid uint8) ([]byte, error) {
	for _, m := range parseMessages(response) {
		if d := payloadFrom(m, serviceResp, int(pid)); d != nil && len(d) > 2 {
			return d[2:], nil
		}
	}
	return nil, fmt.Errorf("no valid response for PID 0x%02X in: %q", pid, response)
}

// extractFreezeBytes returns the data bytes of a mode 02 (freeze frame) reply
// for pid in frame, e.g. "7E8 05 42 0C 00 0E EC" → [0x0E, 0xEC]. The reply
// echoes the PID and the frame number before the data.
func extractFreezeBytes(response string, pid, frame uint8) ([]byte, error) {
	for _, m := range parseMessages(response) {
		if d := payloadFrom(m, 0x42, int(pid)); len(d) > 3 && d[2] == frame {
			return d[3:], nil
		}
	}
	return nil, fmt.Errorf("no valid freeze-frame reply for PID 0x%02X in: %q", pid, response)
}

// extractVIN reads the VIN from a Mode 09 PID 02 reply.
//
// CAN: one ISO-TP message 49 02 01 + 17 ASCII bytes.
// Legacy protocols: several lines 49 02 <seq> + 4 bytes each (plus checksum
// when headers are on), joined in sequence order.
func extractVIN(response string) string {
	type piece struct {
		seq  byte
		data []byte
	}
	var pieces []piece
	for _, m := range parseMessages(response) {
		d := payloadFrom(m, 0x49, 0x02)
		if len(d) < 4 {
			continue
		}
		if m.can || len(d)-3 >= 17 {
			return cleanVIN(d[3:])
		}
		end := 7
		if end > len(d) {
			end = len(d)
		}
		pieces = append(pieces, piece{seq: d[2], data: d[3:end]})
	}
	sort.SliceStable(pieces, func(i, j int) bool { return pieces[i].seq < pieces[j].seq })
	var all []byte
	for _, p := range pieces {
		all = append(all, p.data...)
	}
	return cleanVIN(all)
}

// cleanVIN keeps VIN characters (0-9, A-Z), dropping padding.
func cleanVIN(b []byte) string {
	var sb strings.Builder
	for _, c := range b {
		if (c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') {
			sb.WriteByte(c)
		}
	}
	vin := sb.String()
	if len(vin) > 17 {
		vin = vin[len(vin)-17:]
	}
	return vin
}

// splitLines splits the ELM327 response into individual non-empty lines.
func splitLines(response string) []string {
	raw := strings.Split(response, "\r")
	var out []string
	for _, l := range raw {
		l = strings.TrimSpace(l)
		if l == "" || l == ">" {
			continue
		}
		out = append(out, l)
	}
	return out
}

// parseHexLine parses a line of space-separated hex bytes, skipping non-hex
// tokens (like "7E8" CAN headers or frame indices like "0:").
func parseHexLine(line string) []byte {
	var out []byte
	for _, f := range strings.Fields(line) {
		f = strings.TrimSuffix(f, ":")
		if len(f) == 0 || len(f) > 2 {
			continue
		}
		v, err := strconv.ParseUint(f, 16, 8)
		if err != nil {
			continue
		}
		out = append(out, byte(v))
	}
	return out
}

// strictHex parses tokens that must all be 2-digit hex bytes.
func strictHex(tokens []string) ([]byte, bool) {
	out := make([]byte, 0, len(tokens))
	for _, t := range tokens {
		if len(t) != 2 {
			return nil, false
		}
		v, err := strconv.ParseUint(t, 16, 8)
		if err != nil {
			return nil, false
		}
		out = append(out, byte(v))
	}
	return out, true
}

func isHex(s string) bool {
	_, err := strconv.ParseUint(s, 16, 64)
	return err == nil
}
