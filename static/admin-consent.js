// Admin › Consent: the topic editor. It edits a draft of groups and topics; nothing is saved until
// Save changes, which sends the whole draft (the server diffs it). Retire, never delete: answers stay.
window.adminConsentPage = function () {
    let seq = 0;
    const nextKey = () => 'k' + (++seq);
    // Server groups -> draft (each row gets a local key for x-for).
    const toDraft = (groups) => (groups || []).map((g) => ({
        key: nextKey(), id: g.id, name: g.name, retired: !!g.retired,
        topics: (g.topics || []).map((t) => ({ key: nextKey(), id: t.id, name: t.name, hint: t.hint || '', retired: !!t.retired }))
    }));
    const plain = (draft) => draft.map((g) => ({
        id: g.id, name: g.name.trim(), retired: g.retired,
        topics: g.topics.map((t) => ({ id: t.id, name: t.name.trim(), hint: (t.hint || '').trim(), retired: t.retired }))
    }));

    return {
        displayName: window.waystoneCachedName || '',
        isAdmin: false,
        loaded: false,
        busy: false,
        groups: [], // the draft
        saved: [], // as last loaded or saved, same shape
        recipients: 0,
        confirmDialog: { open: false, title: '', message: '', confirmLabel: '', danger: false, resolve: null },
        messageVisible: false,
        messageText: '',
        messageType: '',
        messageTimer: null,

        async init() {
            try {
                const res = await fetch('/auth/current-user');
                if (!res.ok) { window.location.href = '/login.html'; return; }
                const user = await res.json();
                this.displayName = user.display_name || user.username;
                this.isAdmin = (user.roles || []).includes('admin');
                if (!this.isAdmin) { window.waystoneGo('/'); return; }
            } catch {
                window.location.href = '/login.html';
                return;
            }
            this._beforeUnload = (event) => {
                if (this.dirty) { event.preventDefault(); event.returnValue = ''; }
            };
            window.addEventListener('beforeunload', this._beforeUnload);
            await this.load();
        },

        // Turbo swaps the page away (turbo-glue.js): the window listener goes with it.
        destroy() {
            if (this._beforeUnload) window.removeEventListener('beforeunload', this._beforeUnload);
        },

        async load() {
            try {
                const res = await fetch('/api/admin/consent');
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'failed');
                this.apply(data);
                this.loaded = true;
            } catch (error) {
                this.showMessage('Failed to load the consent topics: ' + error.message, 'error');
            }
        },

        apply(data) {
            this.groups = toDraft(data.groups);
            this.saved = plain(toDraft(data.groups));
            this.recipients = data.recipients || 0;
        },

        // ---- Draft ----
        get dirty() {
            return this.loaded && JSON.stringify(plain(this.groups)) !== JSON.stringify(this.saved);
        },
        get subtitle() {
            const active = this.groups.filter((g) => !g.retired);
            const topics = active.reduce((n, g) => n + g.topics.filter((t) => !t.retired).length, 0);
            const retired = this.retiredList().length;
            return `${active.length} groups · ${topics} topics${retired ? ' · ' + retired + ' retired' : ''}. Players answer each as "How OK are you with …?" on a 1-4 scale.`;
        },
        activeGroups() { return this.groups.filter((g) => !g.retired); },
        activeTopics(g) { return g.topics.filter((t) => !t.retired); },
        savedTopic(id) {
            for (const g of this.saved) for (const t of g.topics) if (t.id === id) return t;
            return null;
        },
        wasName(t) {
            const old = this.savedTopic(t.id);
            return old && old.name !== t.name.trim() && t.name.trim() ? old.name : '';
        },

        addGroup() {
            this.groups.push({ key: nextKey(), id: '', name: '', retired: false, topics: [] });
            this.$nextTick(() => {
                const inputs = document.querySelectorAll('.cadm-group-head input');
                inputs[inputs.length - 1]?.focus();
            });
        },
        addTopic(g) {
            g.topics.push({ key: nextKey(), id: '', name: '', hint: '', retired: false });
            this.$nextTick(() => {
                const rows = document.querySelectorAll('.cadm-row.is-new input[aria-label="Topic"]');
                rows[rows.length - 1]?.focus();
            });
        },
        moveGroup(g, dir) {
            const active = this.activeGroups();
            const other = active[active.indexOf(g) + dir];
            if (!other) return;
            const a = this.groups.indexOf(g), b = this.groups.indexOf(other);
            [this.groups[a], this.groups[b]] = [this.groups[b], this.groups[a]];
            this.groups = [...this.groups];
        },
        moveTopic(g, t, dir) {
            const active = this.activeTopics(g);
            const other = active[active.indexOf(t) + dir];
            if (!other) return;
            const a = g.topics.indexOf(t), b = g.topics.indexOf(other);
            [g.topics[a], g.topics[b]] = [g.topics[b], g.topics[a]];
            g.topics = [...g.topics];
        },
        moveTopicTo(t, from, key) {
            const to = this.groups.find((g) => g.key === key);
            if (!to || to === from) return;
            from.topics = from.topics.filter((x) => x !== t);
            to.topics.push(t);
        },
        retireTopic(g, t) {
            if (!t.id) g.topics = g.topics.filter((x) => x !== t);
            else t.retired = true;
        },
        retireGroup(g) {
            if (!g.id) { this.groups = this.groups.filter((x) => x !== g); return; }
            g.topics = g.topics.filter((t) => t.id);
            g.topics.forEach((t) => { t.retired = true; });
            g.retired = true;
        },
        retiredList() {
            const list = [];
            for (const g of this.groups) {
                if (g.retired) {
                    const n = g.topics.length;
                    list.push({ key: 'g' + g.key, kind: 'group', ref: g, name: g.name, where: 'Group · ' + n + (n === 1 ? ' topic' : ' topics') });
                } else {
                    for (const t of g.topics.filter((x) => x.retired)) list.push({ key: 't' + t.key, kind: 'topic', ref: t, group: g, name: t.name, where: g.name });
                }
            }
            return list;
        },
        restore(r) {
            if (r.kind === 'group') {
                r.ref.retired = false;
                r.ref.topics.forEach((t) => { t.retired = false; });
            } else {
                r.ref.retired = false;
            }
        },
        changeSummary() {
            const cur = plain(this.groups);
            const was = {};
            for (const g of this.saved) { was[g.id] = { retired: g.retired, name: g.name }; for (const t of g.topics) was[t.id] = { retired: t.retired, name: t.name, group: g.id }; }
            let added = 0, renamed = 0, retired = 0, restored = 0, moved = 0, groupsNew = 0;
            for (const g of cur) {
                if (!g.id) { if (!g.retired) groupsNew++; } else if (was[g.id] && was[g.id].name !== g.name) renamed++;
                if (g.id && was[g.id]) { if (g.retired && !was[g.id].retired) retired++; if (!g.retired && was[g.id].retired) restored++; }
                for (const t of g.topics) {
                    if (!t.id) { if (!t.retired) added++; continue; }
                    const w = was[t.id];
                    if (!w) continue;
                    if (w.name !== t.name) renamed++;
                    if (!g.retired && t.retired && !w.retired) retired++;
                    if (!g.retired && !t.retired && w.retired) restored++;
                    if (w.group !== g.id) moved++;
                }
            }
            const parts = [];
            const n = (c, one, many) => c + ' ' + (c === 1 ? one : many);
            if (added) parts.push(n(added, 'new topic', 'new topics'));
            if (groupsNew) parts.push(n(groupsNew, 'new group', 'new groups'));
            if (renamed) parts.push(renamed + ' renamed');
            if (retired) parts.push(retired + ' retired');
            if (restored) parts.push(restored + ' restored');
            if (moved) parts.push(moved + ' moved');
            return parts.length ? parts.join(', ') : 'order changed';
        },

        discard() {
            this.groups = toDraft(this.saved);
        },

        async save() {
            if (this.busy || !this.dirty) return;
            const draft = plain(this.groups);
            if (draft.some((g) => !g.name || g.topics.some((t) => !t.retired && !t.name))) {
                this.showMessage('Every group and topic needs a name.', 'error');
                return;
            }
            const created = draft.flatMap((g) => g.topics).filter((t) => !t.id && !t.retired).map((t) => t.name);
            if (created.length > 0) {
                const ok = await this.askConfirm({
                    title: 'Save and notify?',
                    message: `This adds ${created.length} ${created.length === 1 ? 'topic' : 'topics'}: ${created.join(', ')}. ${this.recipients} ${this.recipients === 1 ? 'person' : 'people'} with a consent form or a content list get one notification naming ${created.length === 1 ? 'it' : 'them'}.`,
                    confirmLabel: 'Save and notify'
                });
                if (!ok) return;
            }
            this.busy = true;
            try {
                const res = await fetch('/api/admin/consent', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ groups: draft })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    this.showMessage(data.error || 'Failed to save', 'error');
                    if (data.code === 'stale_draft') await this.load();
                    return;
                }
                this.apply(data);
                this.showMessage(data.notified ? `Saved. ${data.notified} ${data.notified === 1 ? 'person' : 'people'} told.` : 'Saved.', 'success');
            } catch (error) {
                this.showMessage('Error saving: ' + error.message, 'error');
            } finally {
                this.busy = false;
            }
        },

        async askDiscard() {
            if (await this.askConfirm({ title: 'Discard changes?', message: 'Your unsaved changes to the consent topics will be lost.', danger: true })) this.discard();
        },
        askConfirm({ title, message, confirmLabel, danger }) {
            if (this.confirmDialog.resolve) this.confirmDialog.resolve(false);
            return new Promise((resolve) => {
                this.confirmDialog = { open: true, title, message, confirmLabel: confirmLabel || 'Confirm', danger: !!danger, resolve };
                this.$nextTick(() => this.$refs.confirmCancelBtn?.focus());
            });
        },
        closeConfirm(result) {
            const resolve = this.confirmDialog.resolve;
            this.confirmDialog = { open: false, title: '', message: '', confirmLabel: '', danger: false, resolve: null };
            if (resolve) resolve(result);
        },

        async logout() {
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
            this.messageTimer = setTimeout(() => { this.messageVisible = false; }, 5000);
        }
    };
};
