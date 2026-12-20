// Game detail page. Relies on campaigns.js (loaded first) for CAMPAIGN_TYPES, TYPE_ICON_PATHS,
// campaignStatusClass, userAvatarHtml, escapeHtml, renderMarkdown and getDefaultTimezone, and on
// characters.js for characterStatusHtml. Poll helpers (groupPolls, pollRangeLabel, pollConfirmWarning, sessionRoster,
// pluralCount) are in campaigns.js.

// A blank record-session form. attendees holds ticked user ids; former holds ex-players kept on an edited session.
function emptyForm() {
    return { date: '', start: '', end: '', timezone: '', attendees: [], guests: [], guestDraft: '', former: [], error: '' };
}

window.gamePage = function () {
    return {
        displayName: window.waystoneCachedName || 'User',
        isAdmin: false,
        currentUserId: '',
        gameId: '',
        campaign: null,
        loading: true,
        notFound: false,
        showAll: false,
        taleOpen: false, // phones fold a long tale to three lines
        taleCanFold: false,
        replyHeld: null, // the phone reply block's row once you replied in it: it stays until you close it
        selectedId: null, // a session id from upcoming or played, or 'poll:{id}' for a poll's Ahead row; null shows the company
        panelOpened: false, // the first load picks the opening selection, later loads keep it
        recording: false,
        editingId: '',
        editingManual: true, // false while editing the attendance of a calendar session
        form: emptyForm(),
        busy: false, // an action request is in flight
        loadError: '',
        loadSeq: 0,
        messageTimer: null,
        messageVisible: false,
        messageText: '',
        messageType: '',
        confirmDialog: { open: false, title: '', message: '', confirmLabel: '', danger: true, resolve: null },
        picker: { open: false, loading: false, busy: false, characters: [], selected: '', creating: false, form: { name: '' }, error: '' },
        noteDlg: { open: false, text: '', error: '', busy: false }, // a quick note for the game's codex
        menuFor: '', // the played session whose "..." menu is open
        codexBook: null, // the game's codex as the Codices home sends it (name, excerpt, page_count, latest), for its book
        entryDlg: { open: false, session: null, name: '', error: '', busy: false }, // naming a session before its journal page is made
        schedule: null, // the game's repeating poll (DM only)
        ...repeatDialogMixin(),
        ...signedUpDialogMixin(),
        ...campaignEditMixin(), // Edit game and Sign-ups open over this page
        ...signupsDialogMixin(),
        codexAccess: false,
        view: 'game', // 'content' on /games/{id}/content
        consent: null, // GET /api/consent: the catalog and the viewer's own answers
        table: null, // GET /api/campaigns/{id}/consent: everyone's answers (DM, players, admins)
        filterLow: false,
        filterMay: false,
        contentDlg: { open: false, ticked: {}, error: '', busy: false },

        async init() {
            try {
                const userResponse = await fetch('/auth/current-user');
                if (!userResponse.ok) {
                    window.location.href = '/login.html';
                    return;
                }
                const user = await userResponse.json();
                this.displayName = user.display_name || user.username;
                this.isAdmin = (user.roles || []).includes('admin');
                this.currentUserId = user.user_id || user.id || '';
                this.codexAccess = user.codex_access === true;
            } catch (error) {
                console.error('Auth check failed:', error);
                window.location.href = '/login.html';
                return;
            }
            this.gameId = decodeURIComponent(location.pathname.split('/')[2] || '');
            this.view = location.pathname.split('/')[3] === 'content' ? 'content' : 'game';
            const onResize = () => this.measureTale();
            const onKey = (event) => this.onNoteKey(event);
            // The header polls /api/jukebox/live and tells the page, so the button follows the game going on or off air.
            const onLive = (event) => {
                if (!this.campaign) return;
                const g = (event.detail || []).find((x) => x.campaign_id === this.campaign.id);
                this.campaign.jukebox = { live: !!g, paused: !!(g && g.paused) };
            };
            window.addEventListener('resize', onResize);
            document.addEventListener('keydown', onKey);
            window.addEventListener('jukebox:live', onLive);
            this._cleanup = () => {
                window.removeEventListener('resize', onResize);
                document.removeEventListener('keydown', onKey);
                window.removeEventListener('jukebox:live', onLive);
            };
            await this.load();
            if (this.view === 'content' && this.campaign) {
                if (this.showContentTab) {
                    await this.loadConsentData();
                } else {
                    this.view = 'game'; // nothing to show here
                    history.replaceState(null, '', '/games/' + encodeURIComponent(this.gameId) + location.search);
                }
            }
            this.loadSchedule();
            if (new URLSearchParams(location.search).get('updated') === '1') {
                this.showMessage('Game updated', 'success');
                history.replaceState(null, '', location.pathname);
            }
            if (new URLSearchParams(location.search).get('character') === '1') {
                history.replaceState(null, '', location.pathname);
                if (this.isPlayer && this.acceptsCharacters) this.openPicker();
            }
            if (this.campaign && this.view === 'content' && new URLSearchParams(location.search).get('edit') === '1') {
                history.replaceState(null, '', location.pathname);
                this.openContent();
            }
            if (this.campaign && this.view === 'content' && new URLSearchParams(location.search).get('edit') === '1') {
                history.replaceState(null, '', location.pathname);
                this.openContent();
            }
            if (this.campaign) this.openLinked(new URLSearchParams(location.search));
            // ?dialog=edit|signups (notification links, old Games page links): the dialog opens over this page.
            const dialog = new URLSearchParams(location.search).get('dialog');
            if (dialog) {
                history.replaceState(null, '', location.pathname);
                if (this.campaign && dialog === 'edit' && this.campaign.can_manage) this.openEditModal(this.campaign.id);
                else if (this.campaign && dialog === 'signups' && this.isDM) this.openSignupsModal(this.campaign.id, this.campaign.title);
            }
        },

        // Turbo swaps the page away (turbo-glue.js): its window/document listeners go with it.
        destroy() {
            this._cleanup?.();
        },

        // Notification links: ?company=1 shows the company; ?session= and ?poll= come from the calendar, which
        // sends on anyone who is neither the DM nor a player.
        openLinked(params) {
            const sessionId = params.get('session'), pollId = params.get('poll');
            if (!sessionId && !pollId && params.get('company') !== '1') return;
            history.replaceState(null, '', location.pathname);
            if (!sessionId && !pollId) {
                this.showCompany();
                this.revealPanel();
                return;
            }
            const is = (s) => pollId ? s.poll_id === pollId : s.id === sessionId;
            const ahead = this.upcoming.find(is);
            const index = ahead || pollId ? -1 : this.played.findIndex(is);
            if (ahead) {
                this.pick(this.rowIdFor(ahead));
            } else if (index >= 0) {
                // A played session has no panel: show its row and put focus on it.
                if (index >= 5) this.showAll = true;
                this.$nextTick(() => {
                    const row = document.querySelectorAll('.game-row')[this.played.slice(0, this.showAll ? undefined : 5).findIndex(is)];
                    scrollIntoViewIfHidden(row);
                    row?.querySelector('.game-entry')?.focus({ preventScroll: true });
                });
            } else {
                this.showMessage(pollId && !this.isMember ? "Only the game's DM and players can see its polls."
                    : pollId ? 'This poll is no longer open.'
                    : "That session isn't shown here. It may have been cancelled, or only the game's DM and players can see it.", 'error');
            }
        },

        async load() {
            const seq = ++this.loadSeq; // an older response must not overwrite a newer one
            try {
                const response = await fetch(`/api/campaigns/${encodeURIComponent(this.gameId)}`);
                if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) {
                    window.location.href = '/login.html';
                    return;
                }
                const data = await response.json();
                if (seq !== this.loadSeq) return;
                if (response.status === 404) {
                    this.notFound = true;
                    this.loadError = '';
                    this.campaign = null;
                    return;
                }
                if (!response.ok) {
                    this.loadError = data.error || 'Failed to load game';
                    return;
                }
                // Session times are the viewer's, not the game's.
                localizeSessions(data.upcoming_sessions);
                localizeSessions(data.played_sessions);
                localizeSession(data.next_session);
                this.campaign = data;
                if (!this.panelOpened) {
                    // Like the calendar: open on the first session awaiting a reply, otherwise on the company.
                    this.panelOpened = true;
                    const owed = this.upcoming.find((s) => this.awaitsMe(s));
                    this.selectedId = owed ? this.rowIdFor(owed) : null;
                } else if (this.selectedId && !this.selectedUpcoming && !this.selectedPoll) {
                    // A poll that is down to one date is an ordinary row now
                    const left = this.selectedId.startsWith('poll:') ? this.upcoming.find((s) => s.poll_id === this.selectedId.slice(5)) : null;
                    this.selectedId = left ? left.id : null;
                }
                this.notFound = false;
                this.loadError = '';
                this.loadBook(seq);
                this.$nextTick(() => this.measureTale());
                document.title = 'Waystone - ' + (this.campaign.title || 'Game');
            } catch (error) {
                if (seq === this.loadSeq) this.loadError = 'Could not load the game: ' + error.message;
            } finally {
                if (seq === this.loadSeq) this.loading = false;
            }
        },

        // Hooks for the shared Edit game and Sign-ups dialogs (campaigns.js).
        get editingCampaign() { return this.campaign; },
        dialogCampaign(id) { return this.campaign && this.campaign.id === id ? this.campaign : null; },
        afterCampaignChange() { return this.load(); },
        avatarHtml(user, link = true) { return userAvatarHtml(user, link); },

        get isDM() {
            return !!this.currentUserId && this.campaign?.dm === this.currentUserId;
        },
        get isPlayer() {
            return (this.campaign?.players || []).includes(this.currentUserId);
        },
        get isMember() {
            return this.isDM || this.isPlayer;
        },
        // The jukebox only exists while the game is Ongoing: the DM broadcasts, players and followers listen.
        get jukeboxRole() {
            if (this.campaign?.status !== 'Ongoing') return '';
            if (this.isDM) return 'dm';
            return this.isPlayer || this.campaign.is_following ? 'listener' : '';
        },
        get jukeboxLive() {
            return !!this.campaign?.jukebox?.live;
        },
        get jukeboxPaused() {
            return !!this.campaign?.jukebox?.paused;
        },
        openJukebox() {
            window.open('/games/' + encodeURIComponent(this.campaign.id) + '/jukebox', 'waystone-jukebox', 'popup,width=440,height=640');
        },
        get statusClass() {
            return campaignStatusClass(this.campaign?.status);
        },
        get typeInfo() {
            return CAMPAIGN_TYPES.find((t) => t.value === this.campaign?.type) || CAMPAIGN_TYPES.find((t) => t.value === 'Campaign');
        },
        get typeIconPaths() {
            return TYPE_ICON_PATHS[this.typeInfo.value] || '';
        },
        get descriptionHtml() {
            return renderMarkdown(this.campaign?.description);
        },
        get upcoming() {
            return this.campaign?.upcoming_sessions || [];
        },
        get played() {
            return this.campaign?.played_sessions || [];
        },
        // Entries written for sessions that were played; the cancelled ones are listed apart.
        get journalCount() {
            return this.played.filter((s) => s.journal).length;
        },
        get cancelledEntries() {
            return this.campaign?.journal_cancelled || [];
        },
        // The journal is a codex page: anyone with Edit on the game's codex starts it.
        get canWriteJournal() {
            return !!(this.campaign && this.campaign.codex && this.campaign.codex.can_edit);
        },
        // A game without a codex has no journal; its DM is told how to get one.
        get journalHint() {
            return !!(this.campaign && !this.campaign.codex && this.campaign.can_manage);
        },
        get journalPending() {
            return this.campaign?.journal_pending || 0;
        },
        get visibleSessions() {
            return this.showAll ? this.played : this.played.slice(0, 5);
        },
        get selectedUpcoming() {
            return this.recording ? null : this.upcoming.find((s) => s.id === this.selectedId) || null;
        },
        // Ahead rows: each Confirmed session, and each poll of several upcoming dates as one row at its first date.
        // A poll with one date is an ordinary session row.
        get aheadRows() {
            const polls = groupPolls(this.upcoming);
            const rows = [];
            for (const s of this.upcoming) {
                const dates = s.status === 'Suggested' ? polls[s.poll_id] : null;
                if (!dates || dates.length < 2) rows.push({ kind: 'session', id: s.id, s, dates: [s] });
                else if (dates[0].id === s.id) rows.push({ kind: 'poll', id: 'poll:' + s.poll_id, pollId: s.poll_id, dates });
            }
            return rows;
        },
        rowIdFor(s) {
            return this.aheadRows.find((r) => r.dates.some((d) => d.id === s.id))?.id || s.id;
        },
        get selectedPoll() {
            return this.recording ? null : this.aheadRows.find((r) => r.kind === 'poll' && r.id === this.selectedId) || null;
        },
        // x-for over a short list gives the panel a named session or poll without repeating the getter.
        // multi: the poll chrome (range heading, one card round the dates); pollId: a Suggested date's poll, for "+ Add a date".
        get upcomingGroups() {
            if (this.selectedPoll) return [{ key: this.selectedPoll.id, pollId: this.selectedPoll.pollId, multi: true, sessions: this.selectedPoll.dates }];
            const s = this.selectedUpcoming;
            return s ? [{ key: s.id, pollId: s.status === 'Suggested' ? s.poll_id : '', multi: false, sessions: [s] }] : [];
        },
        // The Ahead row the viewer owes a reply on (a session, or a poll with a date they haven't answered):
        // the phone layout shows it right under the lede, with a reply row per date.
        // A row you replied in stays (to double-check the dates) until you close it, even once every date has a reply.
        get replyRow() {
            const held = this.replyHeld && this.aheadRows.find((r) => r.id === this.replyHeld);
            return held || this.aheadRows.find((r) => r.dates.some((d) => this.awaitsMe(d))) || null;
        },
        get replyDone() {
            return !!this.replyRow && !this.replyRow.dates.some((d) => this.awaitsMe(d));
        },
        replyInBlock(participation, d) {
            this.replyHeld = this.replyRow?.id || null;
            this.reply(participation, d);
        },
        // The DM, then each player with how many played sessions they attended.
        get company() {
            const total = this.played.length;
            const attended = (id) => this.played.filter((s) => s.attendees.some((a) => a.id === id)).length;
            const rows = (this.campaign?.dm_user ? [{ user: this.campaign.dm_user, dm: true, detail: 'Dungeon master', character: null }] : []);
            return rows.concat((this.campaign?.player_users || []).map((u) => ({
                user: u, dm: false, detail: total > 0 ? `${attended(u.id)} of ${total}` : '',
                character: this.campaign?.player_characters?.[u.id] || null
            })));
        },
        // Characters: only games with a known system take them, only players pick one, never the DM.
        get acceptsCharacters() {
            return !!this.campaign?.accepts_characters;
        },
        get myCharacter() {
            return this.campaign?.current_user_character || null;
        },
        get characterNudge() {
            return !!this.campaign?.character_nudge;
        },
        get canPickCharacter() {
            return this.isPlayer && !this.isDM && this.acceptsCharacters;
        },
        // Everyone who can be ticked in the record form: the DM, the players, and former players already on the session.
        get formPeople() {
            const list = this.campaign?.dm_user ? [this.campaign.dm_user] : [];
            return list.concat(this.campaign?.player_users || [], this.form.former);
        },
        get formTitle() {
            return !this.editingId ? 'Record a past session' : this.editingManual ? 'Edit a past session' : 'Edit attendance';
        },
        get today() {
            const d = new Date();
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        },
        get seatsLabel() {
            const max = parseInt(this.campaign?.desired_player_count, 10) || 0;
            const taken = (this.campaign?.players || []).length;
            return `${taken} / ${max > 0 ? max : '∞'} seats, sign-ups ${this.campaign?.sign_ups_open ? 'open' : 'closed'}`;
        },
        get signupStatus() {
            return this.campaign?.current_user_signup_status || '';
        },
        get unansweredCount() {
            return this.isPlayer ? (parseInt(this.campaign?.unanswered_sessions_count, 10) || 0) : 0;
        },
        get pendingNotice() {
            if (this.unansweredCount > 0) return this.unansweredCount === 1 ? 'A poll awaits your reply' : `${this.unansweredCount} polls await your reply`;
            if (this.pendingCount > 0) return `${this.pendingCount} sign-up${this.pendingCount === 1 ? '' : 's'} to review`;
            if (this.characterNudge) return 'Choose your character';
            return '';
        },
        // The character nudge is the notice itself (it has no other cause), so it carries the button.
        get noticeIsCharacterNudge() {
            return this.characterNudge && this.unansweredCount === 0 && this.pendingCount === 0;
        },
        get pendingCount() {
            return this.isDM ? (parseInt(this.campaign?.pending_signups_count, 10) || 0) : 0;
        },

        // Dates are set in the text face: "Fri, Oct 30, 2026", "Fri, Nov 13", "Friday, Nov 20".
        formatDate(dateStr) {
            return parseDateLocal(dateStr).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
        },
        formatShort(dateStr) {
            return formatShortDate(dateStr);
        },
        formatHeading(dateStr, withYear = false) {
            return parseDateLocal(dateStr).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}) });
        },
        // Fold the tale on phones only when it is longer than three lines.
        measureTale() {
            const el = document.getElementById('taleText');
            if (!el || !window.matchMedia('(max-width: 900px)').matches) { this.taleCanFold = false; return; }
            // Measure unfolded, then put the fold back
            const folded = el.classList.contains('is-folded');
            el.classList.remove('is-folded');
            const overflows = el.scrollHeight > parseFloat(getComputedStyle(el).lineHeight) * 3 + 2;
            if (folded) el.classList.add('is-folded');
            this.taleCanFold = overflows;
        },
        // Times use an en dash here; the calendar spec pins the hyphen form there.
        timeRange(s) {
            if (!s.time) return '';
            return s.duration > 0 ? `${s.time}–${getSessionEndTime(s)}` : s.time;
        },
        sessionMeta(s) {
            let meta = s.time ? timeWithZone(this.timeRange(s), s) : 'Time not recorded';
            if (s.time && s.duration > 0) meta += `, ${getDurationLabel(s)}`;
            return meta;
        },
        upcomingTime(s) {
            return s.time ? timeWithZone(this.timeRange(s), s) : 'Time not recorded';
        },
        playedTime(s) {
            return s.time ? timeWithZone(this.timeRange(s), s) : 'Time not recorded';
        },
        // Ahead rows: "3 yes, 1 no reply" (members only; zero counts are left out).
        aheadCounts(s) {
            const c = getSessionCounts(s);
            return [[c.accepted, 'yes'], [c.tentative, 'maybe'], [c.declined, 'no'], [c.awaiting, 'no reply']]
                .filter(([n]) => n > 0).map(([n, word]) => `${n} ${word}`).join(', ');
        },
        // The viewer's own reply on an Ahead row, with a glyph so colour never carries it alone.
        aheadMine(s) {
            if (!this.isPlayer) return '';
            const p = s.current_user_participation;
            if (p === 'Accepted') return REPLY_GLYPHS.accepted + ' ' + replyWord(p);
            if (p === 'Tentative') return '? ' + replyWord(p);
            if (p === 'Declined') return REPLY_GLYPHS.declined + ' ' + replyWord(p);
            return this.awaitsMe(s) ? 'Your reply?' : 'No reply yet';
        },
        aheadMineClass(s) {
            const p = s.current_user_participation;
            return p === 'Accepted' ? 'reply-accepted' : p === 'Tentative' ? 'reply-tentative' : p === 'Declined' ? 'reply-nay' : this.awaitsMe(s) ? 'is-you' : 'reply-none';
        },
        // The viewer's state on an Ahead row: a session as above; a poll says "Your reply?" until every date is answered.
        aheadRowMine(r) {
            if (r.kind === 'session') return this.aheadMine(r.s);
            return this.isPlayer ? (this.pollAwaitsMe(r) ? 'Your reply?' : 'Replied') : '';
        },
        aheadRowMineClass(r) {
            if (r.kind === 'session') return this.aheadMineClass(r.s);
            return this.pollAwaitsMe(r) ? 'is-you' : 'reply-none';
        },
        pollAwaitsMe(r) {
            return r.dates.some((d) => this.awaitsMe(d));
        },
        // "Poll, 3 dates, Dec 11–16, awaiting your reply"
        aheadPollLabel(r) {
            const parts = ['Poll', pluralCount(r.dates.length, 'date'), pollRangeLabel(r.dates)];
            if (this.pollAwaitsMe(r)) parts.push('awaiting your reply');
            return parts.join(', ');
        },
        // Phone reply block: "18:00–22:00 CET, proposed by ♛ X. 1 yes, 3 no reply."; a poll: "3 dates, proposed by ♛ X."
        replyBlockMeta(r) {
            const dm = this.campaign?.dm_user?.display_name || 'the DM';
            if (r.kind === 'poll') return `${pluralCount(r.dates.length, 'date')}, proposed by ♛ ${dm}.`;
            const counts = this.aheadCounts(r.s);
            return `${this.upcomingTime(r.s)}, proposed by ♛ ${dm}.${counts ? ' ' + counts + '.' : ''}`;
        },
        // The DM is marked in the name too, not by colour alone.
        attendeeName(u) {
            return (u.display_name || u.name || 'Unknown') + (u.id === this.campaign?.dm ? ' (DM)' : '') + (u.character ? ` as ${u.character.name}` : '');
        },
        rosterName(u) {
            return u.display_name || u.name || 'Unknown';
        },
        guestLetter(name) {
            return (name.match(/[\p{L}\p{N}]/u)?.[0] || '?').toUpperCase();
        },
        awaitsMe(s) {
            return this.isPlayer && s.status === 'Suggested' && !s.current_user_participation;
        },
        // Tally, candidate mark and roster are member-only: a visitor's data carries no replies.
        getTally(s) {
            return getTally(s);
        },
        isStrongCandidate(s) {
            return this.isMember && isStrongCandidate(s);
        },
        getCandidateNote(s) {
            return getCandidateNote(s);
        },
        replyGlyph(kind) {
            return REPLY_GLYPHS[kind] || '';
        },
        cellLabel(s) {
            const parts = [`${s.status} session`, this.formatShort(s.date)];
            if (s.time) parts.push(this.upcomingTime(s));
            if (this.isMember) {
                const c = getSessionCounts(s);
                parts.push(`${c.accepted} yes, ${c.tentative} maybe, ${c.declined} no, ${c.awaiting} no reply yet`);
            }
            if (this.isStrongCandidate(s)) parts.push('strong candidate');
            if (this.awaitsMe(s)) parts.push('awaiting your reply');
            return parts.join(', ');
        },
        // The codex page of a journal row (j.page_id); the slug is filled in when the page loads.
        journalUrl(j, tail = '') {
            return `/codices/p/${encodeURIComponent(j.page_id)}/journal${tail}`;
        },
        // The session's name, if its page title has one: "{game}: 2026-03-14 – The Dark Waystone".
        journalName(j) {
            return journalNameOf(j.title);
        },
        cancelledLabel(c) {
            const name = this.journalName(c);
            return this.formatDate(c.date) + (name ? ': ' + name : '');
        },
        // Asks for the session's name before its journal page is made.
        writeEntry(s) {
            if (this.busy) return;
            this.entryDlg = { open: true, session: s, name: '', error: '', busy: false };
            this.$nextTick(() => this.$refs.entryName && this.$refs.entryName.focus());
        },
        closeEntry() {
            if (!this.entryDlg.busy) this.entryDlg.open = false;
        },
        // Creates the session's journal page (or finds it) and opens its editor.
        async startEntry() {
            const d = this.entryDlg;
            if (d.busy || !d.session) return;
            d.busy = true;
            d.error = '';
            try {
                const response = await fetch(`/api/campaigns/${encodeURIComponent(this.campaign.id)}/journal/${encodeURIComponent(d.session.id)}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: d.name.trim() }),
                });
                if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) {
                    window.location.href = '/login.html';
                    return;
                }
                const data = await response.json();
                if (!response.ok) {
                    d.busy = false;
                    if (response.status === 400) {
                        d.error = data.error || 'Could not start the entry';
                        return;
                    }
                    d.open = false;
                    this.showMessage(data.error || 'Could not start the entry', 'error');
                    await this.load();
                    return;
                }
                window.waystoneGo(this.journalUrl({ page_id: data.page.id }, '/edit'));
            } catch (error) {
                d.busy = false;
                d.error = error.message;
            }
        },
        // The title the entry's page will get, as the dialog shows it.
        entryTitlePreview() {
            const d = this.entryDlg;
            if (!d.session || !this.campaign) return '';
            const name = d.name.trim().replace(/[[\]|]/g, '').replace(/\s+/g, ' ');
            return this.campaign.title + ': ' + gameSlot(d.session).date + (name ? ' – ' + name : '');
        },
        entryLabel(s) {
            return `Session ${s.number}, ${this.formatHeading(s.date, true)}, ${s.attendees.length} there` + (this.rowKind(s) === 'write' ? ', no entry yet. Write the entry' : '');
        },
        // What a played row does: 'open' goes to its journal page, 'write' asks for a name and starts the page
        // (anyone with Edit on the codex), 'none' is plain text.
        rowKind(s) {
            if (s.journal) return s.journal.can_open ? 'open' : 'none';
            return this.canWriteJournal ? 'write' : 'none';
        },
        rowHref(s) {
            return this.rowKind(s) === 'open' ? this.journalUrl(s.journal) : null;
        },
        rowClick(event, s) {
            if (this.rowKind(s) !== 'write') return;
            event.preventDefault();
            this.writeEntry(s);
        },
        rowKey(event, s) {
            if (this.rowKind(s) !== 'write') return;
            event.preventDefault();
            this.writeEntry(s);
        },
        // The "..." menu: the DM edits or deletes, anyone who can open the entry sees its history, an editor writes it.
        rowHasMenu(s) {
            return this.isDM || (s.journal ? s.journal.can_open : this.canWriteJournal);
        },
        toggleMenu(s) {
            this.menuFor = this.menuFor === s.id ? '' : s.id;
            if (this.menuFor) this.$nextTick(() => document.querySelector('#rowMenuBtn-' + CSS.escape(s.id))?.parentElement.querySelector('[role=menuitem]:not([hidden])')?.focus());
        },
        menuDo(action) {
            this.menuFor = '';
            action();
        },
        onMenuKey(event, s) {
            if (this.menuFor !== s.id) return;
            const btn = document.querySelector('#rowMenuBtn-' + CSS.escape(s.id));
            if (event.key === 'Escape') {
                event.stopPropagation();
                this.menuFor = '';
                btn?.focus();
                return;
            }
            const items = Array.from(btn.parentElement.querySelectorAll('[role=menuitem]')).filter((el) => el.offsetParent !== null && !el.disabled);
            const i = items.indexOf(document.activeElement);
            if (event.key === 'ArrowDown') items[(i + 1) % items.length]?.focus();
            else if (event.key === 'ArrowUp') items[(i - 1 + items.length) % items.length]?.focus();
            else return;
            event.preventDefault();
        },
        // The game's codex as a bound book in the panel, from the same payload as the Codices home.
        async loadBook(seq) {
            const codex = this.campaign?.codex;
            if (!codex || !codex.can_open) {
                this.codexBook = null;
                return;
            }
            if (this.codexBook && this.codexBook.id === codex.id) return;
            try {
                const response = await fetch('/api/codices');
                if (!response.ok) return;
                const data = await response.json();
                if (seq !== this.loadSeq) return;
                this.codexBook = (data.codices || []).find((c) => c.id === codex.id) || null;
            } catch (error) {
                this.codexBook = null;
            }
        },
        bookHtml() {
            const c = this.codexBook;
            return window.codexBookHtml ? codexBookHtml(c, {
                url: '/codices/c/' + encodeURIComponent(c.id),
                pageUrl: (p) => '/codices/p/' + encodeURIComponent(p.id),
                date: (iso) => new Date(iso).toLocaleDateString('default', { day: 'numeric', month: 'short' }),
                pages: `${c.page_count} page${c.page_count === 1 ? '' : 's'}`,
            }) : '';
        },
        upcomingEyebrow(s) {
            if (this.campaign?.next_session?.id === s.id) return 'The next session';
            return s.status === 'Suggested' ? 'Suggested session' : 'Confirmed session';
        },
        upcomingMeta(s) {
            const duration = s.duration > 0 ? `${getDurationWords(s)}, ` : '';
            return `${duration}proposed by ♛ ${this.campaign?.dm_user?.display_name || 'the DM'}`;
        },
        playedMeta(s) {
            const duration = s.duration > 0 ? `${getDurationLabel(s)}, ` : '';
            const total = s.attendees.length + this.playedAbsent(s).length;
            let meta = `${duration}${s.attendees.length} of ${total} at the table`;
            if (s.manual) meta += `, added by ♛ ${this.campaign?.dm_user?.display_name || 'the DM'}`;
            return meta;
        },
        // The DM and players who weren't at a played session.
        playedAbsent(s) {
            const there = new Set(s.attendees.filter((a) => a.id).map((a) => a.id));
            const everyone = (this.campaign?.dm_user ? [this.campaign.dm_user] : []).concat(this.campaign?.player_users || []);
            return everyone.filter((u) => !there.has(u.id));
        },
        upcomingRoster(s) {
            return sessionRoster(s, this.currentUserId);
        },
        playedRoster(s) {
            const there = s.attendees.map((u, i) => ({ key: u.id || 'guest-' + i, user: u, label: 'There', character: u.character || null, cls: 'participation-accepted', kind: 'accepted' }));
            const absent = this.playedAbsent(s).map((u) => ({ key: 'absent-' + u.id, user: u, label: 'Absent', cls: 'participation-declined', kind: 'declined' }));
            return there.concat(absent);
        },

        pick(id) {
            this.selectedId = id;
            this.recording = false;
            this.revealPanel();
        },
        showCompany() {
            this.selectedId = null;
            this.focusPanel('.panel-heading');
        },
        // Move focus into the panel after it changes state because of a button the user pressed.
        focusPanel(selector) {
            this.$nextTick(() => document.querySelector('#gamePanel ' + selector)?.focus());
        },
        // On a stacked layout the panel sits below the list, so bring it into view.
        revealPanel() {
            if (window.matchMedia('(max-width: 900px)').matches) {
                this.$nextTick(() => document.querySelector('.game-panel-states')?.scrollIntoView({ block: 'start' }));
            }
        },

        async reply(participation, s) {
            await this.postAction(`/api/campaigns/${encodeURIComponent(this.campaign.id)}/sessions/${encodeURIComponent(s.id)}/responses`,
                'POST', 'Response submitted', 'Failed to submit response', { participation });
        },
        async setSessionStatus(status, s) {
            if (this.busy) return;
            const when = `${this.formatHeading(s.date)}${s.time ? ', ' + s.time : ''}`;
            const dates = groupPolls(this.upcoming)[s.poll_id] || [];
            const suggested = s.status === 'Suggested';
            let ask;
            if (status === 'Confirmed') {
                // Confirming one date of a poll removes the others, so say which
                const warning = pollConfirmWarning(s, dates);
                ask = { title: 'Confirm session', message: warning ? `${warning} The players will be notified.` : `Confirm the session on ${when}? The players will be notified.`, confirmLabel: 'Confirm', danger: false };
            } else if (suggested) {
                // The last upcoming date counts as withdrawing the poll, so the players are told
                ask = { title: 'Withdraw date', message: `Withdraw the date ${when}?${dates.length <= 1 ? ' The players will be told.' : ''}`, confirmLabel: 'Withdraw' };
            } else {
                ask = { title: 'Cancel session', message: `Cancel the session on ${when}?`, confirmLabel: 'Cancel session' };
            }
            if (!(await this.askConfirm(ask))) return;
            const done = await this.postAction(`/api/campaigns/${encodeURIComponent(this.campaign.id)}/sessions/${encodeURIComponent(s.id)}`,
                'PUT', 'Session updated', 'Failed to update session', { status });
            // The poll's row is gone; keep the panel on the confirmed session
            if (done && status === 'Confirmed') this.selectedId = s.id;
        },
        async withdrawPoll(pollId, dates) {
            if (this.busy) return;
            const ok = await this.askConfirm({
                title: 'Withdraw poll',
                message: `Withdraw the poll? All ${pluralCount(dates.length, 'date')} and their replies will be removed. The players will be told.`,
                confirmLabel: 'Withdraw poll'
            });
            if (!ok) return;
            const done = await this.postAction(`/api/campaigns/${encodeURIComponent(this.campaign.id)}/polls/${encodeURIComponent(pollId)}`,
                'DELETE', 'Poll withdrawn', 'Failed to withdraw the poll');
            if (done) this.focusPanel('.panel-heading');
        },
        addDateUrl(pollId) {
            return `/games/${encodeURIComponent(this.campaign.id)}/calendar?add=${encodeURIComponent(pollId)}`;
        },

        // ---- Repeating poll (DM): the schedule line under the panel ----
        async loadSchedule() {
            if (!this.isDM) {
                this.schedule = null;
                return;
            }
            try {
                const response = await fetch(`/api/campaigns/${encodeURIComponent(this.campaign.id)}/poll-schedule`);
                const data = await response.json();
                if (response.ok) this.schedule = data.schedule;
            } catch (error) {
                console.error('Failed to load the repeating poll:', error);
            }
        },
        // The dialog saved: a schedule can post a poll at once, so the game reloads too.
        async repeatSaved(schedule) {
            this.schedule = schedule;
            await this.load();
        },
        async togglePauseSchedule() {
            const sc = this.schedule;
            if (this.busy || !sc) return;
            this.busy = true;
            try {
                const response = await fetch(`/api/campaigns/${encodeURIComponent(this.campaign.id)}/poll-schedule`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ every_weeks: sc.every_weeks, lead_days: sc.lead_days, paused: !sc.paused })
                });
                const data = await response.json();
                if (!response.ok) {
                    this.showMessage(data.error || 'Failed to change the repeating poll', 'error');
                    return;
                }
                this.schedule = data.schedule;
                this.showMessage(data.schedule.paused ? 'Repeating poll paused' : 'Repeating poll resumed', 'success');
                if (!data.schedule.paused) await this.load();
            } catch (error) {
                this.showMessage('Error: ' + error.message, 'error');
            } finally {
                this.busy = false;
            }
        },
        async stopSchedule() {
            if (this.busy || !this.schedule) return;
            const ok = await this.askConfirm({
                title: 'Stop repeating',
                message: 'Stop the repeating poll? Polls already posted stay.',
                confirmLabel: 'Stop repeating'
            });
            if (!ok) return;
            this.busy = true;
            try {
                const response = await fetch(`/api/campaigns/${encodeURIComponent(this.campaign.id)}/poll-schedule`, { method: 'DELETE' });
                if (!response.ok) {
                    const data = await response.json().catch(() => ({}));
                    this.showMessage(data.error || 'Failed to stop the repeating poll', 'error');
                    return;
                }
                this.schedule = null;
                this.showMessage('Repeating poll stopped', 'success');
            } catch (error) {
                this.showMessage('Error: ' + error.message, 'error');
            } finally {
                this.busy = false;
            }
        },

        startRecording() {
            this.editingId = '';
            this.editingManual = true;
            this.form = emptyForm();
            this.form.attendees = this.formPeopleIds();
            this.form.timezone = getDefaultTimezone();
            this.recording = true;
            this.revealPanel();
            this.focusPanel('#recDate');
        },
        startEdit(s) {
            const campaignIds = new Set((this.campaign.dm_user ? [this.campaign.dm_user] : []).concat(this.campaign.player_users || []).map((p) => p.id));
            this.editingId = s.id;
            this.editingManual = !!s.manual;
            this.form = {
                ...emptyForm(),
                date: s.date,
                start: s.time || '',
                end: s.duration > 0 ? getSessionEndTime(s) : '',
                timezone: s.timezone || getDefaultTimezone(),
                attendees: s.attendees.filter((a) => a.id).map((a) => a.id),
                guests: s.attendees.filter((a) => a.guest).map((a) => a.display_name),
                former: s.attendees.filter((a) => a.id && !campaignIds.has(a.id))
            };
            this.recording = true;
            this.revealPanel();
            this.focusPanel(s.manual ? '#recDate' : '.game-check input');
        },
        formPeopleIds() {
            return this.formPeople.map((p) => p.id);
        },
        cancelRecord() {
            this.recording = false;
            this.editingId = '';
            this.form = emptyForm();
            this.focusPanel('.panel-heading');
        },
        addGuest() {
            const name = this.form.guestDraft.trim().replace(/\s+/g, ' ');
            if (!name || this.form.guests.some((g) => g.toLowerCase() === name.toLowerCase())) {
                this.form.guestDraft = '';
                return;
            }
            if (this.form.guests.length >= 20) {
                this.form.error = 'At most 20 guests.';
                return;
            }
            this.form.guestDraft = '';
            this.form.error = '';
            this.form.guests.push(name);
        },
        removeGuest(i) {
            this.form.guests.splice(i, 1);
        },
        async savePlayed() {
            if (this.busy) return;
            const f = this.form;
            f.error = '';
            this.addGuest(); // a name typed but not yet added must not be lost
            if (f.error) return;
            f.error = !this.editingManual ? (f.attendees.length === 0 && f.guests.length === 0 ? 'Choose at least one person who was there.' : '')
                : !f.date ? 'Choose a date.'
                : f.date > this.today ? 'The date must not be in the future.'
                : f.end && !f.start ? 'An end time needs a start time.'
                : f.start && new Date(`${f.date}T${f.start}`) > new Date() ? 'The session must not be in the future.'
                : f.start && f.end && f.end === f.start ? 'The end time must differ from the start time.'
                : f.attendees.length === 0 && f.guests.length === 0 ? 'Choose at least one person who was there.' : '';
            if (f.error) return;
            this.busy = true;
            try {
                const base = `/api/campaigns/${encodeURIComponent(this.campaign.id)}/played-sessions`;
                const response = await fetch(this.editingId ? `${base}/${encodeURIComponent(this.editingId)}` : base, {
                    method: this.editingId ? 'PUT' : 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ date: f.date, start: f.start, end: f.end, timezone: f.timezone, attendee_ids: f.attendees, guests: f.guests })
                });
                if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) {
                    window.location.href = '/login.html';
                    return;
                }
                const data = await response.json();
                if (!response.ok) {
                    const msg = data.error || 'Failed to save the session';
                    f.error = msg.charAt(0).toUpperCase() + msg.slice(1) + (msg.endsWith('.') ? '' : '.');
                    return;
                }
                this.recording = false;
                this.editingId = '';
                this.form = emptyForm();
                await this.load();
                this.showAll = true;
                this.focusPanel('.panel-heading');
                this.showMessage(data.message ? data.message.charAt(0).toUpperCase() + data.message.slice(1) : 'Session saved', 'success');
            } catch (error) {
                this.showMessage(`Error: ${error.message}`, 'error');
            } finally {
                this.busy = false;
            }
        },
        async deletePlayed(s) {
            if (this.busy) return;
            const entry = s.journal ? ' Its journal page stays in the codex as an ordinary page.' : '';
            const ok = await this.askConfirm({
                title: 'Delete session',
                message: `Delete the session of ${this.formatDate(s.date)}?${entry} This cannot be undone.`,
                confirmLabel: 'Delete'
            });
            if (!ok) return;
            const done = await this.postAction(`/api/campaigns/${encodeURIComponent(this.campaign.id)}/played-sessions/${encodeURIComponent(s.id)}`,
                'DELETE', 'Session deleted', 'Failed to delete session');
            if (done) this.focusPanel('.panel-heading');
        },
        async postAction(url, method, fallback, errorPrefix, body, successText, onOk) {
            if (this.busy) return false;
            this.busy = true;
            try {
                const response = await fetch(url, body
                    ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
                    : { method });
                if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) {
                    window.location.href = '/login.html';
                    return;
                }
                const data = await response.json();
                if (!response.ok) {
                    this.showMessage(data.error || errorPrefix, 'error');
                } else {
                    const msg = successText || data.message || fallback;
                    this.showMessage(msg.charAt(0).toUpperCase() + msg.slice(1), 'success');
                    if (onOk) onOk(data);
                }
                await this.load();
                return response.ok;
            } catch (error) {
                this.showMessage(`Error: ${error.message}`, 'error');
            } finally {
                this.busy = false;
            }
        },

        // Character picker: the player's characters in the game's system, one chosen at a time.
        async openPicker() {
            if (!this.canPickCharacter) return;
            this.pickerReturnFocus = document.activeElement;
            this.picker = { open: true, loading: true, busy: false, characters: [], selected: '', creating: false, form: { name: '' }, error: '' };
            try {
                const response = await fetch('/api/characters');
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Failed to load characters');
                // The API lists alive characters first; any status can be picked.
                this.picker.characters = data.characters.filter((c) => c.system_id === this.campaign.character_system_id);
                const wanted = this.myCharacter?.id || this.campaign.previous_character_id || '';
                this.picker.selected = this.picker.characters.some((c) => c.id === wanted) ? wanted : '';
                this.picker.creating = this.picker.characters.length === 0;
            } catch (error) {
                this.picker.error = error.message;
            } finally {
                this.picker.loading = false;
            }
            this.$nextTick(() => document.querySelector('#pickerModal .modal-close')?.focus());
        },
        closePicker() {
            this.picker.open = false;
            this.pickerReturnFocus?.focus?.();
            this.pickerReturnFocus = null;
        },
        // The picked character's other active games, for the option's second line.
        otherGames(c) {
            const names = (c.games || []).filter((g) => g.active && g.campaign_id !== this.campaign.id).map((g) => g.title);
            return names.length ? 'Also in ' + names.join(', ') : '';
        },
        characterStatusHtml,
        async createPickerCharacter() {
            if (this.picker.busy) return;
            const name = this.picker.form.name.trim();
            if (!name) {
                this.picker.error = 'Give your character a name.';
                return;
            }
            this.picker.busy = true;
            this.picker.error = '';
            try {
                const response = await fetch('/api/characters', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name, system_id: this.campaign.character_system_id })
                });
                const data = await response.json();
                if (!response.ok) {
                    this.picker.error = data.error || 'Failed to create character';
                    return;
                }
                // Pick the new one at once and save.
                this.picker.characters.push({ id: data.character_id, name, status: 'alive', games: [] });
                this.picker.selected = data.character_id;
                this.picker.form.name = '';
                this.picker.creating = false;
                await this.confirmCharacter();
            } catch (error) {
                this.picker.error = error.message;
            } finally {
                this.picker.busy = false;
            }
        },
        async confirmCharacter() {
            if (!this.picker.selected) {
                this.picker.error = 'Choose a character, or clear your choice.';
                return;
            }
            await this.sendCharacter('PUT', JSON.stringify({ character_id: this.picker.selected }), 'Character chosen');
        },
        async clearCharacter() {
            if (!(await this.askConfirm({ title: 'Clear character', message: 'Clear your character for this game? You go back to TBD.' }))) return;
            await this.sendCharacter('DELETE', undefined, 'Character cleared');
        },
        async sendCharacter(method, body, success) {
            this.picker.busy = true;
            this.picker.error = '';
            try {
                const response = await fetch(`/api/campaigns/${encodeURIComponent(this.campaign.id)}/character`, {
                    method,
                    headers: body ? { 'Content-Type': 'application/json' } : {},
                    body
                });
                const data = await response.json();
                if (!response.ok) {
                    this.picker.error = data.error || 'Failed to save your character';
                    return;
                }
                this.closePicker();
                this.showMessage(success, 'success');
                await this.load();
            } catch (error) {
                this.picker.error = error.message;
            } finally {
                this.picker.busy = false;
            }
        },

        async signUp() {
            const title = this.campaign.title;
            await this.postAction(`/api/campaigns/${encodeURIComponent(this.campaign.id)}/signups`, 'POST', 'Signed up successfully', 'Failed to sign up', undefined, undefined,
                (data) => this.afterSignUp(title, data.consent));
        },

        async toggleFollow() {
            const following = !!this.campaign.is_following;
            const title = this.campaign.title;
            await this.postAction(`/api/campaigns/${encodeURIComponent(this.campaign.id)}/follow`, following ? 'DELETE' : 'PUT', following ? 'Unfollowed' : 'Following', 'Failed to update follow', undefined,
                following ? `No longer following ${title}` : `Now following ${title}`);
        },

        async withdraw() {
            if (this.busy) return;
            const leaving = this.isPlayer;
            const title = this.campaign.title;
            const ok = await this.askConfirm(leaving
                ? {
                    title: 'Leave game',
                    message: `Leave "${title}"? You'll stop being a player; you can sign up again if sign-ups are open.`,
                    confirmLabel: 'Leave'
                }
                : {
                    title: 'Withdraw sign-up',
                    message: `Withdraw your sign-up for "${title}"?`,
                    confirmLabel: 'Withdraw'
                });
            if (!ok) return;
            await this.postAction(`/api/campaigns/${encodeURIComponent(this.campaign.id)}/signups/${encodeURIComponent(this.currentUserId)}`, 'DELETE', 'Sign-up withdrawn', 'Failed to withdraw');
        },

        async deleteGame() {
            if (this.busy) return;
            const ok = await this.askConfirm({
                title: 'Delete game',
                message: `Delete "${this.campaign.title}"? This also deletes its sessions and sign-ups and cannot be undone.`,
                confirmLabel: 'Delete'
            });
            if (!ok || this.busy) return;
            this.busy = true;
            try {
                const response = await fetch(`/api/campaigns/${encodeURIComponent(this.campaign.id)}`, { method: 'DELETE' });
                if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) {
                    window.location.href = '/login.html';
                    return;
                }
                const data = await response.json();
                if (!response.ok) {
                    this.showMessage(data.error || 'Failed to delete game', 'error');
                    return;
                }
                window.waystoneGo('/campaigns'); // the game page no longer exists
            } catch (error) {
                this.showMessage('Error deleting game: ' + error.message, 'error');
            } finally {
                this.busy = false;
            }
        },

        // askConfirm opens the confirm modal and resolves to true on confirm, false on cancel.
        // Danger by default: "Yes" on the left, "No" focused on the right. `danger: false` shows [Cancel] [confirmLabel].
        askConfirm({ title, message, confirmLabel, danger = true }) {
            if (this.confirmDialog.resolve) this.confirmDialog.resolve(false);
            return new Promise((resolve) => {
                this.confirmDialog = { open: true, title, message, confirmLabel: confirmLabel || 'Confirm', danger, resolve };
                this.$nextTick(() => this.$refs.confirmCancelBtn?.focus());
            });
        },

        closeConfirm(result) {
            const resolve = this.confirmDialog.resolve;
            this.confirmDialog = { open: false, title: '', message: '', confirmLabel: '', danger: true, resolve: null };
            if (resolve) resolve(result);
        },

        async handleLogout() {
            try {
                const response = await fetch('/auth/logout', { method: 'POST' });
                if (response.ok) {
                    window.location.href = '/login.html';
                }
            } catch (error) {
                this.showMessage('Logout failed: ' + error.message, 'error');
            }
        },

        // Quick notes go to the viewer's private inbox in the game's codex (the Codices page files them).
        get canNote() {
            return !!(this.campaign && this.campaign.codex && this.campaign.codex.can_edit);
        },
        onNoteKey(event) {
            if ((event.key !== 'n' && event.key !== 'N') || event.ctrlKey || event.metaKey || event.altKey || !this.canNote) return;
            const t = event.target;
            if (t && (t.isContentEditable || (t.closest && t.closest('input, textarea, select, [contenteditable]')))) return;
            if (document.querySelector('.modal-open, dialog[open]')) return;
            event.preventDefault();
            this.openNote();
        },
        openNote() {
            if (!this.canNote) return;
            let text = '';
            try {
                text = localStorage.getItem('codex-quicknote:' + this.campaign.codex.id) || '';
            } catch (error) {
                text = '';
            }
            this.noteDlg = { open: true, text, error: '', busy: false };
            this.$nextTick(() => requestAnimationFrame(() => this.$refs.noteText?.focus()));
        },
        closeNote() {
            if (!this.noteDlg.busy) this.noteDlg.open = false;
        },
        saveNoteDraft() {
            try {
                if (this.noteDlg.text) localStorage.setItem('codex-quicknote:' + this.campaign.codex.id, this.noteDlg.text);
                else localStorage.removeItem('codex-quicknote:' + this.campaign.codex.id);
            } catch (error) {
                // storage may be blocked; the draft just isn't kept
            }
        },
        async saveNote() {
            const d = this.noteDlg;
            if (d.busy) return;
            const body = d.text.trim();
            if (!body) {
                d.error = 'Write something first.';
                return;
            }
            if (body.length > 5000) {
                d.error = 'A note can be up to 5000 characters.';
                return;
            }
            d.error = '';
            d.busy = true;
            try {
                const id = this.campaign.codex.id;
                const response = await fetch(`/api/codices/c/${encodeURIComponent(id)}/notes`, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body })
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) {
                    d.error = data.code === 'inbox_full' ? 'Your inbox is full (200 notes). File or delete some in the codex first.' : (data.error || 'Could not save the note');
                    return;
                }
                try {
                    localStorage.removeItem('codex-quicknote:' + id);
                } catch (error) {
                    // nothing to clear
                }
                d.open = false;
                this.showMessage('In your inbox.', 'success');
            } catch (error) {
                d.error = 'Could not save the note: ' + error.message;
            } finally {
                d.busy = false;
            }
        },

        // ---- Content & consent tab (docs/design/consent-form.md) ----
        get showContentTab() {
            return !!(this.campaign && (this.campaign.content || this.campaign.can_see_consent));
        },
        get clashCount() {
            return (this.campaign?.content_clashes || []).length;
        },
        get contentIds() {
            return new Set(this.campaign?.content?.topic_ids || []);
        },
        // The ticked topics by group, with the viewer's own answer (0 when none).
        get contentGroups() {
            if (!this.consent) return [];
            const ids = this.contentIds;
            return this.consent.groups.map((g) => ({
                id: g.id,
                name: g.name,
                topics: this.consent.topics.filter((t) => t.group_id === g.id && ids.has(t.id)).map((t) => ({
                    id: t.id,
                    name: t.name,
                    mine: this.consent.answers[t.id] ? this.consent.answers[t.id].value : 0
                }))
            })).filter((g) => g.topics.length > 0);
        },
        isMine(topic) {
            return topic.mine === 1 || topic.mine === 2;
        },
        mineWord(topic) {
            return (CONSENT_SCALE[topic.mine - 1] || {}).short || '';
        },
        mineTitle(topic) {
            return this.isMine(topic) ? 'You answered: ' + CONSENT_SCALE[topic.mine - 1].label : '';
        },
        get clashLine() {
            const n = this.clashCount;
            return n + (n === 1 ? ' topic you asked' : ' topics you asked') + ' to avoid or be warned about may come up.';
        },
        get contentUpdatedLine() {
            const c = this.campaign?.content;
            return c ? 'Updated ' + consentDay(c.saved_at) + (this.campaign.dm_user ? ' by ♛ ' + this.campaign.dm_user.display_name : '') + '.' : '';
        },
        consentDay,
        chip(value, changedAt) { return consentChipHtml(value, changedAt); },
        avatar(user) { return userAvatarHtml(user); },

        async loadConsentData() {
            try {
                const response = await fetch('/api/consent');
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Failed to load');
                this.consent = data;
                if (this.campaign?.can_see_consent) {
                    const t = await fetch(`/api/campaigns/${encodeURIComponent(this.gameId)}/consent`);
                    const td = await t.json();
                    if (!t.ok) throw new Error(td.error || 'Failed to load');
                    this.table = td;
                }
            } catch (error) {
                this.showMessage('Error loading consent data: ' + error.message, 'error');
            }
        },

        // The grid: topics as rows by group, people as columns. A clash is a ticked topic someone marked 1 or 2.
        valueFor(personId, topicId) {
            const a = this.table?.answers?.[personId]?.[topicId];
            return a ? a.value : 0;
        },
        changedFor(personId, topicId) {
            return this.table?.answers?.[personId]?.[topicId]?.changed_at || '';
        },
        topicFlags(t) {
            const may = this.contentIds.has(t.id);
            const low = (this.table?.people || []).some((p) => [1, 2].includes(this.valueFor(p.id, t.id)));
            return { may, low, clash: may && low };
        },
        get gridGroups() {
            if (!this.table) return [];
            return this.table.groups.map((g) => ({
                id: g.id,
                name: g.name,
                rows: this.table.topics.filter((t) => t.group_id === g.id).map((t) => ({ t, ...this.topicFlags(t) }))
                    .filter((r) => (!this.filterLow || r.low) && (!this.filterMay || r.may))
            })).filter((g) => g.rows.length > 0);
        },
        get gridClashes() {
            return (this.table?.topics || []).filter((t) => this.topicFlags(t).clash).length;
        },
        get tableLine() {
            const people = this.table?.people || [];
            const dm = people.find((p) => p.role === 'dm');
            const players = people.filter((p) => p.role === 'player').length;
            let line = (dm ? '♛ ' + dm.display_name + ' and ' : '') + players + (players === 1 ? ' player' : ' players');
            if (this.campaign?.content) line += ', ' + this.gridClashes + (this.gridClashes === 1 ? ' clash' : ' clashes') + ' with the content list';
            return line;
        },
        otherName(o) {
            return (this.table?.people || []).find((p) => p.id === o.user_id)?.display_name || 'Someone';
        },

        // The content list dialog (DM and admins): one checkbox per active topic.
        async openContent() {
            if (!this.campaign?.can_manage) return;
            if (!this.consent) await this.loadConsentData();
            if (!this.consent) return;
            const ticked = {};
            for (const id of this.campaign.content?.topic_ids || []) ticked[id] = true;
            this.contentDlg = { open: true, ticked, error: '', busy: false };
            this.$nextTick(() => requestAnimationFrame(() => document.querySelector('#contentModal .modal-close')?.focus()));
        },
        closeContent() {
            if (!this.contentDlg.busy) this.contentDlg.open = false;
        },
        isNewTopic(t) {
            const saved = this.campaign?.content?.saved_at;
            return !!saved && new Date(t.created_at) > new Date(saved);
        },
        dialogGroups() {
            return (this.consent?.groups || []).map((g) => ({ id: g.id, name: g.name, topics: this.consent.topics.filter((t) => t.group_id === g.id) }))
                .filter((g) => g.topics.length > 0);
        },
        tickAll(group) {
            const all = group.topics.every((t) => this.contentDlg.ticked[t.id]);
            const ticked = { ...this.contentDlg.ticked };
            for (const t of group.topics) ticked[t.id] = !all;
            this.contentDlg.ticked = ticked;
        },
        async saveContent() {
            const d = this.contentDlg;
            if (d.busy) return;
            d.busy = true;
            d.error = '';
            try {
                const topic_ids = (this.consent.topics || []).filter((t) => d.ticked[t.id]).map((t) => t.id);
                const response = await fetch(`/api/campaigns/${encodeURIComponent(this.campaign.id)}/content`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ topic_ids })
                });
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Failed to save');
                d.open = false;
                await this.load();
                await this.loadConsentData();
                this.showMessage('Content list saved.', 'success');
            } catch (error) {
                d.error = 'Could not save: ' + error.message;
            } finally {
                d.busy = false;
            }
        },

        showMessage(text, type) {
            this.messageText = text;
            this.messageType = type;
            this.messageVisible = true;
            clearTimeout(this.messageTimer);
            this.messageTimer = setTimeout(() => {
                this.messageVisible = false;
            }, 5000);
        }
    };
};
