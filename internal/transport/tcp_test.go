package transport

import (
	"bufio"
	"net"
	"testing"
	"time"
)

// fakeClone mimics the WiFi ELM327 clone's habit of re-sending stale bytes after
// the prompt, both in the same segment and as a late separate segment.
func fakeClone(t *testing.T) string {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ln.Close() })
	go func() {
		c, err := ln.Accept()
		if err != nil {
			return
		}
		defer c.Close()
		r := bufio.NewReader(c)
		_, _ = r.ReadString('\r') // ATI
		_, _ = c.Write([]byte("ELM327 v1.5\r\r>8 22 43 32\r\r>"))
		time.Sleep(10 * time.Millisecond)
		_, _ = c.Write([]byte("STALE\r\r>"))
		_, _ = r.ReadString('\r') // ATE0
		_, _ = c.Write([]byte("OK\r\r>"))
	}()
	return ln.Addr().String()
}

func TestTCPAdapterIgnoresStaleTail(t *testing.T) {
	a, err := NewTCPAdapter(fakeClone(t))
	if err != nil {
		t.Fatal(err)
	}
	defer a.Close()
	a.SetTimeout(2 * time.Second)

	if err := a.Send([]byte("ATI\r")); err != nil {
		t.Fatal(err)
	}
	got, _ := a.Receive()
	if string(got) != "ELM327 v1.5\r\r>" {
		t.Fatalf("first reply = %q", got)
	}

	time.Sleep(50 * time.Millisecond) // let the late stale segment arrive
	if err := a.Send([]byte("ATE0\r")); err != nil {
		t.Fatal(err)
	}
	got, _ = a.Receive()
	if string(got) != "OK\r\r>" {
		t.Fatalf("second reply = %q (stale bytes leaked into the next reply)", got)
	}
}

func TestParseTCPPort(t *testing.T) {
	if addr, ok := ParseTCPPort("tcp://192.168.0.10:35000"); !ok || addr != "192.168.0.10:35000" {
		t.Fatalf("got %q %v", addr, ok)
	}
	if _, ok := ParseTCPPort("/dev/cu.usbserial-0001"); ok {
		t.Fatal("serial path parsed as TCP")
	}
}
