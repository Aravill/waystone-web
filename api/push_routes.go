package api

import (
	"crypto/ecdh"
	"encoding/base64"
	"log"
	"net/http"
	"strings"
	"time"
	"waystone-web/db"
	"waystone-web/middleware"
	"waystone-web/models"
)

// HandlePushRoutes dispatches /api/push and /api/push/... (behind AuthMiddleware).
func HandlePushRoutes(w http.ResponseWriter, r *http.Request) {
	userID, _ := r.Context().Value("user_id").(string)
	sub := strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/push"), "/")
	switch {
	case sub == "" && r.Method == http.MethodGet:
		getPush(w, userID)
	case sub == "key" && r.Method == http.MethodGet:
		writeJSON(w, http.StatusOK, map[string]string{"public_key": pushPub})
	case sub == "subscriptions" && r.Method == http.MethodPost:
		postPushSubscription(w, r, userID)
	case strings.HasPrefix(sub, "subscriptions/") && r.Method == http.MethodDelete:
		deletePushSubscription(w, userID, strings.TrimPrefix(sub, "subscriptions/"))
	case sub == "status" && r.Method == http.MethodPost:
		postPushStatus(w, r, userID)
	case sub == "toggles" && r.Method == http.MethodPut:
		putPushToggles(w, r, userID)
	case sub == "test" && r.Method == http.MethodPost:
		postPushTest(w, userID)
	case sub == "" || sub == "key" || sub == "subscriptions" || sub == "status" || sub == "toggles" || sub == "test" || strings.HasPrefix(sub, "subscriptions/"):
		writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
	default:
		writeJSONError(w, http.StatusNotFound, "not found")
	}
}

func pushDeviceJSON(p models.PushSubscription) map[string]string {
	return map[string]string{"id": p.ID, "label": p.Label, "created_at": p.CreatedAt, "last_ok_at": p.LastOKAt}
}

func getPush(w http.ResponseWriter, userID string) {
	subs, err := db.GetPushSubscriptions(userID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load devices")
		return
	}
	toggles, err := db.GetPushToggles(userID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load settings")
		return
	}
	devices := make([]map[string]string, 0, len(subs))
	for _, s := range subs {
		devices = append(devices, pushDeviceJSON(s))
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{"devices": devices, "toggles": toggles})
}

// pushKey decodes a browser key (base64url, padding optional, standard base64 as a fallback).
func pushKey(s string) []byte {
	s = strings.TrimRight(strings.TrimSpace(s), "=")
	if b, err := base64.RawURLEncoding.DecodeString(s); err == nil {
		return b
	}
	if b, err := base64.RawStdEncoding.DecodeString(s); err == nil {
		return b
	}
	return nil
}

func postPushSubscription(w http.ResponseWriter, r *http.Request, userID string) {
	var req struct {
		Endpoint string `json:"endpoint"`
		Keys     struct {
			P256dh string `json:"p256dh"`
			Auth   string `json:"auth"`
		} `json:"keys"`
	}
	if !codexDecode(w, r, 8<<10, &req) {
		return
	}
	if !pushEndpointOK(req.Endpoint) {
		writeJSONError(w, http.StatusBadRequest, "bad_endpoint")
		return
	}
	p256dh, auth := pushKey(req.Keys.P256dh), pushKey(req.Keys.Auth)
	if len(p256dh) != 65 || len(auth) != 16 {
		writeJSONError(w, http.StatusBadRequest, "bad_keys")
		return
	}
	if _, err := ecdh.P256().NewPublicKey(p256dh); err != nil {
		writeJSONError(w, http.StatusBadRequest, "bad_keys")
		return
	}
	saved, created, err := db.SavePushSubscription(models.PushSubscription{
		UserID:   userID,
		Endpoint: req.Endpoint,
		P256dh:   base64.RawURLEncoding.EncodeToString(p256dh),
		Auth:     base64.RawURLEncoding.EncodeToString(auth),
		Label:    deviceLabel(r.UserAgent()),
	})
	if err != nil {
		log.Printf("push subscribe: %v", err)
		writeJSONError(w, http.StatusInternalServerError, "failed to save the device")
		return
	}
	bindPushDevice(w, r, saved.ID)
	status := http.StatusOK
	if created {
		status = http.StatusCreated
	}
	writeJSON(w, status, map[string]interface{}{"device": pushDeviceJSON(saved)})
}

