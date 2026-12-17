// Profile › Notifications: which groups reach you by Discord DM or push, your push devices and
// the Discord link. The inbox always gets everything.
window.notificationSettingsPage = function() {
    return {
        displayName: window.waystoneCachedName || 'User',
        isAdmin: false,
        hasPassword: true,
        loaded: false,
        groups: [
            { key: 'sessions', label: 'Sessions & polls', note: 'New dates, confirmations, reminders, poll results' },
            { key: 'signups', label: 'Sign-ups & players', note: 'Sign-ups, players joining or leaving, game status' },
            { key: 'characters', label: 'Characters', note: 'Characters approved, assigned or cleared' },
            { key: 'consent', label: 'Consent form', note: 'New topics on the consent form' }
        ],
        discordEnabled: false,
        discord: null,
        discordOffer: false,
        discordImport: { name: true, avatar: true },
        discordImporting: false,
        push: { state: '', id: '' },
        pushDevices: [],
        pushToggles: { sessions: true, signups: true, characters: true, consent: true },
        pushBusy: false,
        messageVisible: false,
        messageText: '',
        messageType: '',
        confirmDialog: { open: false, title: '', message: '', confirmLabel: '', resolve: null },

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
                this.hasPassword = user.has_password !== false;
                this.discordEnabled = !!user.discord_enabled;
            } catch (error) {
                console.error('Auth check failed:', error);
                window.location.href = '/login.html';
                return;
            }
            if (this.discordEnabled) {
                await this.loadDiscord();
            }
            this.showDiscordResult();
            await this.loadPush();
            this.loaded = true;
        },

        // ---- Grid ----
        get discordLinked() {
            return !!(this.discord && this.discord.linked);
        },

        discordOn(key) {
            return this.discordLinked && !!(this.discord.toggles && this.discord.toggles[key]);
        },

        async toggleDiscord(key) {
            if (!this.discordLinked) return;
            this.discord.toggles[key] = !this.discord.toggles[key];
            await this.saveDiscordToggles();
        },

        async togglePush(key) {
            this.pushToggles[key] = !this.pushToggles[key];
            await this.savePushToggles();
        },

        // ---- Push notifications ----
        get pushHint() {
            const w = window.waystonePush;
            if (this.push.state === 'ios') return w.IOS_HINT;
            if (this.push.state === 'denied') return w.DENIED_HINT;
            if (this.push.state === 'unsupported') return "This browser can't receive push notifications.";
            return '';
        },

        pushDeviceMeta(d) {
            const day = (s) => new Date(s).toLocaleDateString([], { dateStyle: 'medium' });
            return 'Added ' + day(d.created_at) + ' · ' + (d.last_ok_at ? 'last reached ' + day(d.last_ok_at) : 'not reached yet');
        },

        async loadPush() {
            try {
                const response = await fetch('/api/push');
                if (!response.ok) throw new Error('Failed to load push settings');
                const data = await response.json();
                this.pushDevices = data.devices || [];
                this.pushToggles = data.toggles;
                await this.refreshPushState();
            } catch (error) {
                this.showMessage('Error loading push settings: ' + error.message, 'error');
            }
        },

        async refreshPushState() {
            try {
                this.push = await window.waystonePush.state();
            } catch (error) {
                console.error('Push state failed:', error);
                this.push = { state: 'unsupported', id: '' };
            }
        },

        async turnOnPush() {
            this.pushBusy = true;
            try {
                await window.waystonePush.turnOn();
                this.showMessage('Push is on for this device.', 'success');
            } catch (error) {
                this.showMessage(error.message || 'Could not turn on push.', 'error');
            } finally {
                this.pushBusy = false;
            }
            await this.loadPush();
        },

        async turnOffPush() {
            this.pushBusy = true;
            try {
                await window.waystonePush.turnOff(this.push.id);
                this.showMessage('Push is off for this device.', 'success');
            } catch (error) {
                this.showMessage('Error turning off push: ' + error.message, 'error');
            } finally {
                this.pushBusy = false;
            }
            await this.loadPush();
        },

        async removePushDeviceAsk(d) {
            if (await this.askConfirm({ title: 'Remove device', message: 'Remove ' + d.label + '? It stops getting push notifications.' })) await this.removePushDevice(d);
        },

        async removePushDevice(d) {
            try {
                const response = await fetch('/api/push/subscriptions/' + encodeURIComponent(d.id), { method: 'DELETE' });
                if (!response.ok && response.status !== 404) throw new Error('Failed to remove the device');
                if (d.id === this.push.id) await window.waystonePush.unsubscribeBrowser();
            } catch (error) {
                this.showMessage('Error removing the device: ' + error.message, 'error');
            }
            await this.loadPush();
        },

        async savePushToggles() {
            try {
                const t = this.pushToggles;
                const response = await fetch('/api/push/toggles', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sessions: !!t.sessions, signups: !!t.signups, characters: !!t.characters, consent: !!t.consent })
                });
                if (!response.ok) throw new Error('Failed to save');
                this.showMessage('Saved.', 'success');
            } catch (error) {
                this.showMessage('Error saving push settings: ' + error.message, 'error');
                await this.loadPush();
            }
        },

        async testPush() {
            try {
                const response = await fetch('/api/push/test', { method: 'POST' });
                const data = await response.json();
                if (!response.ok) throw new Error(data.error === 'no_devices' ? 'No devices yet.' : (data.error || 'Failed to send'));
                this.showMessage('Test notification sent.', 'success');
            } catch (error) {
                this.showMessage(error.message, 'error');
            }
        },

        // ---- Discord ----
        // ?discord=... is where the OAuth callback sends the user back to.
        showDiscordResult() {
            const params = new URLSearchParams(window.location.search);
            const result = params.get('discord');
            if (!result) return;
            const texts = {
                linked: ['Discord connected.', 'success'],
                taken: ['This Discord account is linked to another Waystone account.', 'error'],
                failed: ['Could not connect Discord. Try again.', 'error'],
                off: ["Discord isn't set up.", 'error']
            };
            if (result === 'linked' && this.discordLinked) {
                // The dialog says it's connected; a toast would cover its buttons on phones.
                this.discordOffer = true;
                this.$nextTick(() => this.$refs.discordImportBtn?.focus());
            } else if (texts[result]) {
                this.showMessage(texts[result][0], texts[result][1]);
            }
            params.delete('discord');
            const qs = params.toString();
            history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : '') + window.location.hash);
        },

        get discordErrorTime() {
            const t = this.discord && this.discord.dm_error_at ? new Date(this.discord.dm_error_at) : null;
            return t && !isNaN(t) ? t.toLocaleString() : '';
        },

        async loadDiscord() {
            try {
                const response = await fetch('/api/profile/discord');
                if (!response.ok) {
                    throw new Error('Failed to load Discord settings');
                }
                this.discord = await response.json();
            } catch (error) {
                this.showMessage('Error loading Discord: ' + error.message, 'error');
            }
        },

        async saveDiscordToggles() {
            try {
                const t = this.discord.toggles;
                const response = await fetch('/api/profile/discord', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sessions: !!t.sessions, signups: !!t.signups, characters: !!t.characters, consent: !!t.consent })
                });
                const data = await response.json();
                if (!response.ok) {
                    throw new Error(data.error || 'Failed to save');
                }
                this.showMessage('Saved.', 'success');
            } catch (error) {
                this.showMessage('Error saving Discord settings: ' + error.message, 'error');
                await this.loadDiscord();
            }
        },

        // Right after linking: copy the Discord display name and/or picture into the profile.
        async importDiscord() {
            this.discordImporting = true;
            try {
                const res = await fetch('/api/profile/discord/import', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(this.discordImport)
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || 'Could not copy from Discord.');
                window.waystoneGo('/profile');
            } catch (e) {
                this.showMessage(e.message, 'error');
            } finally {
                this.discordImporting = false;
            }
        },

        closeDiscordOffer() {
            if (!this.discordImporting) this.discordOffer = false;
        },

        async testDiscord() {
            try {
                const response = await fetch('/api/profile/discord/test', { method: 'POST' });
                const data = await response.json();
                if (!response.ok) {
                    throw new Error(data.error || 'Failed to send');
                }
                this.showMessage('Test DM sent.', 'success');
            } catch (error) {
                this.showMessage(error.message, 'error');
            }
            await this.loadDiscord();
        },

        async disconnectDiscord() {
            if (!(await this.askConfirm({
                title: 'Disconnect Discord',
                message: 'Stop sending Waystone notifications to your Discord DMs?',
                confirmLabel: 'Disconnect'
            }))) {
                return;
            }
            try {
                const response = await fetch('/api/profile/discord', { method: 'DELETE' });
                const data = await response.json();
                if (!response.ok) {
                    if (data.code === 'password_required') {
                        this.showMessage(data.error, 'error');
                        return;
                    }
                    throw new Error(data.error || 'Failed to disconnect');
                }
                this.showMessage('Discord disconnected.', 'success');
            } catch (error) {
                this.showMessage('Error disconnecting Discord: ' + error.message, 'error');
            }
            await this.loadDiscord();
        },

        // ---- Page ----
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

        // askConfirm opens the confirm modal and resolves to true on confirm, false on cancel.
        askConfirm({ title, message, confirmLabel }) {
            if (this.confirmDialog.resolve) this.confirmDialog.resolve(false);
            return new Promise((resolve) => {
                this.confirmDialog = { open: true, title, message, confirmLabel: confirmLabel || 'Confirm', resolve };
                this.$nextTick(() => this.$refs.confirmCancelBtn?.focus());
            });
        },

        closeConfirm(result) {
            const resolve = this.confirmDialog.resolve;
            this.confirmDialog = { open: false, title: '', message: '', confirmLabel: '', resolve: null };
            if (resolve) resolve(result);
        },

        showMessage(text, type) {
            this.messageText = text;
            this.messageType = type;
            this.messageVisible = true;
            setTimeout(() => {
                this.messageVisible = false;
            }, 5000);
        }
    };
};
