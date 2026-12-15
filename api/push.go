package api

import (
	"encoding/json"
	"fmt"
	"log"
	"net/url"
	"os"
	"strings"
	"time"
	"waystone-web/db"
	"waystone-web/models"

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

// pushPayload is what the service worker shows; url is the recipient's own link.
type pushPayload struct {
	Title string `json:"title"`
	Body  string `json:"body"`
	URL   string `json:"url"`
	Tag   string `json:"tag"`
}

func pushPayloadJSON(p pushPayload) string {
	b, _ := json.Marshal(p)
	return string(b)
}

// queuePush mirrors a just-written batch of inbox notifications into the push outbox, one push per
// device of each recipient whose toggle for the type's group is on. The text is rendered once.
func queuePush(actorID string, typ models.NotificationType, batch []models.Notification) {
	group := discordGroup(typ)
	if group == "" || len(batch) == 0 {
		return
	}
	ids := make([]string, 0, len(batch))
	for _, n := range batch {
		ids = append(ids, n.UserID)
	}
	targets, err := db.GetPushTargets(ids)
	if err != nil {
		log.Printf("push %s: %v", typ, err)
		return
	}
	if len(targets) == 0 {
		return
	}
	body := notificationText(batch[0], actorName(actorID), plainStyle)
	if r := []rune(body); len(r) > 1000 {
		body = string(r[:1000])
	}
	title := batch[0].Data["campaign_title"]
	if title == "" {
		title = "Waystone"
	}
	now := time.Now().UTC().Format(time.RFC3339)
	var rows []models.PushOutboxRow
	for _, n := range batch {
		t, ok := targets[n.UserID]
		if !ok {
			continue
		}
		on := group == "always" ||
			(group == "sessions" && t.Toggles.Sessions) ||
			(group == "signups" && t.Toggles.Signups) ||
			(group == "characters" && t.Toggles.Characters) ||
			(group == "consent" && t.Toggles.Consent)
		if !on {
			continue
		}
		payload := pushPayloadJSON(pushPayload{Title: title, Body: body, URL: notificationURL(n), Tag: n.ID})
		for _, sid := range t.SubscriptionIDs {
			rows = append(rows, models.PushOutboxRow{SubscriptionID: sid, Payload: payload, NextAttemptAt: now, CreatedAt: now})
		}
	}
	if len(rows) == 0 {
		return
	}
	if err := db.EnqueuePush(rows); err != nil {
		log.Printf("push %s: %v", typ, err)
		return
	}
	wakePush()
}
