// Home page Alpine component. Relies on campaigns.js (loaded first) for escapeHtml, userAvatarHtml,
// REPLY_GLYPHS, replyWord, formatShortDate, timeWithZone, getSessionEndTime, getSessionCounts, pluralCount and listJoin.
// The inbox wording comes from notifications.js (window.notificationsInbox), so Unread reads like the header inbox.
const INBOX = window.notificationsInbox ? window.notificationsInbox() : null;
const EMPTY_AGENDA = () => ({ in_progress: [], awaiting: [], ahead: [], games: [], open_to_join_count: 0, steps: null, previously: [], characters: [], open_to_join: [], consent: null });

window.dashboardPage = function () {
    return {
        ...userCalendarMixin(),
        displayName: window.waystoneCachedName || '',
        isAdmin: false,
        loading: true,
        loaded: false,
        loadError: '',
        busy: false,
        agenda: EMPTY_AGENDA(),
        unread: [],
        unreadCount: 0,
        doneGlyph: REPLY_GLYPHS.accepted,
        now: Date.now(),
        loadSeq: 0,
        heldPolls: [], // polls you replied to here: { poll, index }; they stay in "Waiting for your reply" until closed
        messageVisible: false,
        messageText: '',
        messageType: '',
        _messageTimer: null,
        pushNudge: '', // '' (hidden) | 'off' | 'ios'
        pushBusy: false,
        pushIosHint: window.waystonePush ? window.waystonePush.IOS_HINT : '',

        async init() {
            this.calBuildDays();
            try {
                const userResponse = await fetch('/auth/current-user');
                if (!userResponse.ok) {
                    window.location.href = '/login.html';
                    return;
                }
                const user = await userResponse.json();
                this.displayName = user.display_name || user.username;
                this.isAdmin = (user.roles || []).includes('admin');
            } catch (error) {
                console.error('Failed to fetch user info:', error);
                window.location.href = '/login.html';
                return;
            }
            this.loadUnread();
            this.loadPushNudge();
            this.calLoad({ select: true });
            await this.loadAgenda();
            // A session can start or end while the page is open: refresh every minute while visible,
            // when a notification arrives and when the tab comes back.
            const refresh = () => { this.loadAgenda(true); this.calLoad({ quiet: true }); this.loadUnread(); };
            // Kept so destroy() can remove them when Turbo swaps the page away (spike).
            const onRead = () => this.loadUnread();
            const onVisible = () => { if (!document.hidden) refresh(); };
            const onPageshow = (event) => { if (event.persisted) refresh(); };
            const timer = setInterval(() => { if (!document.hidden) refresh(); }, 60000);
            window.addEventListener('notifications:new', refresh);
            window.addEventListener('notifications:read', onRead);
            document.addEventListener('visibilitychange', onVisible);
            window.addEventListener('pageshow', onPageshow);
            this._cleanup = () => {
                clearInterval(timer);
                window.removeEventListener('notifications:new', refresh);
                window.removeEventListener('notifications:read', onRead);
                document.removeEventListener('visibilitychange', onVisible);
                window.removeEventListener('pageshow', onPageshow);
            };
        },

        destroy() {
            this._cleanup?.();
        },

        // quiet: a background refresh that keeps what is shown if it fails.
        async loadAgenda(quiet = false) {
            const seq = ++this.loadSeq; // an older response must not overwrite a newer one
            if (!quiet) this.loading = true;
            try {
                const response = await fetch('/api/agenda');
                if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) {
                    window.location.href = '/login.html';
                    return;
                }
                const data = await response.json();
                if (seq !== this.loadSeq) return;
                if (!response.ok) throw new Error(data.error || 'request failed');
                this.agenda = {
                    in_progress: data.in_progress || [],
                    awaiting: data.awaiting || [],
                    ahead: data.ahead || [],
                    games: data.games || [],
                    open_to_join_count: data.open_to_join_count || 0,
                    steps: data.steps || null,
                    previously: data.previously || [],
                    characters: data.characters || [],
                    open_to_join: data.open_to_join || [],
                    consent: data.consent || null
                };
                // Session times are the viewer's, not the game's.
                const a = this.agenda;
                [a.in_progress, a.ahead, a.previously, ...a.awaiting.map((p) => p.sessions)].forEach((list) => localizeSessions(list));
                this.now = Date.now();
                this.loaded = true;
                this.loadError = '';
                this.$nextTick(() => this.numberBlocks());
            } catch (error) {
                console.error('Failed to load the agenda:', error);
                if (!quiet) this.loadError = 'Could not load your agenda: ' + error.message;
            } finally {
                if (seq === this.loadSeq) this.loading = false;
            }
        },

        // Page awakening: mark the blocks that are on screen (x-show done) and number them top to bottom,
        // the two columns side by side, for the staggered rise in dashboard.css.
        numberBlocks() {
            const shown = (el) => el.offsetParent !== null;
            let n = 0;
            const mark = (el, i) => { el.dataset.aw = ''; el.style.setProperty('--i', i); };
            document.querySelectorAll('.home-page > section, .home-page > .home-status').forEach((el) => {
                if (shown(el)) mark(el, n++);
            });
            ['.home-main', '.home-side'].forEach((col, c) => {
                let k = 0;
                document.querySelectorAll(col + ' > section, ' + col + ' > p').forEach((el) => {
                    if (shown(el)) mark(el, n + k++ + c * 0.5);
                });
            });
        },

        // Nothing to show but the introduction: no games and nothing pending.
        get isNewcomer() {
            const a = this.agenda;
            return a.games.length === 0 && a.in_progress.length === 0 && a.awaiting.length === 0 && a.ahead.length === 0;
        },

        // The soonest Confirmed session in a game the viewer plays in or runs; followed games never take it.
        get nextSession() {
            return this.agenda.ahead.find((s) => s.role === 'player' || s.role === 'dm') || null;
        },
        // Everything else coming up (followed games included).
        get comingUp() {
            const next = this.nextSession;
            return this.agenda.ahead.filter((s) => s !== next);
        },

        // Getting started: the steps that apply (Discord only where linking is available).
        get stepList() {
            const st = this.agenda.steps;
            if (!st) return [];
            const nudge = this.characterNudges[0];
            const list = [];
            if (st.discord.available) {
                list.push({
                    id: 'discord', done: st.discord.done, title: 'Link Discord',
                    label: st.discord.done ? 'Link Discord' : 'Link Discord, so Waystone can message you',
                    text: 'Waystone will message you on Discord when a game needs you.',
                    button: 'Link Discord', href: '/auth/discord/start'
                });
            }
            list.push({
                id: 'game', done: st.game.done, title: 'Find a game', label: 'Find a game',
                text: "Sign up for one that suits you. The game master accepts players, and you'll be told when they do.",
                button: 'See the games', href: '/campaigns'
            });
            list.push({
                id: 'character', done: st.character.done, title: 'Choose a character', label: 'Choose a character',
                text: "Once you're in, pick or create a character for the game. You can bring them to other games in the same system later.",
                button: 'Choose a character', href: nudge ? '/games/' + encodeURIComponent(nudge.id) + '?character=1' : '/characters'
            });
            return list;
        },
        // A newcomer (in no game yet) gets the numbered list; anyone in a game gets one row.
        get stepsFull() {
            const st = this.agenda.steps;
            return !!st && !st.game.done;
        },
        get stepsDone() {
            return this.stepList.filter((st) => st.done).length;
        },
        get firstTodo() {
            return this.stepList.find((st) => !st.done) || null;
        },

        // Previously: games shown under "Catch up before you play" are left out here.
        get catchUpIds() {
            return this.agenda.in_progress.filter((s) => s.role === 'player' || s.role === 'dm').map((s) => s.campaign.id);
        },
        get prevList() {
            return this.agenda.previously.filter((p) => !this.catchUpIds.includes(p.campaign_id));
        },
        get prevLead() {
            return this.prevList.slice(0, 1);
        },
        get prevOthers() {
            return this.prevList.slice(1, 6);
        },
        // The full list stays on the page twice at most: the game's entry, as a 0 or 1 item list for x-for.
        prevFor(gameId) {
            return this.agenda.previously.filter((p) => p.campaign_id === gameId);
        },

        // Up to 2 open games on the side; the full Getting started box already shows them.
        get openToJoinSide() {
            return this.stepsFull ? [] : this.agenda.open_to_join.slice(0, 2);
        },

        // Games where the viewer is an accepted player with no character yet (optional, so a nudge only).
        get characterNudges() {
            return this.agenda.games.filter((g) => g.character_nudge);
        },

        // One line: what is on now, what awaits a reply, and the next game.
        get subtitle() {
            const a = this.agenda;
            const parts = [];
            if (a.in_progress.length > 0) {
                const names = a.in_progress.map((s) => s.campaign.title);
                const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
                parts.push(`${list} ${names.length > 1 ? 'are' : 'is'} in session now.`);
            }
            if (a.awaiting.length > 0) {
                parts.push(a.awaiting.length === 1 ? 'One poll awaits your reply.' : `${a.awaiting.length} polls await your reply.`);
            }
            const nudges = this.characterNudges.length;
            if (nudges > 0) {
                parts.push(nudges === 1 ? 'One game needs your character.' : `${nudges} games need your character.`);
            }
            const next = this.nextSession;
            if (next) {
                parts.push(`Your next game is ${parseDateLocal(next.date).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}.`);
            }
            if (this.stepsFull) {
                parts.length = 0;
                parts.push(`Waystone is where the Waystone Discord organises its games. ${this.stepList.length === 3 ? 'Three steps' : 'Two steps'} and you're at a table.`);
            }
            if (parts.length === 0) {
                parts.push(this.isNewcomer ? 'Find a game to get started.' : 'No replies needed right now.');
            }
            return parts.join(' ');
        },

        get zoneNote() {
            return this.comingUp.some((s) => s.timezone) ? 'Times are shown in your time zone.' : '';
        },

        gameUrl(s) {
            return '/games/' + encodeURIComponent(s.campaign.id);
        },
        shortDate(s) {
            return formatShortDate(s.date);
        },
        // "19:00–23:00 CET", or "18:00–22:00 (19:00–23:00 CET)" for a viewer in another zone
        timeRange(s) {
            return s.time ? timeWithZone(s.time + '–' + getSessionEndTime(s), s) : '';
        },
        statusClass(status) {
            return campaignStatusClass(status);
        },
        dmName(s) {
            return s.campaign.dm_user?.display_name || 'the DM';
        },
        userAvatarHtml(u, link) {
            return userAvatarHtml(u, link);
        },
        // The red-letter date: month, day number and weekday.
        dayParts(s, short = false) {
            const d = parseDateLocal(s.date);
            return {
                month: d.toLocaleDateString('en-US', { month: 'short' }),
                day: d.getDate(),
                weekday: d.toLocaleDateString('en-US', { weekday: short ? 'short' : 'long' })
            };
        },
        // "Friday, Dec 5, 19:00–23:00 CET"
        whenLine(s) {
            const day = parseDateLocal(s.date).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
            return s.time ? day + ', ' + this.timeRange(s) : day;
        },
        // "today", "tomorrow" or "in 3 days"
        soonWord(s) {
            const today = new Date(this.now);
            today.setHours(0, 0, 0, 0);
            const days = Math.round((parseDateLocal(s.date) - today) / 86400000);
            if (days <= 0) return 'today';
            return days === 1 ? 'tomorrow' : 'in ' + days + ' days';
        },
        roleChip(s) {
            return s.role === 'dm' ? 'You run this' : 'You play';
        },
        // The viewer's reply with a glyph, so colour never carries it alone.
        myReplyHtml(s) {
            const p = s.current_user_participation;
            if (p === 'Accepted') return REPLY_GLYPHS.accepted + " You're coming";
            if (p === 'Tentative') return '? Maybe';
            if (p === 'Declined') return REPLY_GLYPHS.declined + ' Not coming';
            return 'No reply yet';
        },
        // Players who said yes or maybe, with the mark that tells which.
        company(s) {
            return (s.replies || [])
                .filter((r) => r.participation === 'Accepted' || r.participation === 'Tentative')
                .map((r) => ({ user: r.user, accepted: r.participation === 'Accepted' }));
        },
        comingLabel(s) {
            const replies = s.replies || [];
            return "Who's coming (" + replies.filter((r) => r.participation === 'Accepted').length + ' of ' + replies.length + ')';
        },
        // "3 yes, 1 maybe, 1 no reply" (zero parts left out)
        dmReplies(s) {
            const c = getSessionCounts(s);
            const parts = [];
            if (c.accepted) parts.push(c.accepted + ' yes');
            if (c.tentative) parts.push(c.tentative + ' maybe');
            if (c.declined) parts.push(c.declined + ' no');
            if (c.awaiting) parts.push(c.awaiting + ' no reply');
            return parts.length ? parts.join(', ') : 'No players yet';
        },
        // "♛ Simon, one-shot, 2 seats left" for an Open to join card
        openMeta(g) {
            const parts = ['♛ ' + (g.dm_name || 'the DM')];
            if (g.type) parts.push(g.type.toLowerCase());
            if (g.seats_left !== null && g.seats_left !== undefined) parts.push(g.seats_left === 1 ? '1 seat left' : g.seats_left + ' seats left');
            return parts.join(', ');
        },
        statusWord(status) {
            return status ? status.charAt(0).toUpperCase() + status.slice(1) : '';
        },

        // Previously: the session's name from its page title ("{game}: 2026-03-14 – The Dark Waystone"), else "Session N".
        sessionName(p) {
            let t = (p.page && p.page.title) || '';
            const prefix = p.title + ': ';
            if (t.startsWith(prefix)) t = t.slice(prefix.length);
            const m = t.match(/^\d{4}-\d{2}-\d{2} – (.+)$/);
            return m ? m[1] : '';
        },
        pageName(p) {
            return this.sessionName(p) || 'Session ' + p.number;
        },
        prevEyebrow(p, withGame) {
            const parts = [];
            if (withGame) parts.push(p.title);
            parts.push('Session ' + p.number, formatShortDate(p.date));
            if (p.page && p.page.author) parts.push('written by ' + p.page.author);
            return parts.join(', ');
        },
        prevOtherLine(p) {
            if (!p.page) return 'Session ' + p.number + ', no write-up yet';
            const name = this.sessionName(p);
            return 'Session ' + p.number + (name ? ', ' + name : '');
        },
        pageUrl(p) {
            return '/codices/p/' + encodeURIComponent(p.page.id) + '/journal';
        },
        // Creates the session's journal page (or finds it) and opens its editor.
        async writeEntry(p) {
            if (this.busy) return;
            this.busy = true;
            try {
                const response = await fetch(`/api/campaigns/${encodeURIComponent(p.campaign_id)}/journal/${encodeURIComponent(p.session_id)}`, { method: 'POST' });
                if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) {
                    window.location.href = '/login.html';
                    return;
                }
                const data = await response.json();
                if (!response.ok) {
                    this.showMessage(data.error || 'Could not start the entry', 'error');
                    await this.loadAgenda(true);
                    return;
                }
                window.waystoneGo('/codices/p/' + encodeURIComponent(data.page.id) + '/journal/edit');
            } catch (error) {
                this.showMessage('Error: ' + error.message, 'error');
            } finally {
                this.busy = false;
            }
        },

        // The nudge shows when this browser could get push and isn't subscribed; "Not now" hides it here only.
        async loadPushNudge() {
            try {
                if (!window.waystonePush || localStorage.getItem('waystone-push-nudge') === 'hidden') return;
                const { state } = await window.waystonePush.state();
                this.pushNudge = state === 'off' || state === 'ios' ? state : '';
            } catch (error) {
                console.error('Push check failed:', error);
            }
        },

        async pushTurnOn() {
            this.pushBusy = true;
            try {
                await window.waystonePush.turnOn();
                this.pushNudge = '';
                this.showMessage('Push is on for this device.', 'success');
            } catch (error) {
                this.showMessage(error.message || 'Could not turn on push.', 'error');
            } finally {
                this.pushBusy = false;
            }
        },

        // The consent form card: what is left, in words.
        get consentText() {
            const c = this.agenda.consent;
            if (!c) return '';
            if (c.answered === 0) return 'Fill in your consent form: it tells your DMs which topics to avoid or warn you about.';
            const names = c.new_topics || [];
            if (names.length > 0 && names.length === c.total - c.answered) return 'New topics to answer: ' + names.join(', ');
            const left = c.total - c.answered;
            return left + (left === 1 ? ' topic' : ' topics') + ' left to answer';
        },

        get consentPercent() {
            const c = this.agenda.consent;
            return c && c.total > 0 ? Math.round(100 * c.answered / c.total) : 0;
        },

        async consentNotNow() {
            try {
                const response = await fetch('/api/consent/hide-nudge', { method: 'POST' });
                if (!response.ok) throw new Error('request failed');
                if (this.agenda.consent) this.agenda.consent.show = false;
            } catch (error) {
                this.showMessage('Error: ' + error.message, 'error');
            }
        },

        pushNotNow() {
            try { localStorage.setItem('waystone-push-nudge', 'hidden'); } catch (error) { /* private mode: hidden until reload */ }
            this.pushNudge = '';
        },

        async hideSteps() {
            try {
                const response = await fetch('/api/profile/home-steps/hide', { method: 'POST' });
                if (!response.ok) throw new Error('request failed');
                this.agenda.steps = null;
            } catch (error) {
                this.showMessage('Could not hide the steps: ' + error.message, 'error');
            }
        },

        // Unread: the five newest unread notifications, worded like the header inbox.
        async loadUnread() {
            try {
                const response = await fetch('/api/notifications?unread=1&limit=5');
                if (!response.ok) return;
                const data = await response.json();
                this.unread = data.notifications || [];
                this.unreadCount = data.unread_count || 0;
            } catch (error) {
                console.error('Failed to load unread notifications:', error);
            }
        },
        notifText(n) {
            return INBOX ? INBOX.message(n) : '';
        },
        notifAgo(n) {
            const when = INBOX ? INBOX.timeAgo(n.created_at) : '';
            return n.campaign_title ? n.campaign_title + ', ' + when : when;
        },
        openInbox() {
            document.querySelector('.notif-btn')?.click();
        },
        awaitMeta(s) {
            const c = getSessionCounts(s);
            const replied = c.accepted + c.tentative + c.declined;
            return `${this.timeRange(s)}, proposed by ♛ ${this.dmName(s)}. ${replied} of ${c.total} have replied.`;
        },
        // A poll card: "3 dates, proposed by ♛ X."; a poll of one date reads like a single suggestion.
        pollMeta(p) {
            if (p.sessions.length === 1) return this.awaitMeta(p.sessions[0]);
            return `${pluralCount(p.sessions.length, 'date')}, proposed by ♛ ${this.dmName(p)}.`;
        },

        // "Began 18:00 CET, ends 22:00, 1h 20m left"
        nowWhen(s) {
            return `Began ${timeWithZone(s.time, s)}, ends ${getSessionEndTime(s)}, ${this.timeLeft(s)}`;
        },
        timeLeft(s) {
            const minutes = Math.max(0, Math.ceil((new Date(s.end_at).getTime() - this.now) / 60000));
            if (minutes < 1) return 'less than a minute left';
            const h = Math.floor(minutes / 60);
            const m = minutes % 60;
            return (h ? `${h}h ` : '') + (h && !m ? '' : `${m}m `) + 'left';
        },
        acceptedUsers(s) {
            return (s.replies || []).filter((r) => r.participation === 'Accepted').map((r) => r.user);
        },
        mineText(s) {
            return 'Your reply: ' + (s.current_user_participation ? replyWord(s.current_user_participation) : 'no reply yet');
        },

        // The viewer's own reply on a row, with a glyph so colour never carries it alone.
        mineHtml(s) {
            if (s.role !== 'player') return '';
            const p = s.current_user_participation;
            if (p === 'Accepted') return REPLY_GLYPHS.accepted + ' ' + replyWord(p);
            if (p === 'Tentative') return '? ' + replyWord(p);
            if (p === 'Declined') return REPLY_GLYPHS.declined + ' ' + replyWord(p);
            return s.status === 'Suggested' ? 'Your reply?' : 'No reply yet';
        },
        mineClass(s) {
            const p = s.current_user_participation;
            return p === 'Accepted' ? 'reply-accepted' : p === 'Tentative' ? 'reply-tentative' : p === 'Declined' ? 'reply-nay' : s.status === 'Suggested' ? 'is-you' : 'reply-none';
        },
        gameMeta(g) {
            const played = parseInt(g.played_sessions_count, 10) || 0;
            const sessions = played > 0 ? `${played} session${played === 1 ? '' : 's'} played` : 'No session yet';
            return g.role === 'dm' ? `♛ You are the DM. ${sessions}.` : `Player, ${sessions.charAt(0).toLowerCase()}${sessions.slice(1)}`;
        },

        // "Waiting for your reply" with the polls you answered here put back where they were, so you can
        // double-check the dates; each stays until you close it (or the page reloads).
        get awaitingShown() {
            const list = this.agenda.awaiting.slice();
            for (const h of this.heldPolls) {
                if (!list.some((p) => p.poll_id === h.poll.poll_id)) list.splice(Math.min(h.index, list.length), 0, h.poll);
            }
            return list;
        },
        pollAnswered(p) {
            return !this.agenda.awaiting.some((a) => a.poll_id === p.poll_id);
        },
        closeHeldPoll(p) {
            this.heldPolls = this.heldPolls.filter((h) => h.poll.poll_id !== p.poll_id);
        },

        // A reply sent from the month: the blocks under it follow (a poll kept on screen after its answer included).
        calAfterReply(id, participation) {
            for (const h of this.heldPolls) for (const s of h.poll.sessions) if (s.id === id) s.current_user_participation = participation;
            this.loadAgenda(true);
        },

        async reply(participation, s) {
            if (this.busy) return;
            this.busy = true;
            const shown = this.awaitingShown;
            const poll = shown.find((p) => p.sessions.some((x) => x.id === s.id));
            try {
                const response = await fetch(`/api/campaigns/${encodeURIComponent(s.campaign.id)}/sessions/${encodeURIComponent(s.id)}/responses`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ participation })
                });
                if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) {
                    window.location.href = '/login.html';
                    return;
                }
                const data = await response.json();
                if (!response.ok) {
                    this.showMessage(data.error || 'Failed to send your reply', 'error');
                } else {
                    this.showMessage(`Your reply for ${s.campaign.title}: ${replyWord(participation)}`, 'success');
                    if (poll) {
                        s.current_user_participation = participation;
                        const held = { poll, index: shown.indexOf(poll) };
                        this.heldPolls = this.heldPolls.filter((h) => h.poll.poll_id !== poll.poll_id).concat(held);
                    }
                }
                this.calLoad({ quiet: true });
                await this.loadAgenda(true);
            } catch (error) {
                this.showMessage('Error sending your reply: ' + error.message, 'error');
            } finally {
                this.busy = false;
            }
        },

        async handleLogout() {
            try {
                const response = await fetch('/auth/logout', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' }
                });
                if (response.ok) {
                    window.location.href = '/login.html';
                } else {
                    this.showMessage('Log out failed. Try again.', 'error');
                }
            } catch (error) {
                console.error('Error logging out:', error);
                this.showMessage('Log out failed. Try again.', 'error');
            }
        },

        showMessage(text, type) {
            this.messageText = text;
            this.messageType = type;
            this.messageVisible = true;
            clearTimeout(this._messageTimer);
            this._messageTimer = setTimeout(() => { this.messageVisible = false; }, 5000);
        }
    };
};
