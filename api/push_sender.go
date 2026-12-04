package api

import (
	"context"
	"errors"
	"io"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"
	"waystone-web/db"
	"waystone-web/models"

	"github.com/SherClockHolmes/webpush-go"
)

const pushGiveUp = time.Hour

// pushHTTP never follows redirects: a push service answering with one is not trusted to send us elsewhere.
var pushHTTP = &http.Client{
	Timeout:       30 * time.Second,
	CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
}

// StartPushSender drains push_outbox in id order until ctx is done. It wakes when rows are queued
// and every 30 seconds (retries), and prunes stale rows hourly.
func StartPushSender(ctx context.Context) {
	go func() {
		ticker := time.NewTicker(30 * time.Second)
		defer ticker.Stop()
		var lastPrune time.Time
		for {
			drainPushOutbox(ctx)
			if time.Since(lastPrune) >= time.Hour {
				lastPrune = time.Now()
				if err := db.PrunePushOutbox(time.Now().UTC().Add(-pushGiveUp).Format(time.RFC3339)); err != nil {
					log.Printf("push outbox prune: %v", err)
				}
			}
			select {
			case <-ctx.Done():
				return
			case <-pushWake:
			case <-ticker.C:
			}
		}
	}()
}

func drainPushOutbox(ctx context.Context) {
	for ctx.Err() == nil {
		row, err := db.NextPushOutbox(time.Now().UTC().Format(time.RFC3339))
		if err != nil {
			log.Printf("push outbox: %v", err)
			return
		}
		if row == nil {
			return
		}
		handlePushRow(ctx, *row)
	}
}

func handlePushRow(ctx context.Context, row models.PushOutboxRow) {
	sendCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	resp, err := webpush.SendNotificationWithContext(sendCtx, []byte(row.Payload), &webpush.Subscription{
		Endpoint: row.Endpoint,
		Keys:     webpush.Keys{Auth: row.Auth, P256dh: row.P256dh},
	}, &webpush.Options{
		HTTPClient:      pushHTTP,
		Subscriber:      pushSubscriber(),
		TTL:             86400,
		VAPIDPublicKey:  pushPub,
		VAPIDPrivateKey: pushPriv,
	})
	if resp != nil {
		io.Copy(io.Discard, io.LimitReader(resp.Body, 64<<10))
		resp.Body.Close()
	}
	if ctx.Err() != nil {
		return // shutting down: leave the row queued
	}
	pushSettle(row, resp, err)
}

// pushSettle records the outcome of one send attempt.
func pushSettle(row models.PushOutboxRow, resp *http.Response, err error) {
	now := time.Now().UTC()
	if err == nil && resp != nil {
		switch {
		case resp.StatusCode >= 200 && resp.StatusCode < 300:
			if e := db.PushDelivered(row.ID, row.SubscriptionID, now.Format(time.RFC3339)); e != nil {
				log.Printf("push outbox: %v", e)
			}
			return
		case resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusGone:
			// The browser dropped the subscription: forget the device and its queued pushes.
			if _, e := db.DeletePushSubscription(row.SubscriptionID, ""); e != nil {
				log.Printf("push outbox: %v", e)
			}
			return
		case resp.StatusCode == http.StatusTooManyRequests:
			wait := pushRetryAfter(resp, now)
			if wait <= 0 {
				wait = discordBackoff[0]
			}
			if e := db.RetryPushOutbox(row.ID, row.Attempts, now.Add(wait).Format(time.RFC3339)); e != nil {
				log.Printf("push outbox: %v", e)
			}
			return
		case resp.StatusCode >= 400 && resp.StatusCode < 500:
			log.Printf("push: dropped a push, the service answered %d", resp.StatusCode)
			pushDrop(row)
			return
		}
		err = errors.New("push service answered " + strconv.Itoa(resp.StatusCode))
	}
	if errors.Is(err, webpush.ErrMaxPadExceeded) || err != nil && resp == nil && pushPermanent(err) {
		log.Printf("push: dropped a push: %v", err)
		pushDrop(row)
		return
	}
	// Network error or 5xx: retry with backoff until the row is too old.
	attempts := row.Attempts + 1
	if created, perr := time.Parse(time.RFC3339, row.CreatedAt); perr == nil && now.Sub(created) >= pushGiveUp {
		log.Printf("push: gave up on a push after an hour: %v", err)
		pushDrop(row)
		return
	}
	idx := attempts - 1
	if idx >= len(discordBackoff) {
		idx = len(discordBackoff) - 1
	}
	if e := db.RetryPushOutbox(row.ID, attempts, now.Add(discordBackoff[idx]).Format(time.RFC3339)); e != nil {
		log.Printf("push outbox: %v", e)
	}
}

// pushPermanent reports errors that retrying cannot fix (bad stored keys, bad endpoint).
func pushPermanent(err error) bool {
	msg := err.Error()
	for _, s := range []string{"illegal base64", "invalid", "unsupported protocol scheme", "malformed", "decode"} {
		if strings.Contains(strings.ToLower(msg), s) {
			return true
		}
	}
	return false
}

func pushDrop(row models.PushOutboxRow) {
	if e := db.DeletePushOutbox(row.ID); e != nil {
		log.Printf("push outbox: %v", e)
	}
}

// pushRetryAfter reads Retry-After as seconds or an HTTP date; 0 when missing or unreadable.
func pushRetryAfter(resp *http.Response, now time.Time) time.Duration {
	v := resp.Header.Get("Retry-After")
	if v == "" {
		return 0
	}
	if n, err := strconv.Atoi(v); err == nil && n > 0 {
		return time.Duration(n) * time.Second
	}
	if t, err := http.ParseTime(v); err == nil {
		return t.Sub(now)
	}
	return 0
}
