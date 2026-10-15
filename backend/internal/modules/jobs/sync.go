package jobs

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"sync"
	"time"
)

// Syncing scans each profile's mailboxes for application emails. The first
// sync looks back 60 days; later ones start a little before the last sync.
// There is no background job (the app may run serverless): the dashboard
// asks for a sync of stale mailboxes when it opens, and "Sync now" forces one.

const (
	firstSyncWindow = 60 * 24 * time.Hour
	resyncOverlap   = 48 * time.Hour
	staleAfter      = 10 * time.Minute
	maxScan         = 200 // messages per mailbox per sync
	pageSize        = 50
)

type syncError struct {
	ProfileID string `json:"profile_id"`
	MailboxID string `json:"mailbox_id"`
	Email     string `json:"email"`
	Message   string `json:"message"`
}

type syncResult struct {
	Mailboxes int         `json:"mailboxes"` // synced now
	Scanned   int         `json:"scanned"`
	Added     int         `json:"added"`
	Errors    []syncError `json:"errors"`
}

var errDisconnected = errors.New("this mailbox is no longer connected — connect it again under Call Manager → Mail")

func (m *Module) runSync(ctx context.Context, profileID string, onlyStale bool) (syncResult, error) {
	res := syncResult{Errors: []syncError{}}
	links, err := m.store.Links(ctx, profileID)
	if err != nil {
		return res, err
	}
	boxes, err := m.mail.Mailboxes(ctx)
	if err != nil {
		return res, err
	}
	byID := map[string]Mailbox{}
	for _, b := range boxes {
		byID[b.ID] = b
	}

	var (
		mu  sync.Mutex
		wg  sync.WaitGroup
		sem = make(chan struct{}, 4)
	)
	for _, l := range links {
		if onlyStale && l.LastSyncedAt != nil && time.Since(*l.LastSyncedAt) < staleAfter {
			continue
		}
		wg.Add(1)
		go func(l Link) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			box, ok := byID[l.ConnectionID]
			var scanned, added int
			started := time.Now()
			err := errDisconnected
			if ok {
				scanned, added, err = m.syncMailbox(ctx, l, box)
			}
			m.store.MarkSynced(context.WithoutCancel(ctx), l.ProfileID, l.ConnectionID, started, err)
			mu.Lock()
			defer mu.Unlock()
			res.Mailboxes++
			res.Scanned += scanned
			res.Added += added
			if err != nil {
				res.Errors = append(res.Errors, syncError{ProfileID: l.ProfileID, MailboxID: l.ConnectionID, Email: box.Email, Message: err.Error()})
			}
		}(l)
	}
	wg.Wait()
	return res, nil
}

func sentByOwner(from, owner string) bool {
	return owner != "" && strings.Contains(strings.ToLower(from), strings.ToLower(owner))
}

func (m *Module) syncMailbox(ctx context.Context, l Link, box Mailbox) (scanned, added int, err error) {
	ctx, cancel := context.WithTimeout(ctx, 45*time.Second)
	defer cancel()
	since := time.Now().Add(-firstSyncWindow)
	if l.LastSyncedAt != nil {
		since = l.LastSyncedAt.Add(-resyncOverlap)
	}
	page := ""
	for scanned < maxScan {
		list, next, err := m.mail.SearchSubjects(ctx, box.ID, searchWords, since, page, pageSize)
		if err != nil {
			return scanned, added, err
		}
		for _, msg := range list {
			scanned++
			if sentByOwner(msg.From, box.Email) {
				continue // the person's own sent mail isn't an employer's answer
			}
			st, ok := classify(msg.Subject, msg.Snippet)
			if !ok {
				continue
			}
			connID, msgID := box.ID, msg.ID
			isNew, err := m.store.AddFound(ctx, AppInput{
				ProfileID: l.ProfileID, Stage: string(st), Company: companyOf(msg.Subject, msg.From), Title: msg.Subject,
				Source: sourceOf(msg.From), OccurredAt: msg.Date, ConnectionID: &connID, MessageID: &msgID,
				Subject: msg.Subject, From: msg.From,
			})
			if err != nil {
				return scanned, added, err
			}
			if isNew {
				added++
			}
		}
		if next == "" || len(list) == 0 {
			break
		}
		page = next
	}
	if added > 0 {
		slog.Info("applications found", "mailbox", box.Email, "added", added, "scanned", scanned)
	}
	return scanned, added, nil
}
