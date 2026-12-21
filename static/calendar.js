// Calendar page (/games/{id}/calendar). Relies on campaigns.js (loaded first) for the top-level
// helpers: REPLY_GLYPHS, userAvatarHtml, parseDateLocal, getSessionEndTime, getSessionCounts, getTally,
// isStrongCandidate, getCandidateNote, getDurationLabel, getDefaultTimezone and getTimezoneOptions, and for the poll
// helpers groupPolls, pollRangeLabel, pollConfirmWarning and sessionRoster. It does not use campaignsPage().

// Choices for a poll date's length, in minutes (a copied length outside the list is added to its row's select).
const LENGTH_OPTIONS = [60, 90, 120, 150, 180, 210, 240, 270, 300, 360, 420, 480];
const MAX_POLL_DATES = 31;
// The cell tally's reply buttons: tally kind -> the participation it sets, its word and the session count it feeds.
const CELL_VOTES = {
    accepted: { participation: 'Accepted', word: 'Yes', field: 'accepted_count' },
    tentative: { participation: 'Tentative', word: 'Maybe', field: 'tentative_count' },
    declined: { participation: 'Declined', word: 'No', field: 'declined_count' }
};

window.calendarPage = function () {
    return {
        displayName: window.waystoneCachedName || 'User',
        isAdmin: false,
        currentUserId: '',
        campaign: null,
        loading: true,
        notFound: false,
        forbidden: false, // signed in, but neither the DM nor a player of this game
        loadError: '',
        messageTimer: null,
        messageVisible: false,
        messageText: '',
        messageType: '',
        currentCalendarDate: new Date(),
        currentCampaignId: '',
        currentCampaignTitle: '',
        isCurrentUserDM: false,
        calendarDays: [],
        sessions: [],
        sessionMap: {},
        selectedDay: null,
        pendingSessionAction: '',
        selectedSession: null,
        timezoneOptions: getTimezoneOptions(),
        sessionResponseCache: {},
        // Poll picking: the DM clicks days across months, then "Next" opens the dialog with a row per day.
        picking: null, // null, or { mode: 'new' | 'add', pollId, preset: { time, duration, timezone } | null }
        pickSelection: {}, // YYYY-MM-DD -> true
        pickNote: { text: '', type: '' },
        showPollDialog: false,
        pollRows: [], // { date, time, duration }
        pollTimezone: '',
        pollSubmitting: false,
        pollError: '',
        pollInfo: {}, // pollId -> { id, dates (upcoming, by start), multi, letter }
        hoverPollId: '',
        hoverDay: '',
        pendingPollWithdraw: '',
        ...repeatDialogMixin(),
        ...confirmDialogMixin(),
        sessionsMonth: '',
        sessionsRaw: [], // as loaded: the month and a day either side; sessions holds the ones that fall in the month
        sessionsLoadSeq: 0,
        shownZone: '', // the zone days and times are shown in: '' is the viewer's, the game's while the DM picks dates
        // The viewer's other games, faint in the cells (GET /api/calendar?exclude=this game), and the clashes with them
        // (ucalClashes and UCAL_FALLBACK_MIN come from user-calendar.js).
        othRaw: [],
        othGames: [],
        othByDay: {}, // YYYY-MM-DD -> the other games' entries, by start
        othClash: {}, // entry id (this game's or another's) -> the entries of the other side that overlap it
        othClashDays: {}, // YYYY-MM-DD -> true
        othSeq: 0,
        showPending: localStorage.getItem('waystone-cal-pending') !== '0', // the "no reply yet" column of the day tallies
        cellVoting: {}, // session id -> true while a reply sent from a cell is in flight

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
            } catch (error) {
                console.error('Auth check failed:', error);
                window.location.href = '/login.html';
                return;
            }
            this.currentCampaignId = decodeURIComponent(location.pathname.split('/')[2] || '');
            await this.load();
        },

        async load() {
            this.loading = true;
            try {
                const response = await fetch(`/api/campaigns/${encodeURIComponent(this.currentCampaignId)}`);
                if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) {
                    window.location.href = '/login.html';
                    return;
                }
                const data = await response.json();
                if (response.status === 404) {
                    this.notFound = true;
                    this.loadError = '';
                    return;
                }
                if (!response.ok) {
                    this.loadError = data.error || 'Failed to load game';
                    return;
                }
                this.localizeCampaign(data);
                this.campaign = data;
                this.notFound = false;
                this.loadError = '';
                this.currentCampaignTitle = data.title || '';
                this.isCurrentUserDM = !!this.currentUserId && data.dm === this.currentUserId;
                document.title = 'Waystone - ' + (data.title || 'Game') + ' calendar';
                // The sessions API only answers the DM and the players (403 for anyone else).
                this.forbidden = !this.isCurrentUserDM && !(data.players || []).includes(this.currentUserId);
                const params = new URLSearchParams(location.search);
                const pollId = params.get('poll') || '', sessionId = params.get('session') || '';
                if (this.forbidden) {
                    // A notification's or Discord post's link: the game page shows what this viewer may see.
                    if (pollId || sessionId) {
                        location.replace('/games/' + encodeURIComponent(this.currentCampaignId) + (pollId ? '?poll=' + encodeURIComponent(pollId) : '?session=' + encodeURIComponent(sessionId)));
                    }
                    return;
                }
                if (pollId || sessionId) await this.openLinked(pollId, sessionId, params.get('date') || '');
                else await this.openCalendar(params.get('date') || data.first_unanswered_session_date || '');
                // "+ Add a date" on the game page lands here with ?add={pollId}
                const addTo = params.get('add');
                if (addTo && this.isCurrentUserDM && this.pollInfo[addTo]) this.addPollDate(this.pollInfo[addTo]);
            } catch (error) {
                this.loadError = 'Could not load the game: ' + error.message;
            } finally {
                this.loading = false;
            }
        },

        // Sets the calendar up once the game is loaded: opens on the month of the first
        // unanswered session (with that day selected), or on the current month.
        async openCalendar(focusDate = '') {
            const focus = /^\d{4}-\d{2}-\d{2}$/.test(focusDate) ? this.parseDateLocal(focusDate) : null;
            this.currentCalendarDate = focus ? new Date(focus.getFullYear(), focus.getMonth(), 1) : new Date();
            this.selectedDay = null;
            this.selectedSession = null;
            this.pendingSessionAction = '';
            this.pendingPollWithdraw = '';
            this.sessionResponseCache = {};
            this.cancelPicking();
            this.generateCalendarDays();
            await this.loadSessions();
            if (focus) {
                await this.selectDay(focus);
            }
        },

        // A notification's link: opens on the poll's first upcoming date, on the session a settled poll became,
        // or on the session's day. date is the day the notification was about, for when it is gone.
        async openLinked(pollId, sessionId, date) {
            const is = (s) => pollId ? s.poll_id === pollId : s.id === sessionId;
            const upcoming = (this.campaign?.upcoming_sessions || []).filter(is)
                .sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))[0];
            await this.openCalendar(upcoming?.date || date);
            if (upcoming && this.sessions.some((s) => s.id === upcoming.id)) return this.showLinked(upcoming.id);
            // Played, cancelled or past: the month's list has it (for the viewer it can fall in the month next to date's)
            const other = this.sessionsRaw.filter(is).sort((a, b) => (a.status === 'Cancelled') - (b.status === 'Cancelled'))[0];
            if (other) {
                if (other.date.slice(0, 7) !== this.shownMonth()) await this.openCalendar(other.date);
                else if (other.date !== date) await this.selectDay(this.parseDateLocal(other.date));
                return this.showLinked(other.id);
            }
            if (this.sessionsMonth) this.showMessage(pollId ? 'This poll is no longer open.' : 'This session is no longer on the calendar.', 'error');
        },

        // A day can hold several sessions: bring the linked one into view in the panel.
        showLinked(id) {
            if (this.getSelectedDaySessions().length < 2) return;
            this.$nextTick(() => document.querySelector(`.panel-session[data-session="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' }));
        },

        generateCalendarDays() {
            const year = this.currentCalendarDate.getFullYear();
            const month = this.currentCalendarDate.getMonth();
            const firstDay = new Date(year, month, 1);
            const lastDay = new Date(year, month + 1, 0);

            let startDay = firstDay.getDay() - 1;
            if (startDay < 0) startDay = 6;

            const days = [];
            for (let i = 0; i < startDay; i++) {
                const prevDate = new Date(firstDay);
                prevDate.setDate(prevDate.getDate() - (startDay - i));
                days.push(prevDate);
            }

            for (let d = 1; d <= lastDay.getDate(); d++) {
                days.push(new Date(year, month, d));
            }

            const remaining = 42 - days.length;
            for (let i = 0; i < remaining; i++) {
                const nextDate = new Date(lastDay);
                nextDate.setDate(nextDate.getDate() + i + 1);
                days.push(nextDate);
            }
            this.calendarDays = days;
        },

        formatMonthYear() {
            return this.currentCalendarDate.toLocaleString('en-US', { month: 'long', year: 'numeric' });
        },

        // The month header sets the name in the display face and the year in the text face.
        formatMonthName() {
            return this.currentCalendarDate.toLocaleString('en-US', { month: 'long' });
        },

        formatYear() {
            return String(this.currentCalendarDate.getFullYear());
        },

        previousMonth() {
            this.clearSelectedDay();
            this.currentCalendarDate = new Date(this.currentCalendarDate.getFullYear(), this.currentCalendarDate.getMonth() - 1, 1);
            this.generateCalendarDays();
            this.loadSessions();
        },

        nextMonth() {
            this.clearSelectedDay();
            this.currentCalendarDate = new Date(this.currentCalendarDate.getFullYear(), this.currentCalendarDate.getMonth() + 1, 1);
            this.generateCalendarDays();
            this.loadSessions();
        },

        isCurrentMonth(date) {
            return date.getMonth() === this.currentCalendarDate.getMonth() && date.getFullYear() === this.currentCalendarDate.getFullYear();
        },

        formatDateLocal(date) {
            return dateKey(date);
        },

        // YYYY-MM of the month on show.
        shownMonth() {
            return dateKey(this.currentCalendarDate).slice(0, 7);
        },

        async loadSessions() {
            const month = this.shownMonth();
            const seq = ++this.sessionsLoadSeq;
            this.loadOtherGames(month);
            try {
                const response = await fetch(`/api/campaigns/${this.currentCampaignId}/sessions?month=${month}`);
                if (!response.ok) {
                    throw new Error('Failed to load sessions');
                }
                const data = await response.json();
                if (seq !== this.sessionsLoadSeq) return;
                this.sessionsRaw = Array.isArray(data) ? data : [];
                this.sessionsMonth = month;
                this.buildMonth();
            } catch (error) {
                if (seq !== this.sessionsLoadSeq) return;
                this.showMessage('Error loading sessions: ' + error.message, 'error');
                this.sessionsRaw = [];
                this.sessionsMonth = '';
                this.buildMonth();
            }
        },

        // Everything the month shows, from the loaded data, in shownZone.
        buildMonth() {
            localizeSessions(this.sessionsRaw, this.shownZone);
            localizeSessions(this.campaign?.upcoming_sessions, this.shownZone);
            this.sessions = this.sessionsRaw.filter((s) => s.date.startsWith(this.shownMonth()));
            this.buildSessionMap();
            this.buildPollInfo();
            this.buildOthers();
        },

        // Shows the month's days and times in another zone ('' = the viewer's).
        showZone(zone) {
            if (zone === this.shownZone) return;
            this.shownZone = zone;
            this.buildMonth();
        },

        // ---- The viewer's other games (faint in the cells, listed in the day panel) ----

        // Fails quietly: the other games are context, the calendar works without them. A stale response is dropped.
        async loadOtherGames(month) {
            const seq = ++this.othSeq;
            try {
                const response = await fetch(`/api/calendar?month=${month}&exclude=${encodeURIComponent(this.currentCampaignId)}`);
                if (!response.ok) throw new Error('request failed');
                const data = await response.json();
                if (seq !== this.othSeq) return;
                this.othGames = data.games || [];
                this.othRaw = data.sessions || [];
            } catch (error) {
                if (seq !== this.othSeq) return;
                console.error('Other games not loaded:', error);
                this.othGames = [];
                this.othRaw = [];
            }
            this.buildOthers();
        },

        // The real start and end; no duration takes UCAL_FALLBACK_MIN.
        othRange(s, extra = {}) {
            const start = sessionStartDate(s);
            return { id: s.id, start, end: new Date(start.getTime() + (s.duration || UCAL_FALLBACK_MIN) * 60000), s, ...extra };
        },

        buildOthers() {
            const byId = {};
            for (const g of this.othGames) byId[g.id] = g;
            localizeSessions(this.othRaw, this.shownZone);
            const month = this.shownMonth();
            const entries = this.othRaw
                .filter((s) => ['dm', 'player'].includes(byId[s.campaign_id]?.role) && !s.manual)
                .map((s) => this.othRange(s, { game: byId[s.campaign_id], short: gameShortName(byId[s.campaign_id], this.othGames), own: false }))
                .sort((a, b) => a.start - b.start);
            const byDay = {};
            for (const e of entries) if (e.s.date.startsWith(month)) (byDay[e.s.date] = byDay[e.s.date] || []).push(e);
            this.othByDay = byDay;

            // Clashes between this game's entries and the others', counted as on /calendar: not Cancelled, not your No.
            const counts = (s) => s.status !== 'Cancelled' && s.current_user_participation !== 'Declined';
            const ranges = [
                ...this.sessionsRaw.filter(counts).map((s) => this.othRange(s, { own: true })),
                ...entries.filter((e) => counts(e.s))
            ];
            const sideOf = {};
            for (const r of ranges) sideOf[r.id] = r;
            const clash = {};
            const days = {};
            for (const [id, list] of Object.entries(ucalClashes(ranges))) {
                const across = list.filter((r) => r.own !== sideOf[id].own);
                if (!across.length) continue;
                clash[id] = across;
                if (sideOf[id].s.date.startsWith(month)) days[sideOf[id].s.date] = true;
            }
            this.othClash = clash;
            this.othClashDays = days;
        },

        othOf(date) {
            return this.othByDay[this.formatDateLocal(date)] || [];
        },

        // Cell: not cancelled, the first two, then "+N".
        othCell(date) {
            return this.othOf(date).filter((e) => e.s.status !== 'Cancelled');
        },

        othShown(date) {
            return this.othCell(date).slice(0, 2);
        },

        othMore(date) {
            return Math.max(0, this.othCell(date).length - 2);
        },

        othHasClash(date) {
            return !!this.othClashDays[this.formatDateLocal(date)];
        },

        // "18:00–22:00 CET", as for this game's own sessions.
        othTime(e) {
            return timeWithZone(e.s.duration > 0 ? `${e.s.time}–${getSessionEndTime(e.s)}` : e.s.time, e.s);
        },

        // "The Lantern Road 19:00, ...": the cell's tooltip and the day's accessible name.
        othNames(date) {
            return this.othCell(date).map((e) => `${e.game.title} ${e.s.time}`).join(', ');
        },

        othStatus(e) {
            return e.s.status === 'Suggested' ? 'Poll' : e.s.status;
        },

        // "Clashes with Age of Sojourn, 18:00 (Confirmed)": for an entry of this game or of another one.
        othClashLines(e) {
            return (this.othClash[e.id] || []).map((r) => {
                const game = r.own ? this.currentCampaignTitle : r.game.title;
                return `Clashes with ${game}, ${r.s.time} (${r.s.status === 'Suggested' ? 'poll date' : r.s.status})`;
            });
        },

        othReply(e) {
            return { Accepted: 'You said Yes', Tentative: 'You said Maybe', Declined: 'You said No' }[e.s.current_user_participation] || '';
        },

        othUrl(e) {
            const base = '/games/' + encodeURIComponent(e.s.campaign_id) + '/calendar';
            return e.s.status === 'Suggested' && e.s.poll_id ? `${base}?poll=${encodeURIComponent(e.s.poll_id)}` : `${base}?session=${encodeURIComponent(e.s.id)}`;
        },

        // Every session time here is the viewer's (localizeSession). The game's "first unanswered" day is stored in the
        // game's zone: move it to the day that session has for the viewer.
        localizeCampaign(data) {
            localizeSessions(data.upcoming_sessions, this.shownZone);
            const first = data.first_unanswered_session_date;
            const hit = first && (data.upcoming_sessions || []).find((s) => (s.game_date ?? s.date) === first);
            if (hit) data.first_unanswered_session_date = hit.date;
        },

        // The game's own data holds every open poll across months, with replies; the month view holds only one month.
        async refreshCampaign() {
            try {
                const response = await fetch(`/api/campaigns/${encodeURIComponent(this.currentCampaignId)}`);
                if (!response.ok) return;
                const data = await response.json();
                this.localizeCampaign(data);
                this.campaign = data;
                this.buildPollInfo();
            } catch (error) {
                console.error('Could not refresh the game:', error);
            }
        },

        // After a reply, confirm, withdraw or new poll: both views change.
        async refresh() {
            await Promise.all([this.loadSessions(), this.refreshCampaign()]);
            await this.loadDayResponses();
        },

        // The Repeat dialog saved: a schedule can post a poll at once.
        async repeatSaved() {
            await this.refresh();
        },

        // Open polls from the game's upcoming Suggested dates. Letters (A, B, ...) go to polls of several dates
        // that have a date in the shown month, ordered by that date; they are per month view, never stored.
        buildPollInfo() {
            const ym = this.shownMonth();
            const byStart = (a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`);
            const info = {};
            for (const [id, list] of Object.entries(groupPolls(this.campaign?.upcoming_sessions))) {
                const dates = [...list].sort(byStart);
                info[id] = { id, dates, multi: dates.length > 1, letter: '' };
            }
            Object.values(info)
                .filter((p) => p.multi && p.dates.some((d) => d.date.startsWith(ym)))
                .sort((a, b) => byStart(a.dates.find((d) => d.date.startsWith(ym)), b.dates.find((d) => d.date.startsWith(ym))))
                .forEach((p, i) => { p.letter = i < 26 ? String.fromCharCode(65 + i) : String(i + 1); });
            this.pollInfo = info;
        },

        // The poll a session belongs to while it is one of its upcoming dates (not a past suggestion or a mocked one).
        pollOf(session) {
            const info = session?.status === 'Suggested' ? this.pollInfo[session.poll_id] : null;
            return info && info.dates.some((d) => d.id === session.id) ? info : null;
        },

        buildSessionMap() {
            this.sessionMap = {};
            for (const session of this.sessions) {
                const dateStr = session.date;
                if (!this.sessionMap[dateStr]) {
                    this.sessionMap[dateStr] = { all: [], planned: [] };
                }
                this.sessionMap[dateStr].all.push(session);
                if (session.status !== 'Cancelled') {
                    this.sessionMap[dateStr].planned.push(session);
                }
            }
            for (const dateStr in this.sessionMap) {
                const primary = this.getEarliestSession(this.sessionMap[dateStr].planned);
                this.sessionMap[dateStr].primary = primary || this.getEarliestSession(this.sessionMap[dateStr].all);
            }
        },

        hasSession(date) {
            return this.getSessionsForDay(date).length > 0;
        },

        hasPlannedSession(date) {
            return this.getPlannedSessionsForDay(date).length > 0;
        },

        isHistoricalDay(date) {
            return this.hasSession(date) && !this.hasPlannedSession(date);
        },

        getSessionsForDay(date) {
            const dateStr = this.formatDateLocal(date);
            return this.sessionMap[dateStr]?.all || [];
        },

        getPlannedSessionsForDay(date) {
            const dateStr = this.formatDateLocal(date);
            return this.sessionMap[dateStr]?.planned || [];
        },

        getEarliestSession(sessions) {
            if (!Array.isArray(sessions) || sessions.length === 0) return null;
            return [...sessions].sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))[0];
        },

        getPrimarySessionForDay(date) {
            const dateStr = this.formatDateLocal(date);
            return this.sessionMap[dateStr]?.primary || null;
        },

        getDayStatusClass(date) {
            const primarySession = this.getPrimarySessionForDay(date);
            if (!primarySession) return '';
            if (primarySession.status === 'Suggested') return 'day-suggested';
            if (primarySession.status === 'Confirmed') return 'day-confirmed';
            if (primarySession.status === 'Cancelled') return 'day-cancelled';
            return 'day-historical';
        },

        getDayTitle(date) {
            if (this.picking && this.isCurrentMonth(date)) return this.getPickDayLabel(date);
            const summary = this.getDaySummary(date);
            if (!this.isHistoricalDay(date)) return summary;
            return `${summary}. ${this.isCurrentUserDM
                ? 'Previously planned session is inactive. Click to suggest a new one.'
                : 'Previously planned session is inactive.'}`;
        },

        getDayAriaLabel(date) {
            if (this.picking && this.isCurrentMonth(date)) return this.getPickDayLabel(date);
            const summary = this.getDaySummary(date);
            if (!summary) return '';
            const head = this.formatDayHeading(date);
            if (!this.isHistoricalDay(date)) return `${head}. ${summary}`;
            return `${head}. ${summary}. ${this.isCurrentUserDM
                ? 'Previously planned session is inactive. Select this day to suggest a new session.'
                : 'Previously planned session is inactive.'}`;
        },

        getPickDayLabel(date) {
            const head = this.formatDayHeading(date);
            if (this.pickSelection[this.formatDateLocal(date)]) return `Remove ${head} from the poll`;
            const others = this.othNames(date);
            return this.getPickBlockReason(date) || `Add ${head} to the poll` + (others ? `. You also have ${others}` : '');
        },

        getSessionEndTime(session) {
            return getSessionEndTime(session);
        },

        // The hyphen form is for accessible names (the e2e tests pin it); the panel shows getSessionTimeRangeZone.
        getSessionTimeRange(session) {
            const startTime = session?.time || '';
            const endTime = this.getSessionEndTime(session);
            return `${startTime}-${endTime}`;
        },

        // "18:00–22:00 CET", or "17:00–21:00 (18:00–22:00 CET)" for a viewer in another zone
        getSessionTimeRangeZone(session) {
            return timeWithZone(`${session?.time || ''}–${this.getSessionEndTime(session)}`, session);
        },

        getSessionCounts(session) {
            return getSessionCounts(session);
        },

        getTally(session) {
            return getTally(session).filter((c) => this.showPending || c.kind !== 'awaiting');
        },

        togglePending() {
            localStorage.setItem('waystone-cal-pending', this.showPending ? '1' : '0');
        },

        // The cell's Yes / Maybe / No counts are buttons for a player who may still reply (the same rules as the
        // panel's reply buttons); everyone else sees them as plain text.
        canVoteInCell(session) {
            return !!session && !this.picking && !this.isCurrentUserDM && !this.forbidden && !session.manual
                && session.status !== 'Cancelled' && !this.isPastSuggestion(session);
        },

        cellVoteKind(session, c) {
            return c.kind !== 'awaiting' && this.canVoteInCell(session) ? c.kind : '';
        },

        isMyCellVote(session, kind) {
            return session.current_user_participation === CELL_VOTES[kind]?.participation;
        },

        cellVoteLabel(session, kind, date) {
            const day = date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
            return `Reply ${CELL_VOTES[kind].word} to ${day}` + (this.isMyCellVote(session, kind) ? ' (your current reply)' : '');
        },

        // Optimistic: the counts and the viewer's reply change at once and roll back if the server refuses.
        async voteInCell(kind, session) {
            const vote = CELL_VOTES[kind];
            if (!vote || !this.canVoteInCell(session) || this.isMyCellVote(session, kind) || this.cellVoting[session.id]) return;
            const copies = [this.sessions, this.campaign?.upcoming_sessions || []].flatMap((list) => list.filter((x) => x.id === session.id));
            const keys = ['accepted_count', 'tentative_count', 'declined_count', 'pending_count', 'current_user_participation'];
            const before = copies.map((x) => Object.fromEntries(keys.map((k) => [k, x[k]])));
            const field = { Accepted: 'accepted_count', Tentative: 'tentative_count', Declined: 'declined_count' };
            for (const x of copies) {
                const old = x.current_user_participation;
                if (old && field[old]) x[field[old]] = Math.max(0, (Number(x[field[old]]) || 0) - 1);
                else x.pending_count = Math.max(0, (Number(x.pending_count) || 0) - 1);
                x[vote.field] = (Number(x[vote.field]) || 0) + 1;
                x.current_user_participation = vote.participation;
            }
            this.cellVoting = { ...this.cellVoting, [session.id]: true };
            try {
                const response = await fetch(`/api/campaigns/${this.currentCampaignId}/sessions/${session.id}/responses`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ participation: vote.participation })
                });
                if (!response.ok) {
                    const data = await response.json().catch(() => ({}));
                    throw new Error(data.error || 'Failed to submit response');
                }
                this.invalidateSessionCache(session.id);
                await this.refresh();
            } catch (error) {
                copies.forEach((x, i) => Object.assign(x, before[i]));
                this.showMessage('Could not save your reply: ' + error.message, 'error');
            } finally {
                const next = { ...this.cellVoting };
                delete next[session.id];
                this.cellVoting = next;
            }
        },

        isStrongCandidate(session) {
            return isStrongCandidate(session);
        },

        getCandidateNote(session) {
            return getCandidateNote(session);
        },

        getDaySummary(date) {
            const s = this.getPrimarySessionForDay(date);
            const others = this.othNames(date);
            const also = others ? [`Your other games: ${others}`] : [];
            if (this.othHasClash(date)) also.push('Clash with another of your games');
            if (!s) return also.join('. ');
            const parts = [`${s.status} ${this.getSessionTimeRange(s)}`];
            if (s.status !== 'Cancelled') {
                const c = this.getSessionCounts(s);
                parts[0] += `: ${c.accepted} yes, ${c.tentative} maybe, ${c.declined} no, ${c.awaiting} no reply yet`;
            }
            const tag = this.getPollTag(date);
            if (tag) parts.push(`Poll ${tag.letter}, date ${tag.n} of ${tag.of}`);
            if (this.isStrongCandidate(s)) parts.push('Strong candidate');
            const more = this.getCellOverflow(date);
            if (more > 0) parts.push(`+${more} more session${more === 1 ? '' : 's'}`);
            return parts.concat(also).join('. ');
        },

        replyGlyph(kind) {
            return REPLY_GLYPHS[kind] || '';
        },

        // {letter, n, of} when the day's session is an upcoming date of a poll with several dates.
        getPollTag(date) {
            const s = this.getPrimarySessionForDay(date);
            const info = this.pollOf(s);
            if (!info || !info.multi || !info.letter) return null;
            return { letter: info.letter, n: info.dates.findIndex((d) => d.id === s.id) + 1, of: info.dates.length };
        },

        pollIdOfDay(date) {
            const info = this.pollOf(this.getPrimarySessionForDay(date));
            return info && info.multi ? info.id : '';
        },

        // The other dates of the poll under the pointer or the selected day get an outline.
        isPollSibling(date) {
            if (this.picking) return false;
            const id = this.pollIdOfDay(date);
            if (!id) return false;
            const key = this.formatDateLocal(date);
            if (this.isSelectedDay(date) || key === this.hoverDay) return false;
            return id === this.hoverPollId || (!!this.selectedDay && id === this.pollIdOfDay(this.selectedDay));
        },

        getRoster(session) {
            // Poll dates come with their replies; other sessions load them per day.
            if (session.replies) return sessionRoster(session, this.currentUserId);
            return this.getResponseGroups(session).flatMap((g) => g.users.map((user, i) => {
                // The awaited reply is the viewer's own: ask for it in rubric; others stay quiet
                const you = g.kind === 'awaiting' && !!user.id && user.id === this.currentUserId && session.status === 'Suggested';
                return { key: `${g.kind}-${user.id || i}`, user, label: you ? 'Your reply?' : g.label, cls: g.cls, kind: g.kind, you };
            }));
        },

        avatarHtml(user, link = true) {
            return userAvatarHtml(user, link);
        },

        async getSessionResponseDetails(sessionId) {
            if (!sessionId) {
                return { all: [], pending: [] };
            }
            if (this.sessionResponseCache[sessionId]) {
                return this.sessionResponseCache[sessionId];
            }

            const response = await fetch(`/api/campaigns/${this.currentCampaignId}/sessions/${sessionId}/responses`);
            if (!response.ok) {
                throw new Error('Failed to load responses');
            }
            const payload = await response.json();
            const details = {
                all: Array.isArray(payload.all) ? payload.all : [],
                pending: Array.isArray(payload.pending) ? payload.pending : []
            };
            this.sessionResponseCache = {
                ...this.sessionResponseCache,
                [sessionId]: details
            };
            return details;
        },

        async selectDay(date) {
            if (!this.isCurrentMonth(date)) return;
            this.selectedDay = date;
            this.selectedSession = null;
            this.pendingSessionAction = '';
            this.pendingPollWithdraw = '';
            for (const session of this.getSelectedDaySessions()) {
                this.invalidateSessionCache(session.id);
            }
            if (window.matchMedia('(max-width: 768px)').matches) {
                this.$nextTick(() => {
                    if (this.$refs.dayPanel) {
                        this.$refs.dayPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                });
            }
            await this.loadDayResponses();
        },

        // ---- Poll picking: choose days on the month, then set the times in a dialog ----
        // While picking, the whole month is in the game's zone (showZone): a day and a time mean what the poll will say.

        // preset is { time, duration, timezone } from a copied session or a poll's first date; date is picked at once.
        startPicking({ mode = 'new', pollId = '', preset = null, date = null } = {}) {
            if (!this.isCurrentUserDM) return;
            // Read refs first: clearing the selected day removes the button that was clicked, and $refs resolves from it.
            const { pickCancel, calendarMain, dayPanel } = this.$refs;
            this.clearSelectedDay();
            this.picking = { mode, pollId, preset };
            this.pickSelection = {};
            this.pickNote = { text: '', type: '' };
            this.pollRows = [];
            this.pollTimezone = preset?.timezone || this.gameZone();
            this.pollError = '';
            this.showZone(this.pollTimezone);
            if (date) this.togglePickDay(date);
            this.$nextTick(() => {
                // x-show reveals the bar a frame later, and a hidden button can't take focus.
                requestAnimationFrame(() => setTimeout(() => {
                    if (dayPanel) dayPanel.scrollTop = 0;
                    pickCancel?.focus({ preventScroll: true });
                    if (window.matchMedia('(max-width: 768px)').matches) {
                        calendarMain?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                }));
            });
        },

        // The game's zone: the one of its next session, else of its last one; a game without any takes the viewer's.
        gameZone() {
            const c = this.campaign || {};
            const s = [...(c.upcoming_sessions || []), ...(c.played_sessions || [])].find((x) => x.timezone && !x.manual);
            return s?.timezone || getDefaultTimezone();
        },

        // "Days and times are in the game's time zone, Europe/Prague (yours is Europe/London)."
        getPickZoneNote() {
            const mine = getDefaultTimezone();
            return `Days and times are in the game’s time zone, ${this.pollTimezone}` + (this.pollTimezone === mine ? '.' : ` (yours is ${mine}).`);
        },

        cancelPicking() {
            this.showZone('');
            this.picking = null;
            this.pickSelection = {};
            this.pickNote = { text: '', type: '' };
            this.showPollDialog = false;
            this.pollRows = [];
            this.pollTimezone = '';
            this.pollError = '';
        },

        // "+ Suggest session" on the selected day: picking with that day already picked.
        openCreateSession(date) {
            this.startPicking({ mode: 'new', date });
        },

        // Copy: a new poll that starts from this session's time, length and zone.
        copySession(session) {
            if (!session) return;
            this.startPicking({
                mode: 'new',
                preset: { time: gameSlot(session).time, duration: Number(session.duration) || 240, timezone: session.timezone }
            });
        },

        addPollDate(info) {
            const first = info?.dates[0];
            if (!first) return;
            this.startPicking({
                mode: 'add',
                pollId: info.id,
                preset: { time: gameSlot(first).time, duration: Number(first.duration) || 240, timezone: first.timezone }
            });
        },

        getPickLabel() {
            if (this.picking?.mode !== 'add') return 'Suggest dates';
            const letter = this.pollInfo[this.picking.pollId]?.letter;
            return letter ? `Add dates to poll ${letter}` : 'Add dates to the poll';
        },

        getPickBlockReason(date) {
            if (this.sessionsMonth !== this.shownMonth()) return "This month's sessions have not loaded yet";
            const key = this.formatDateLocal(date);
            if (key < this.todayKey()) return 'That day is in the past';
            // One session per stored day (the server's rule), so these compare the game's date, not the shown one
            if (this.picking?.mode === 'add' && this.pollInfo[this.picking.pollId]?.dates.some((d) => gameSlot(d).date === key)) return 'That day is already in this poll';
            if (this.sessionsRaw.some((s) => s.status !== 'Cancelled' && gameSlot(s).date === key)) return 'That day already has a session';
            return '';
        },

        handleDayActivate(date) {
            if (this.picking) {
                this.togglePickDay(date);
            } else {
                this.selectDay(date);
            }
        },

        togglePickDay(date) {
            if (!this.picking || !this.isCurrentMonth(date) || this.pollSubmitting) return;
            const key = this.formatDateLocal(date);
            if (this.pickSelection[key]) {
                const next = { ...this.pickSelection };
                delete next[key];
                this.pickSelection = next;
                this.pickNote = { text: '', type: '' };
                return;
            }
            const reason = this.getPickBlockReason(date) || (this.pickCount >= MAX_POLL_DATES ? `A poll can have up to ${MAX_POLL_DATES} dates` : '');
            if (reason) {
                this.pickNote = { text: reason, type: 'error' };
                return;
            }
            this.pickSelection = { ...this.pickSelection, [key]: true };
            this.pickNote = { text: '', type: '' };
        },

        get pickedDates() {
            return Object.keys(this.pickSelection).sort();
        },

        get pickCount() {
            return this.pickedDates.length;
        },

        getPickNote() {
            return this.pickNote.text || (this.pickCount ? pluralCount(this.pickCount, 'day') + ' picked' : 'Choose the days to offer.');
        },

        // ---- The "Suggest dates" dialog ----

        // Next: one row per picked day. Rows already edited keep their values; a new row takes the first row's time.
        openPollDialog() {
            if (!this.picking || this.pickCount === 0) return;
            const preset = this.picking.preset;
            const first = this.pollRows[0] || (preset ? { time: preset.time, duration: preset.duration } : { time: '19:00', duration: 240 });
            const kept = Object.fromEntries(this.pollRows.map((r) => [r.date, r]));
            this.pollRows = this.pickedDates.map((date) => kept[date] || { date, time: first.time, duration: first.duration });
            this.pollError = '';
            this.showPollDialog = true;
            this.$nextTick(() => document.querySelector('#pollDialog .poll-row input[type="time"]')?.focus());
        },

        // Closes the dialog and keeps the picks.
        backToCalendar() {
            if (this.pollSubmitting) return;
            this.showPollDialog = false;
            this.pollError = '';
            this.$nextTick(() => this.$refs.pickNext?.focus({ preventScroll: true }));
        },

        // The dialog's Cancel and x: leave picking altogether.
        closePollDialog() {
            if (this.pollSubmitting) return;
            this.cancelPicking();
        },

        removePollRow(i) {
            const row = this.pollRows[i];
            if (!row) return;
            const next = { ...this.pickSelection };
            delete next[row.date];
            this.pickSelection = next;
            this.pollRows = this.pollRows.filter((_, j) => j !== i);
            if (this.pollRows.length === 0) this.backToCalendar();
        },

        useFirstRowForAll() {
            const first = this.pollRows[0];
            if (!first) return;
            this.pollRows = this.pollRows.map((r) => ({ ...r, time: first.time, duration: first.duration }));
        },

        lengthOptions(row) {
            return LENGTH_OPTIONS.includes(row.duration) ? LENGTH_OPTIONS : [...LENGTH_OPTIONS, row.duration].sort((a, b) => a - b);
        },

        lengthLabel(minutes) {
            return getDurationLabel({ duration: minutes });
        },

        get pollSubmitLabel() {
            const verb = this.picking?.mode === 'add' ? 'Add' : 'Suggest';
            if (this.pollSubmitting) return verb === 'Add' ? 'Adding…' : 'Suggesting…';
            return `${verb} ${pluralCount(this.pollRows.length, 'date')}`;
        },

        async submitPoll() {
            if (this.pollSubmitting || !this.picking || this.pollRows.length === 0) return;
            const missing = this.pollRows.find((r) => !r.time);
            if (missing) {
                this.pollError = `Set a start time for ${formatShortDate(missing.date)}.`;
                return;
            }
            const add = this.picking.mode === 'add';
            const base = `/api/campaigns/${encodeURIComponent(this.currentCampaignId)}/polls`;
            this.pollSubmitting = true;
            this.pollError = '';
            try {
                const response = await fetch(add ? `${base}/${encodeURIComponent(this.picking.pollId)}/dates` : base, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        timezone: this.pollTimezone,
                        dates: this.pollRows.map((r) => ({ date: r.date, time: r.time, duration: Number(r.duration) }))
                    })
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) {
                    const msg = data.error || 'Failed to suggest the dates';
                    this.pollError = msg.charAt(0).toUpperCase() + msg.slice(1) + (msg.endsWith('.') ? '' : '.');
                    return;
                }
                const n = Array.isArray(data.sessions) ? data.sessions.length : this.pollRows.length;
                this.cancelPicking();
                await this.refresh();
                this.showMessage(`${add ? 'Added' : 'Suggested'} ${pluralCount(n, 'date')}`, 'success');
            } catch (error) {
                this.pollError = 'Error: ' + error.message;
            } finally {
                this.pollSubmitting = false;
            }
        },

        async loadDayResponses() {
            try {
                // Poll dates carry their replies in the game's data
                await Promise.all(this.getSelectedDaySessions().filter((session) => !this.pollOf(session)).map((session) => this.getSessionResponseDetails(session.id)));
            } catch (error) {
                this.showMessage('Error loading responses: ' + error.message, 'error');
            }
        },

        invalidateSessionCache(sessionId) {
            const next = { ...this.sessionResponseCache };
            delete next[sessionId];
            this.sessionResponseCache = next;
        },

        isSelectedDay(date) {
            return !!this.selectedDay && this.formatDateLocal(date) === this.formatDateLocal(this.selectedDay);
        },

        isToday(date) {
            return this.formatDateLocal(date) === this.todayKey();
        },

        // Today in the zone on show.
        todayKey() {
            return zonedSlot(new Date(), this.shownZone).date;
        },

        sortedByTime(sessions) {
            return [...sessions].sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
        },

        getCellSessions(date) {
            const s = this.getPrimarySessionForDay(date);
            return s ? [s] : [];
        },

        getCellOverflow(date) {
            return Math.max(0, this.getSessionsForDay(date).length - 1);
        },

        getSelectedDaySessions() {
            return this.selectedDay ? this.sortedByTime(this.getSessionsForDay(this.selectedDay)) : [];
        },

        parseDateLocal(dateStr) {
            return parseDateLocal(dateStr);
        },

        // "Friday, Nov 20": dates are set in the text face, never the display face
        formatDayHeading(date) {
            return date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
        },

        formatAgendaDate(session) {
            return formatShortDate(session.date);
        },

        getDurationLabel(session) {
            return getDurationLabel(session);
        },

        getSessionMeta(session) {
            const dm = this.campaign?.dm_user?.display_name || 'the DM';
            return `${getDurationWords(session)}, proposed by ♛ ${dm}`;
        },

        getResponseGroups(session) {
            const details = this.sessionResponseCache[session.id];
            if (!details) return [];
            const byStatus = (participation) => details.all
                .filter((entry) => entry?.participation === participation)
                .map((entry) => entry.user || { display_name: 'Unknown' });
            return [
                { kind: 'accepted', label: replyWord('Accepted'), cls: 'participation-accepted', users: byStatus('Accepted') },
                { kind: 'tentative', label: replyWord('Tentative'), cls: 'participation-tentative', users: byStatus('Tentative') },
                { kind: 'declined', label: replyWord('Declined'), cls: 'participation-declined', users: byStatus('Declined') },
                { kind: 'awaiting', label: replyWord(''), cls: 'participation-pending', users: details.pending }
            ];
        },

        clearSelectedDay() {
            this.selectedDay = null;
            this.selectedSession = null;
            this.pendingSessionAction = '';
            this.pendingPollWithdraw = '';
        },

        // The selected day's cards: one per session, or per poll when a poll has a date on this day. A poll's card
        // shows only this day's date(s), with the poll as context (heading, "date 2 of 3"); the poll's other dates
        // are a click away on the calendar and are outlined there.
        getPanelGroups() {
            const groups = [];
            const byPoll = {};
            for (const s of this.getSelectedDaySessions()) {
                const info = this.pollOf(s);
                const own = info?.dates.find((d) => d.id === s.id) || s;
                if (!info) {
                    groups.push({ key: s.id, poll: null, sessions: [s], selectedId: s.id });
                } else if (byPoll[info.id]) {
                    byPoll[info.id].sessions.push(own);
                } else {
                    byPoll[info.id] = { key: 'poll:' + info.id, poll: info, sessions: [own], selectedId: s.id };
                    groups.push(byPoll[info.id]);
                }
            }
            return groups;
        },

        // "Poll A, date 2 of 3, Dec 4 – Dec 18"
        pollGroupHeading(g) {
            const n = g.poll.dates.findIndex((d) => d.id === g.selectedId) + 1;
            return `Poll ${g.poll.letter}`.trim() + `, date ${n} of ${g.poll.dates.length}, ${pollRangeLabel(g.poll.dates)}`;
        },

        // A Suggested date whose start has passed: it dropped out of its poll and takes no replies or confirmation.
        isPastSuggestion(session) {
            return session.status === 'Suggested' && !this.pollOf(session) && session.date <= this.todayKey();
        },

        // The viewer owes a reply on this date.
        awaitsMe(session) {
            return !this.isCurrentUserDM && session.status === 'Suggested' && !session.current_user_participation && !this.isPastSuggestion(session);
        },

        pollGroupAwaitsMe(group) {
            return !!group.poll?.multi && group.sessions.some((s) => this.awaitsMe(s));
        },

        pollHeading(info) {
            return `Poll ${info.letter}`.trim() + `, ${pluralCount(info.dates.length, 'date')}, ${pollRangeLabel(info.dates)}`;
        },

        // Month agenda: each poll of several dates is one row, at its first date in the month.
        get agendaRows() {
            const rows = [];
            const seen = {};
            for (const s of this.sessions) {
                const info = this.pollOf(s);
                if (info && info.multi) {
                    if (seen[info.id]) continue;
                    seen[info.id] = true;
                    rows.push({ key: 'poll:' + info.id, date: s.date, text: this.pollHeading(info), status: 'Suggested', cls: 'chip-Suggested' });
                } else {
                    rows.push({ key: s.id, date: s.date, text: this.getSessionTimeRangeZone(s), status: s.status, cls: `chip-${s.status}` });
                }
            }
            return rows;
        },

        async requestSessionStatusChange(status, session) {
            if (!session) return;
            if (status === 'Confirmed' && session.status !== 'Suggested') {
                this.showMessage('Only suggested sessions can be confirmed', 'error');
                return;
            }
            this.pendingPollWithdraw = '';

            // Cancel and Withdraw are Danger buttons: they always ask in the confirm dialog.
            if (status === 'Cancelled') {
                this.selectedSession = session;
                this.pendingSessionAction = status;
                const message = this.getSessionStatusWarning();
                this.pendingSessionAction = '';
                this.selectedSession = null;
                const withdrawing = session.status === 'Suggested';
                if (await this.askConfirm({ title: withdrawing ? 'Withdraw date' : 'Cancel session', message })) {
                    await this.updateSessionStatus(status, session);
                }
                return;
            }

            if (this.selectedSession?.id !== session.id || this.pendingSessionAction !== status) {
                this.selectedSession = session;
                this.pendingSessionAction = status;
                return;
            }

            this.pendingSessionAction = '';
            this.selectedSession = null;
            await this.updateSessionStatus(status, session);
        },

        async updateSessionStatus(status, session) {
            if (!session) return;
            const withdrawing = status === 'Cancelled' && session.status === 'Suggested';
            try {
                const response = await fetch(`/api/campaigns/${this.currentCampaignId}/sessions/${session.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status })
                });
                const data = await response.json();
                if (!response.ok) {
                    this.showMessage(data.error || `Failed to update session to ${status}`, 'error');
                    return;
                }
                this.showMessage(withdrawing ? 'Date withdrawn' : `Session ${status.toLowerCase()} successfully`, 'success');
                this.invalidateSessionCache(session.id);
                await this.refresh();
            } catch (error) {
                this.showMessage('Error updating session: ' + error.message, 'error');
            }
        },

        // Withdraw the poll: asks in the confirm dialog.
        async requestPollWithdraw(info) {
            if (!info) return;
            this.pendingPollWithdraw = '';
            this.pendingSessionAction = '';
            this.selectedSession = null;
            if (!(await this.askConfirm({ title: 'Withdraw poll', message: this.getPollWithdrawWarning(info) }))) return;
            try {
                const response = await fetch(`/api/campaigns/${this.currentCampaignId}/polls/${encodeURIComponent(info.id)}`, { method: 'DELETE' });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) {
                    this.showMessage(data.error || 'Failed to withdraw the poll', 'error');
                    return;
                }
                this.showMessage('Poll withdrawn', 'success');
                await this.refresh();
            } catch (error) {
                this.showMessage('Error withdrawing the poll: ' + error.message, 'error');
            }
        },

        async submitResponse(participation, session) {
            if (!session) return;
            this.pendingSessionAction = '';
            this.pendingPollWithdraw = '';
            this.selectedSession = null;
            try {
                const response = await fetch(`/api/campaigns/${this.currentCampaignId}/sessions/${session.id}/responses`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ participation })
                });
                const data = await response.json();
                if (!response.ok) {
                    this.showMessage(data.error || 'Failed to submit response', 'error');
                    return;
                }
                this.invalidateSessionCache(session.id);
                await this.refresh();
                this.showMessage('Response submitted!', 'success');
            } catch (error) {
                this.showMessage('Error submitting response: ' + error.message, 'error');
            }
        },

        getSessionStatusWarning() {
            const s = this.selectedSession;
            const info = this.pollOf(s);
            if (this.pendingSessionAction === 'Confirmed') {
                return (info && pollConfirmWarning(s, info.dates)) || 'Are you sure you want to confirm the session?';
            }
            if (this.pendingSessionAction === 'Cancelled') {
                if (s?.status === 'Suggested') {
                    // The last upcoming date counts as withdrawing the poll, so the players are told.
                    return `Withdraw ${formatShortDate(s.date)}?${info && info.dates.length === 1 ? ' Players will be told.' : ''}`;
                }
                return 'Are you sure you want to cancel the session?';
            }
            return '';
        },

        getPollWithdrawWarning(info) {
            return `Withdraw the poll? All ${pluralCount(info.dates.length, 'date')} and their replies will be removed. Players will be told.`;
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
