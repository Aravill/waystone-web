package api

import (
	"fmt"
	"net/url"
	"os"
	"strings"
	"waystone-web/db"

	"github.com/SherClockHolmes/webpush-go"
)

// VAPID key pair, set by InitPushKeys at startup.
var pushPub, pushPriv string

// InitPushKeys loads the VAPID key pair from app_settings, generating and storing one on first start.
func InitPushKeys() error {
	pub, priv, err := db.GetPushVAPIDKeys()
	if err != nil {
		return err
	}
	if pub == "" || priv == "" {
		newPriv, newPub, err := webpush.GenerateVAPIDKeys()
		if err != nil {
			return fmt.Errorf("generate VAPID keys: %w", err)
		}
		if pub, priv, err = db.InitPushVAPIDKeys(newPub, newPriv); err != nil {
			return err
		}
	}
	pushPub, pushPriv = pub, priv
	return nil
}

// pushSubscriber is the VAPID contact: PUBLIC_URL when it is https, else a placeholder address
// (webpush-go adds the mailto:). No user's address is ever used.
func pushSubscriber() string {
	if u := discordConf().publicURL; strings.HasPrefix(u, "https://") {
		return u
	}
	return "push@waystone.invalid"
}

// pushEndpointOK reports whether a subscription endpoint may be stored: the server must never POST
// to an address a user typed, so only the known push services (or the E2E fake) are accepted.
func pushEndpointOK(ep string) bool {
	if len(ep) > 1024 {
		return false
	}
	if t := strings.TrimSpace(os.Getenv("PUSH_TEST_ENDPOINT")); t != "" && strings.HasPrefix(ep, t) {
		return true
	}
	u, err := url.Parse(ep)
	if err != nil || u.Scheme != "https" || u.User != nil {
		return false
	}
	if p := u.Port(); p != "" && p != "443" {
		return false
	}
	h := strings.ToLower(u.Hostname())
	if h == "fcm.googleapis.com" {
		return true
	}
	for _, suffix := range []string{".push.services.mozilla.com", ".push.apple.com", ".notify.windows.com"} {
		if strings.HasSuffix(h, suffix) {
			return true
		}
	}
	return false
}

// pushWake nudges the push sender after rows were queued.
var pushWake = make(chan struct{}, 1)

func wakePush() {
	select {
	case pushWake <- struct{}{}:
	default:
	}
}
