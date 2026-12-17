window.adminUsersPage = function () {
    return {
        displayName: window.waystoneCachedName || '',
        isAdmin: false,
        loading: false,
        users: [],
        searchQuery: '',
        campaigns: [],
        selectedCampaignId: '',
        newPlayerId: '',
        newUsername: '',
        newName: '',
        invite: null,
        pending: [],
        refused: [],
        approveDialog: { open: false, request: null, username: '', nickname: '', error: '', saving: false },
        confirmModal: { visible: false, title: '', message: '', onConfirm: null },
        messageVisible: false,
        messageText: '',
        messageType: '',

        get filteredUsers() {
            const q = this.searchQuery.toLowerCase();
            if (!q) return this.users;
            return this.users.filter(u =>
                (u.username || '').toLowerCase().includes(q) ||
                (u.name || '').toLowerCase().includes(q) ||
                (u.nickname || '').toLowerCase().includes(q)
            );
        },

        get selectedCampaign() {
            return this.campaigns.find(c => c.id === this.selectedCampaignId) || null;
        },

        get addablePlayers() {
            const c = this.selectedCampaign;
            if (!c) return [];
            return this.users.filter(u => !u.blocked && u.id !== c.dm && !(c.players || []).includes(u.id));
        },

        async init() {
            try {
                const res = await fetch('/auth/current-user');
                if (!res.ok) { window.location.href = '/login.html'; return; }
                const user = await res.json();
                this.displayName = user.display_name || user.username;
                this.isAdmin = (user.roles || []).includes('admin');
                if (!this.isAdmin) { window.location.href = '/'; return; }
                await this.loadUsers();
                await this.loadRequests();
                await this.loadCampaigns();
            } catch {
                window.location.href = '/login.html';
            }
        },

        async loadUsers() {
            this.loading = true;
            try {
                const res = await fetch('/api/admin/users');
                if (!res.ok) throw new Error('failed');
                this.users = await res.json();
            } catch {
                this.showMessage('Failed to load users', 'error');
            } finally {
                this.loading = false;
            }
        },

        async loadRequests() {
            try {
                const res = await fetch('/api/admin/access-requests');
                if (!res.ok) throw new Error('failed');
                const data = await res.json();
                this.pending = data.pending || [];
                this.refused = data.refused || [];
            } catch {
                this.showMessage('Failed to load access requests', 'error');
            }
        },

        askedAgo(ts) {
            const days = Math.floor((Date.now() - new Date(ts).getTime()) / 86400000);
            if (!(days > 0)) return 'today';
            return days === 1 ? 'yesterday' : days + ' days ago';
        },

        openApprove(q) {
            this.approveDialog = { open: true, request: q, username: q.suggested_username || '', nickname: q.display_name || '', error: '', saving: false };
            this.$nextTick(() => document.getElementById('approveUsername')?.focus());
        },

        async approve() {
            const d = this.approveDialog;
            d.saving = true;
            d.error = '';
            try {
                const res = await fetch('/api/admin/access-requests/' + encodeURIComponent(d.request.discord_user_id) + '/approve', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: d.username, nickname: d.nickname }),
                });
                const data = await res.json();
                if (res.status === 201) {
                    d.open = false;
                    this.showMessage(data.user.username + ' can log in with Discord now', 'success');
                    await Promise.all([this.loadUsers(), this.loadRequests()]);
                    window.refreshAdminTabCount?.();
                } else if (data.code === 'discord_taken' || data.code === 'request_not_found' || data.code === 'request_not_pending') {
                    d.open = false;
                    this.showMessage(data.error || 'That request is gone', 'error');
                    await this.loadRequests();
                    window.refreshAdminTabCount?.();
                } else {
                    d.error = data.error || 'Failed to approve';
                }
            } catch {
                d.error = 'Failed to approve';
            } finally {
                d.saving = false;
            }
        },

        async _requestAction(id, method, suffix, successMsg, errorMsg) {
            try {
                const res = await fetch('/api/admin/access-requests/' + encodeURIComponent(id) + suffix, { method });
                const data = await res.json();
                if (!res.ok) this.showMessage(data.error || errorMsg, 'error');
                else this.showMessage(successMsg, 'success');
            } catch {
                this.showMessage(errorMsg, 'error');
            }
            await this.loadRequests();
            window.refreshAdminTabCount?.();
        },

        async refuse(id) {
            await this._requestAction(id, 'POST', '/refuse', 'Request refused', 'Failed to refuse');
        },

        async removeRequest(id) {
            await this._requestAction(id, 'DELETE', '', 'Refusal removed', 'Failed to remove');
        },

        async addUser() {
            if (!this.newUsername) return;
            this.loading = true;
            try {
                const res = await fetch('/api/admin/users', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: this.newUsername, name: this.newName }),
                });
                const data = await res.json();
                if (!res.ok) {
                    this.showMessage(data.error || 'Failed to add user', 'error');
                    await this.loadUsers(); // the user may exist even though the invite failed
                    return;
                }
                this.newUsername = '';
                this.newName = '';
                this.invite = { username: data.user.username, url: `${window.location.origin}/invite/${data.invite_token}` };
                this.showMessage('User added', 'success');
                await this.loadUsers();
            } catch {
                this.showMessage('Failed to add user', 'error');
            } finally {
                this.loading = false;
            }
        },

        async blockUser(id) {
            await this._postAction(id, 'block', 'User blocked', 'Failed to block user');
        },

        async unblockUser(id) {
            await this._postAction(id, 'unblock', 'User unblocked', 'Failed to unblock user');
        },

        async makeAdmin(id) {
            await this._postAction(id, 'make-admin', 'User promoted to admin', 'Failed to promote user');
        },

        async removeAdmin(id) {
            await this._postAction(id, 'remove-admin', 'Admin role removed', 'Failed to remove admin role');
        },

        async resetPassword(user) {
            this.loading = true;
            try {
                const res = await fetch(`/api/admin/users/${user.id}/reset-password`, { method: 'POST' });
                const data = await res.json();
                if (!res.ok) { this.showMessage(data.error || 'Failed to reset password', 'error'); return; }
                this.invite = { username: user.username, url: `${window.location.origin}/invite/${data.invite_token}` };
                this.showMessage('Invite created', 'success');
                await this.loadUsers();
            } catch {
                this.showMessage('Failed to reset password', 'error');
            } finally {
                this.loading = false;
            }
        },

        async copyInvite() {
            try {
                await navigator.clipboard.writeText(this.invite.url);
                this.showMessage('Invite link copied', 'success');
            } catch {
                this.showMessage('Copy failed - select and copy it manually', 'error');
            }
        },

        async removeUser(id) {
            this.loading = true;
            try {
                const res = await fetch(`/api/admin/users/${id}`, { method: 'DELETE' });
                const data = await res.json();
                if (!res.ok) { this.showMessage(data.error || 'Failed to remove user', 'error'); return; }
                this.showMessage('User removed', 'success');
                await this.loadUsers();
            } catch {
                this.showMessage('Failed to remove user', 'error');
            } finally {
                this.loading = false;
            }
        },

        async loadCampaigns() {
            try {
                const res = await fetch('/api/campaigns');
                if (!res.ok) throw new Error('failed');
                const data = await res.json();
                this.campaigns = (Array.isArray(data) ? data : data.campaigns || []).map(c => ({ ...c, player_users: c.player_users || [], players: c.players || [] }));
            } catch {
                this.showMessage('Failed to load games', 'error');
            }
        },

        async _campaignRequest(path, method, body, successMsg, errorMsg, admin = false) {
            this.loading = true;
            try {
                const res = await fetch(`/api/${admin ? 'admin/' : ''}campaigns/${this.selectedCampaignId}/${path}`, {
                    method,
                    headers: { 'Content-Type': 'application/json' },
                    body: body ? JSON.stringify(body) : undefined,
                });
                const data = await res.json();
                if (!res.ok) { this.showMessage(data.error || errorMsg, 'error'); return; }
                this.showMessage(successMsg, 'success');
                await this.loadCampaigns();
                this.newPlayerId = '';
            } catch {
                this.showMessage(errorMsg, 'error');
            } finally {
                this.loading = false;
            }
        },

        async addPlayer() {
            if (!this.newPlayerId) return;
            await this._campaignRequest('players', 'POST', { user_id: this.newPlayerId }, 'player added', 'failed to add player', true);
        },

        async removePlayer(userId) {
            await this._campaignRequest(`players/${userId}`, 'DELETE', null, 'player removed', 'failed to remove player', true);
        },

        async _postAction(id, action, successMsg, errorMsg) {
            this.loading = true;
            try {
                const res = await fetch(`/api/admin/users/${id}/${action}`, { method: 'POST' });
                const data = await res.json();
                if (!res.ok) { this.showMessage(data.error || errorMsg, 'error'); return; }
                this.showMessage(successMsg, 'success');
                await this.loadUsers();
            } catch {
                this.showMessage(errorMsg, 'error');
            } finally {
                this.loading = false;
            }
        },

        confirmAction(title, message, action) {
            this.confirmModal = { visible: true, title, message, onConfirm: action };
        },

        showMessage(text, type) {
            this.messageText = text;
            this.messageType = type;
            this.messageVisible = true;
            setTimeout(() => { this.messageVisible = false; }, 5000);
        },

        async logout() {
            await fetch('/auth/logout', { method: 'POST' });
            window.location.href = '/login.html';
        },
    };
};