// bindPushDevice remembers the device in the login's cookie session, so logging out stops it.
// It must run before the response is written (it sets a cookie).
func bindPushDevice(w http.ResponseWriter, r *http.Request, id string) {
	if err := middleware.SetSessionValue(w, r, "push_sub", id); err != nil {
		log.Printf("push: bind device to session: %v", err)
	}
}

func postPushStatus(w http.ResponseWriter, r *http.Request, userID string) {
	var req struct {
		Endpoint string `json:"endpoint"`
	}
	if !codexDecode(w, r, 8<<10, &req) {
		return
	}
	sub, err := db.GetPushSubscriptionByEndpoint(req.Endpoint)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to check the device")
		return
	}
	if sub == nil || sub.UserID != userID {
		writeJSON(w, http.StatusOK, map[string]interface{}{"subscribed": false})
		return
	}
	bindPushDevice(w, r, sub.ID)
	writeJSON(w, http.StatusOK, map[string]interface{}{"subscribed": true, "id": sub.ID})
}

func deletePushSubscription(w http.ResponseWriter, userID, id string) {
	ok, err := db.DeletePushSubscription(id, userID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to remove the device")
		return
	}
	if !ok {
		writeJSONError(w, http.StatusNotFound, "device not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func putPushToggles(w http.ResponseWriter, r *http.Request, userID string) {
	// A field missing from the body keeps its stored value.
	t, err := db.GetPushToggles(userID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load settings")
		return
	}
	if !codexDecode(w, r, 4<<10, &t) {
		return
	}
	if err := db.SetPushToggles(userID, t); err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to save")
		return
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{"toggles": t})
}

func postPushTest(w http.ResponseWriter, userID string) {
	subs, err := db.GetPushSubscriptions(userID)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to load devices")
		return
	}
	if len(subs) == 0 {
		writeJSONError(w, http.StatusConflict, "no_devices")
		return
	}
	now := time.Now().UTC().Format(time.RFC3339)
	rows := make([]models.PushOutboxRow, 0, len(subs))
	for _, s := range subs {
		payload := pushPayloadJSON(pushPayload{Title: "Waystone", Body: "Test notification from Waystone. Push works.", URL: "/profile/notifications", Tag: "test-" + db.GenerateUUID()})
		rows = append(rows, models.PushOutboxRow{SubscriptionID: s.ID, Payload: payload, NextAttemptAt: now, CreatedAt: now})
	}
	if err := db.EnqueuePush(rows); err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to queue the test")
		return
	}
	wakePush()
	writeJSON(w, http.StatusOK, map[string]int{"devices": len(rows)})
}

// deviceLabel turns a User-Agent into "Chrome on Android" and the like.
func deviceLabel(ua string) string {
	has := func(s string) bool { return strings.Contains(ua, s) }
	browser := ""
	switch {
	case has("Edg/") || has("EdgA/") || has("EdgiOS/"):
		browser = "Edge"
	case has("SamsungBrowser"):
		browser = "Samsung Internet"
	case has("OPR/"):
		browser = "Opera"
	case has("Firefox/") || has("FxiOS"):
		browser = "Firefox"
	case has("CriOS") || has("Chrome/"):
		browser = "Chrome"
	case has("Safari/"):
		browser = "Safari"
	case has("iPhone") || has("iPad"):
		browser = "Safari"
	}
	os := ""
	switch {
	case has("iPhone"):
		os = "iPhone"
	case has("iPad"):
		os = "iPad"
	case has("Android"):
		os = "Android"
	case has("Windows"):
		os = "Windows"
	case has("Macintosh"):
		os = "Mac"
	case has("CrOS"):
		os = "ChromeOS"
	case has("Linux"):
		os = "Linux"
	}
	switch {
	case browser != "" && os != "":
		return browser + " on " + os
	case browser != "":
		return browser
	case os != "":
		return "A browser on " + os
	}
	return "A browser"
}
