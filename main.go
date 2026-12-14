package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"waystone-web/api"
	"waystone-web/config"
	"waystone-web/db"
	"waystone-web/middleware"
)

func main() {
	middleware.InitAuth()

	if err := db.Initialize(); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}
	defer db.Close()

	if err := api.InitPushKeys(); err != nil {
		log.Fatalf("Failed to set up push keys: %v", err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	db.StartBackups(ctx)
	api.StartImageCompression(ctx)
	api.StartSessionStartNotifier(ctx)
	api.StartDiscordSender(ctx)
	api.StartPushSender(ctx)

	port := os.Getenv("PORT")
	if port == "" {
		port = config.DefaultPort
	}

	api.RegisterRoutes()

	// Timeouts guard against slow clients holding connections open. ReadTimeout
	// covers the largest upload (1MB avatar); no handler streams responses. The map
	// image upload (25MB) extends its own deadlines, and so do attachments (100MB: upload, download, copy page).
	srv := &http.Server{
		Addr:              fmt.Sprintf(":%s", port),
		Handler:           api.RevalidateUnversioned(http.DefaultServeMux),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
		MaxHeaderBytes:    64 << 10,
	}

	srv.RegisterOnShutdown(api.CloseJukebox)

	go func() {
		log.Printf("Server starting on http://localhost%s\n", srv.Addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("Server error: %v", err)
		}
	}()

	<-ctx.Done()
	stop() // a second signal now kills the process immediately
	log.Println("Shutting down server")
	// Under Docker's 10s stop grace period, so db.Close still runs.
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("Server shutdown error: %v", err)
	}
}
