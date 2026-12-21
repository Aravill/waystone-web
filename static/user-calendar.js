// The user calendar (docs/design/user-calendar.md): one month of every session of every game the viewer
// is in, from GET /api/calendar. The /calendar page and Home both spread userCalendarMixin into
// their Alpine component. Turbo never unloads scripts, so every top-level name here is unique across the
// app's scripts, and every member of the mixin starts with "cal" so it can't meet a page's own.
// Needs campaigns.js: gameColour, gameShortName, sessionStartDate, dateKey, clockTime, sessionZoneNote,
// parseDateLocal, REPLY_GLYPHS.

// A session with no duration still takes this long when looking for clashes (as Discord events do).
const UCAL_FALLBACK_MIN = 240;

// ranges: [{id, start, end}] (Dates) -> {id: [ranges that overlap it]}. A flat list of ranges, not
// sessions, so busy blocks from imported calendars can join later.
function ucalClashes(ranges) {
    const out = {};
    for (let i = 0; i < ranges.length; i++) {
        for (let j = i + 1; j < ranges.length; j++) {
            const a = ranges[i];
            const b = ranges[j];
            if (a.start < b.end && b.start < a.end) {
                (out[a.id] = out[a.id] || []).push(b);
                (out[b.id] = out[b.id] || []).push(a);
            }
        }
    }
    return out;
}

