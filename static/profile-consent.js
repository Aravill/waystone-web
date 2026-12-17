// Profile › Consent form: your answers, one tap per topic, saved at once. With ?user_id= it is the
// same page read-only (the server decides who may read someone else's form).
// Relies on campaigns.js for CONSENT_SCALE, consentChipHtml, consentDay and escapeHtml.
window.consentPage = function () {
    return {
        displayName: window.waystoneCachedName || 'User',
        isAdmin: false,
        viewedId: '',
        isOwn: true,
        loading: true,
        error: '',
        form: null, // the GET payload
        answers: {},
        otherText: '',
        otherBusy: false,
        otherSavedAt: '',
        onlyUnanswered: false,
        scale: CONSENT_SCALE,
        messageVisible: false,
        messageText: '',
        messageType: '',
        messageTimer: null,

        async init() {
            let me = '';
            try {
                const userResponse = await fetch('/auth/current-user');
                if (!userResponse.ok) {
                    window.location.href = '/login.html';
                    return;
                }
                const user = await userResponse.json();
                this.displayName = user.display_name || user.username;
                this.isAdmin = (user.roles || []).includes('admin');
                me = user.user_id || user.id || '';
            } catch (error) {
                console.error('Auth check failed:', error);
                window.location.href = '/login.html';
                return;
            }
            const other = new URLSearchParams(location.search).get('user_id') || '';
            this.viewedId = other;
            this.isOwn = !other || other === me;
            await this.load();
        },

        async load() {
            this.loading = true;
            try {
                const url = this.isOwn ? '/api/consent' : '/api/consent/users/' + encodeURIComponent(this.viewedId);
                const response = await fetch(url);
                if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) {
                    window.location.href = '/login.html';
                    return;
                }
                const data = await response.json();
                if (response.status === 404) {
                    this.error = "This consent form isn't available.";
                    return;
                }
                if (!response.ok) throw new Error(data.error || 'Failed to load');
                this.answers = data.answers || {};
                this.otherText = data.other || '';
                this.otherSavedAt = data.other ? data.updated_at || '' : '';
                this.form = data;
                this.error = '';
            } catch (error) {
                this.error = 'Could not load the consent form: ' + error.message;
            } finally {
                this.loading = false;
            }
        },

        day: consentDay,
        escape: escapeHtml,
        chip(value, changedAt) { return consentChipHtml(value, changedAt); },
        answerValue(id) { return this.answers[id] ? this.answers[id].value : 0; },
        changedOf(id) { return this.answers[id] ? this.answers[id].changed_at : ''; },

        // New topics are the ones you haven't answered yet.
        get newIds() {
            return (this.form?.new_topic_ids || []).filter((id) => !this.answerValue(id));
        },
        isNew(id) { return this.newIds.includes(id); },
        get newNames() {
            const names = this.newIds.map((id) => (this.form.topics.find((t) => t.id === id) || {}).name).filter(Boolean);
            return names.join(', ');
        },

        topicsOf(groupId) {
            return (this.form?.topics || []).filter((t) => t.group_id === groupId && (!this.onlyUnanswered || !this.answerValue(t.id)));
        },
        get visibleGroups() {
            return (this.form?.groups || []).filter((g) => this.topicsOf(g.id).length > 0);
        },

        async setAnswer(topic, value) {
            const before = this.answers[topic.id];
            if (before && before.value === value) return;
            const wasAnswered = !!before;
            this.answers = { ...this.answers, [topic.id]: { value, changed_at: before ? before.changed_at : '' } };
            if (!wasAnswered) this.form.answered++;
            try {
                const response = await fetch('/api/consent/answers/' + encodeURIComponent(topic.id), {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ value })
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(data.error || 'Failed to save');
                this.answers = { ...this.answers, [topic.id]: data.answer };
                this.form.answered = data.answered;
                this.form.total = data.total;
                this.form.updated_at = data.updated_at;
                if (!this.form.started_at) this.form.started_at = data.updated_at;
                this.showMessage('Saved', 'success');
            } catch (error) {
                const answers = { ...this.answers };
                if (before) answers[topic.id] = before; else delete answers[topic.id];
                this.answers = answers;
                if (!wasAnswered) this.form.answered--;
                this.showMessage('Could not save: ' + error.message, 'error');
            }
        },

        async saveOther() {
            if (this.otherBusy) return;
            this.otherBusy = true;
            try {
                const response = await fetch('/api/consent/other', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text: this.otherText })
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(data.error || 'Failed to save');
                this.form.other = data.other;
                this.otherText = data.other;
                this.form.updated_at = data.updated_at;
                if (data.other && !this.form.started_at) this.form.started_at = data.updated_at;
                this.otherSavedAt = data.updated_at;
                this.showMessage('Saved', 'success');
            } catch (error) {
                this.showMessage('Could not save: ' + error.message, 'error');
            } finally {
                this.otherBusy = false;
            }
        },

        async handleLogout() {
            try {
                const response = await fetch('/auth/logout', { method: 'POST' });
                if (response.ok) window.location.href = '/login.html';
            } catch (error) {
                this.showMessage('Logout failed: ' + error.message, 'error');
            }
        },

        showMessage(text, type) {
            this.messageText = text;
            this.messageType = type;
            this.messageVisible = true;
            clearTimeout(this.messageTimer);
            this.messageTimer = setTimeout(() => { this.messageVisible = false; }, type === 'success' ? 2000 : 5000);
        }
    };
};
