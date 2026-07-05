// Package elm327 implements the ELM327 AT command interface.
package elm327

// AT command constants used during initialization and operation.
const (
	CmdReset          = "ATZ\r"
	CmdEchoOff        = "ATE0\r"
	CmdLineFeedsOff   = "ATL0\r"
	CmdHeadersOn      = "ATH1\r"
	CmdAutoProtocol   = "ATSP0\r"
	CmdAdaptiveTiming = "ATAT1\r"
	CmdGetVersion     = "ATI\r"
	CmdGetProtocol    = "ATDP\r"
	CmdAllowLong      = "ATAL\r"
)