function userCalendarMixin() {
    return {
        calMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
        calDays: [],
        calGames: [],
        calGameById: {},
        calShort: {},
        calEntries: [],
        calByDay: {},
        calClash: {},
        calPollLetter: {},
        calSelected: '',
        calSelectDefault: false, // the next month to arrive selects its default day
        calLoading: true,
        calLoaded: false,
        calSeq: 0,
        calReplying: {}, // session id -> the reply being sent
        calHidden: {},
        calShowFollowed: true,
        calRaw: [],

        calMonthKey() {
            return `${this.calMonth.getFullYear()}-${String(this.calMonth.getMonth() + 1).padStart(2, '0')}`;
        },

        calIsThisMonth() {
            const now = new Date();
            return this.calMonth.getFullYear() === now.getFullYear() && this.calMonth.getMonth() === now.getMonth();
        },

        calMonthLabel() {
            return this.calMonth.toLocaleDateString('en-US', { month: 'long' });
        },

        calYearLabel() {
            return String(this.calMonth.getFullYear());
        },

        // The grid: Monday on or before the 1st to Sunday on or after the last day.
        calBuildDays() {
            const first = new Date(this.calMonth.getFullYear(), this.calMonth.getMonth(), 1);
            const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
            const from = new Date(first);
            from.setDate(from.getDate() - ((from.getDay() + 6) % 7));
            const to = new Date(last);
            to.setDate(to.getDate() + ((7 - to.getDay()) % 7));
            const today = dateKey(new Date());
            const days = [];
            for (const d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
                const date = new Date(d);
                const key = dateKey(date);
                days.push({ key, date, inMonth: date.getMonth() === first.getMonth(), isToday: key === today, isPast: key < today });
            }
            this.calDays = days;
        },

        calPrevMonth() {
            this.calMonth = new Date(this.calMonth.getFullYear(), this.calMonth.getMonth() - 1, 1);
            this.calBuildDays();
            return this.calLoad({ select: true });
        },

        calNextMonth() {
            this.calMonth = new Date(this.calMonth.getFullYear(), this.calMonth.getMonth() + 1, 1);
            this.calBuildDays();
            return this.calLoad({ select: true });
        },

        // select: choose the month's default day once it is in. quiet: a background refresh, which fails silently.
        async calLoad({ select = false, quiet = false } = {}) {
            const seq = ++this.calSeq; // an older response must not overwrite a newer one
            if (select) this.calSelectDefault = true; // kept if a refresh overtakes this load
            this.calLoading = true;
            try {
                const response = await fetch(`/api/calendar?month=${this.calMonthKey()}`);
                if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) {
                    window.location.href = '/login.html';
                    return;
                }
                const data = await response.json();
                if (seq !== this.calSeq) return;
                if (!response.ok) throw new Error(data.error || 'request failed');
                this.calGames = data.games || [];
                this.calRaw = data.sessions || [];
                // A reply still on its way is not in this payload
                for (const s of this.calRaw) if (this.calReplying[s.id]) s.current_user_participation = this.calReplying[s.id];
                this.calLoaded = true;
                this.calBuildDays(); // "today" moves on while the page stays open
                this.calRebuild();
                if (this.calSelectDefault) this.calSelected = this.calDefaultKey();
                this.calSelectDefault = false;
            } catch (error) {
                if (seq === this.calSeq && !quiet) this.showMessage('Could not load the calendar: ' + error.message, 'error');
            } finally {
                if (seq === this.calSeq) this.calLoading = false;
            }
        },

        // Everything derived from the payload; runs again after a reply or a chip change.
        calRebuild() {
            const now = new Date();
            const byId = {};
            for (const g of this.calGames) byId[g.id] = g;
            this.calGameById = byId;
            const short = {};
            const members = this.calGames;
            for (const g of members) short[g.id] = gameShortName(g, members);
            this.calShort = short;

            const entries = this.calRaw.map((s) => {
                const start = sessionStartDate(s);
                const end = new Date(start.getTime() + (s.duration || 0) * 60000);
                const game = byId[s.campaign_id] || {};
                return Object.assign(s, {
                    start,
                    end,
                    clashEnd: new Date(start.getTime() + (s.duration || UCAL_FALLBACK_MIN) * 60000),
                    key: dateKey(start),
                    game,
                    role: game.role || '',
                    past: start <= now
                });
            });
            this.calEntries = entries;

            // Clashes come from the whole payload, so a hidden game still clashes.
            const ranges = entries
                .filter((e) => (e.role === 'dm' || e.role === 'player') && e.status !== 'Cancelled' && e.current_user_participation !== 'Declined')
                .map((e) => ({ id: e.id, start: e.start, end: e.clashEnd, entry: e }));
            this.calClash = ucalClashes(ranges);

            const byDay = {};
            const keys = new Set(this.calDays.map((d) => d.key));
            for (const e of entries) {
                if (!keys.has(e.key) || !this.calVisible(e)) continue;
                (byDay[e.key] = byDay[e.key] || []).push(e);
            }
            this.calByDay = byDay;

            // Poll letters, in the order of each poll's first date in the grid.
            const letters = {};
            let n = 0;
            for (const e of entries) {
                if (e.status !== 'Suggested' || !(e.poll_count > 1) || !(e.poll_index > 0) || !keys.has(e.key)) continue;
                const pk = e.campaign_id + '/' + e.poll_id;
                if (!letters[pk]) letters[pk] = String.fromCharCode(65 + n++ % 26);
            }
            this.calPollLetter = letters;
        },

        calVisible(e) {
            return e.role === 'follower' ? this.calShowFollowed : !this.calHidden[e.campaign_id];
        },

        calShown(key) {
            return (this.calByDay[key] || []).slice(0, 3);
        },

        calMore(key) {
            return Math.max(0, (this.calByDay[key] || []).length - 3);
        },

        calHas(key) {
            return (this.calByDay[key] || []).length > 0;
        },

        calDayClass(day) {
            const e = this.calByDay[day.key] || [];
            return {
                out: !day.inMonth,
                today: day.isToday,
                past: day.isPast,
                'is-selected': day.key === this.calSelected,
                'has-clash': e.some((x) => this.calClash[x.id]),
                'has-need': this.calNeeds(day.key)
            };
        },

        // A poll date the viewer still owes a reply on.
        calNeeds(key) {
            return (this.calByDay[key] || []).some((e) => this.calOwes(e));
        },

        calOwes(e) {
            return e.role === 'player' && e.status === 'Suggested' && e.poll_index > 0 && !e.current_user_participation && !e.past;
        },

        calDayLabel(day) {
            const list = this.calByDay[day.key] || [];
            const date = day.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
            const parts = [date, list.length ? `${list.length} ${list.length === 1 ? 'session' : 'sessions'}` : 'nothing planned'];
            if (list.some((x) => this.calClash[x.id])) parts.push('clash');
            if (this.calNeeds(day.key)) parts.push('reply needed');
            return parts.join(', ');
        },

        calEntryClass(e) {
            return {
                'is-poll': e.status === 'Suggested',
                'is-cancelled': e.status === 'Cancelled',
                'is-clash': !!this.calClash[e.id],
                'is-need': this.calOwes(e)
            };
        },

        // The mark at the end of a cell entry: DM for the viewer's own games, "reply" when one is owed, else their answer.
        calEntryMark(e) {
            if (e.role === 'dm') return 'DM';
            if (this.calOwes(e)) return 'reply';
            const kind = { Accepted: 'accepted', Tentative: 'tentative', Declined: 'declined' }[e.current_user_participation];
            return e.role === 'player' && kind ? REPLY_GLYPHS[kind] : '';
        },

        calMarkClass(e) {
            if (this.calOwes(e)) return 'ucal-mark--reply';
            const kind = { Accepted: 'accepted', Tentative: 'tentative', Declined: 'declined' }[e.current_user_participation];
            return e.role === 'player' && kind ? 'ucal-mark--' + kind : '';
        },

        calSelect(day) {
            this.calSelected = day.key;
        },

        calSelectedEntries() {
            return this.calByDay[this.calSelected] || [];
        },

        calHeading() {
            if (!this.calSelected) return '';
            return parseDateLocal(this.calSelected).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
        },

        // Today if it has something; else the first day with something from today on (from the 1st when today
        // isn't in this month); else today when it is in this month, else the 1st.
        calDefaultKey() {
            const today = dateKey(new Date());
            const inMonth = this.calDays.filter((d) => d.inMonth);
            const todayShown = inMonth.some((d) => d.key === today);
            if (todayShown && this.calHas(today)) return today;
            const from = todayShown ? today : inMonth[0].key;
            const next = inMonth.find((d) => d.key >= from && this.calHas(d.key));
            if (next) return next.key;
            return todayShown ? today : inMonth[0].key;
        },

        // "22:30–02:30 (23:30–03:30 CET)": the viewer's time, then the game's own when it differs.
        calTimeRange(e) {
            const range = e.duration > 0 ? `${clockTime(e.start)}–${clockTime(e.end)}` : clockTime(e.start);
            const note = sessionZoneNote(e, e.start);
            return note ? `${range} ${note}` : range;
        },

        calPollLine(e) {
            if (e.status !== 'Suggested' || !(e.poll_count > 1)) return '';
            const letter = this.calPollLetter[e.campaign_id + '/' + e.poll_id] || '';
            return `Poll ${letter}, date ${e.poll_index} of ${e.poll_count}`;
        },

        calPollTag(e) {
            return e.status === 'Suggested' && e.poll_count > 1 ? this.calPollLetter[e.campaign_id + '/' + e.poll_id] || '' : '';
        },

        calClashLines(e) {
            return (this.calClash[e.id] || []).map((r) => {
                const o = r.entry;
                return `Clashes with ${o.game.title}, ${clockTime(o.start)} (${o.status === 'Suggested' ? 'poll date' : o.status})`;
            });
        },

        calCanReply(e) {
            return e.role === 'player' && !e.past && e.status !== 'Cancelled';
        },

        async calReply(e, participation) {
            if (this.calReplying[e.id] || e.current_user_participation === participation) return;
            const before = e.current_user_participation;
            this.calReplying = { ...this.calReplying, [e.id]: participation };
            e.current_user_participation = participation;
            this.calRebuild();
            try {
                const response = await fetch(`/api/campaigns/${e.campaign_id}/sessions/${e.id}/responses`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ participation })
                });
                if (!response.ok) {
                    const data = await response.json().catch(() => ({}));
                    throw new Error(data.error || 'Failed to submit response');
                }
            } catch (error) {
                // A refresh may have replaced the entry meanwhile
                for (const s of this.calRaw) if (s.id === e.id) s.current_user_participation = before;
                this.calRebuild();
                this.showMessage('Could not save your reply: ' + error.message, 'error');
            } finally {
                const next = { ...this.calReplying };
                delete next[e.id];
                this.calReplying = next;
            }
            this.calLoad({ quiet: true });
            this.calAfterReply?.(e.id, e.current_user_participation); // Home refreshes its other blocks
        },

        calDmLine(e) {
            const total = e.game.player_count || 0;
            return `You run this · ${Math.max(0, total - (e.pending_count || 0))} of ${total} replied`;
        },

        calGameUrl(e) {
            const base = '/games/' + encodeURIComponent(e.campaign_id) + '/calendar';
            return e.status === 'Suggested' && e.poll_id
                ? `${base}?poll=${encodeURIComponent(e.poll_id)}`
                : `${base}?session=${encodeURIComponent(e.id)}`;
        },

        // Filter chips: a member game that is live or has an entry in the month shown.
        calChips() {
            const shown = new Set(this.calDays.map((d) => d.key));
            const withEntry = new Set(this.calEntries.filter((e) => shown.has(e.key)).map((e) => e.campaign_id));
            return this.calGames
                .filter((g) => g.role !== 'follower' && (!['Finished', 'Cancelled'].includes(g.status) || withEntry.has(g.id)))
                .sort((a, b) => a.title.localeCompare(b.title));
        },

        calHasFollowed() {
            return this.calGames.some((g) => g.role === 'follower');
        },

        calToggleChip(id) {
            this.calHidden = { ...this.calHidden, [id]: !this.calHidden[id] };
            this.calRebuild();
        },

        calToggleFollowed() {
            this.calShowFollowed = !this.calShowFollowed;
            this.calRebuild();
        }
    };
}

// The /calendar page.
window.userCalendarPage = () => ({
    ...userCalendarMixin(),
    messageText: '',
    messageType: 'success',
    messageVisible: false,
    messageTimer: null,

    init() {
        this.calBuildDays();
        this.calLoad({ select: true });
    },

    destroy() {
        clearTimeout(this.messageTimer);
    },

    showMessage(text, type) {
        this.messageText = text;
        this.messageType = type;
        this.messageVisible = true;
        clearTimeout(this.messageTimer);
        this.messageTimer = setTimeout(() => { this.messageVisible = false; }, 5000);
    }
});
