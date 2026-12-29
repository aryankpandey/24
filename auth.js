// auth.js – Supabase Authentication & Account State Helper for Project 24
// Handles signup, login, logout, password reset, session persistence,
// profile/settings sync, and protected route checks.

(function () {
    let currentUser = null;
    let currentSession = null;
    let authInitialized = false;
    let initPromise = null;
    let recoveryMode = false;

    function getSafeRedirect(target, fallback = 'profile.html') {
        if (!target || typeof target !== 'string') return fallback;
        // Allow only relative same-site HTML paths (blocks open redirects like https://evil.com or //evil.com)
        if (/^[a-z0-9._-]+\.html(\?[a-z0-9=&._-]*)?$/i.test(target.trim())) {
            return target.trim();
        }
        return fallback;
    }

    function getLocalTimezone() {
        try {
            return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        } catch (e) {
            return 'UTC';
        }
    }

    function notifyAuthChanged(eventName) {
        updateAccountMenuLinks();
        window.dispatchEvent(new CustomEvent('p24-auth-changed', {
            detail: { user: currentUser, session: currentSession, event: eventName, recoveryMode }
        }));
    }

    function updateAccountMenuLinks() {
        document.querySelectorAll('#tabAccount').forEach(link => {
            if (currentUser) {
                link.textContent = 'Profile';
                link.setAttribute('href', 'profile.html');
            } else {
                link.textContent = 'Sign In';
                link.setAttribute('href', 'login.html');
            }
        });
    }

    async function syncSettingsFromServer(supabase, user) {
        if (!supabase || !user) return null;
        try {
            const { data, error } = await supabase
                .from('user_settings')
                .select('timezone, preferred_theme, notification_preferences')
                .eq('user_id', user.id)
                .maybeSingle();

            if (error) return null;
            if (!data) return null;

            const freeThemes = ['dark', 'white', 'purple'];
            if (data.preferred_theme && freeThemes.includes(data.preferred_theme)) {
                if (window.ThemeManager && typeof window.ThemeManager.setTheme === 'function') {
                    const currentLocal = window.ThemeManager.getCurrentTheme();
                    if (currentLocal !== data.preferred_theme) {
                        await window.ThemeManager.setTheme(data.preferred_theme, { skipRemoteSync: true });
                    }
                }
            }
            return data;
        } catch (e) {
            return null;
        }
    }

    async function init() {
        if (initPromise) return initPromise;

        initPromise = (async () => {
            const supabase = window.SupabaseClient ? await window.SupabaseClient.getClient() : null;
            if (!supabase) {
                authInitialized = true;
                updateAccountMenuLinks();
                return null;
            }

            // Detect recovery link in URL hash immediately
            if (window.location.hash && window.location.hash.includes('type=recovery')) {
                recoveryMode = true;
            }

            try {
                const { data } = await supabase.auth.getSession();
                currentSession = data ? data.session : null;
                currentUser = currentSession ? currentSession.user : null;
                if (currentUser) {
                    syncSettingsFromServer(supabase, currentUser);
                }
            } catch (e) {
                currentSession = null;
                currentUser = null;
            }

            supabase.auth.onAuthStateChange((event, session) => {
                currentSession = session || null;
                currentUser = currentSession ? currentSession.user : null;
                if (event === 'PASSWORD_RECOVERY') {
                    recoveryMode = true;
                } else if (event === 'SIGNED_OUT') {
                    recoveryMode = false;
                } else if (event === 'SIGNED_IN' && currentUser) {
                    syncSettingsFromServer(supabase, currentUser);
                }
                notifyAuthChanged(event);
            });

            authInitialized = true;
            notifyAuthChanged('INITIAL_SESSION');
            return currentUser;
        })();

        return initPromise;
    }

    async function requireClient() {
        const supabase = window.SupabaseClient ? await window.SupabaseClient.getClient() : null;
        if (!supabase) {
            const err = window.SupabaseClient && window.SupabaseClient.getLastError();
            throw new Error(err ? err.message : 'Unable to connect to authentication service.');
        }
        return supabase;
    }

    const AuthService = {
        init,
        getSafeRedirect,
        getLocalTimezone,

        isRecoveryMode() {
            return recoveryMode;
        },

        clearRecoveryMode() {
            recoveryMode = false;
        },

        getUser() {
            return currentUser;
        },

        getSession() {
            return currentSession;
        },

        async getSessionUser() {
            await init();
            return currentUser;
        },

        async requireAuth(currentPage = 'profile.html') {
            await init();
            if (!currentUser) {
                const safeNext = getSafeRedirect(currentPage, 'profile.html');
                window.location.replace(`login.html?next=${encodeURIComponent(safeNext)}`);
                return null;
            }
            return currentUser;
        },

        async signUp({ email, password, displayName }) {
            const supabase = await requireClient();
            const cleanEmail = String(email || '').trim().toLowerCase();
            const cleanName = String(displayName || '').trim().slice(0, 80) || 'Traveler';

            if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
                throw new Error('Please enter a valid email address.');
            }
            if (!password || password.length < 6) {
                throw new Error('Password must be at least 6 characters.');
            }

            const redirectUrl = `${window.location.origin}/login.html`;
            const { data, error } = await supabase.auth.signUp({
                email: cleanEmail,
                password,
                options: {
                    data: { display_name: cleanName },
                    emailRedirectTo: redirectUrl
                }
            });

            if (error) throw error;
            return data;
        },

        async signIn({ email, password }) {
            const supabase = await requireClient();
            const cleanEmail = String(email || '').trim().toLowerCase();
            if (!cleanEmail || !password) {
                throw new Error('Please enter both your email and password.');
            }

            const { data, error } = await supabase.auth.signInWithPassword({
                email: cleanEmail,
                password
            });

            if (error) throw error;
            currentSession = data.session;
            currentUser = data.user;
            return data;
        },

        async signOut() {
            const supabase = await requireClient();
            const { error } = await supabase.auth.signOut();
            if (error) throw error;
            currentSession = null;
            currentUser = null;
            recoveryMode = false;
            notifyAuthChanged('SIGNED_OUT');
        },

        async sendPasswordReset(email) {
            const supabase = await requireClient();
            const cleanEmail = String(email || '').trim().toLowerCase();
            if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
                throw new Error('Please enter a valid email address.');
            }
            const redirectTo = `${window.location.origin}/login.html`;
            const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
            if (error) throw error;
        },

        async updatePassword(newPassword) {
            const supabase = await requireClient();
            if (!newPassword || newPassword.length < 6) {
                throw new Error('New password must be at least 6 characters.');
            }
            const { data, error } = await supabase.auth.updateUser({ password: newPassword });
            if (error) throw error;
            recoveryMode = false;
            return data;
        },

        async loadProfile() {
            await init();
            if (!currentUser) return null;
            const supabase = await requireClient();
            const { data, error } = await supabase
                .from('profiles')
                .select('id, display_name, avatar_url, created_at, updated_at')
                .eq('id', currentUser.id)
                .maybeSingle();
            if (error) throw error;
            return data;
        },

        async updateProfile({ displayName }) {
            await init();
            if (!currentUser) throw new Error('Authentication required.');
            const cleanName = String(displayName || '').trim().slice(0, 80);
            if (!cleanName) throw new Error('Display name cannot be empty.');
            const supabase = await requireClient();
            const { data, error } = await supabase
                .from('profiles')
                .upsert({ id: currentUser.id, display_name: cleanName }, { onConflict: 'id' })
                .select()
                .single();
            if (error) throw error;
            return data;
        },

        async loadSettings() {
            await init();
            if (!currentUser) return null;
            const supabase = await requireClient();
            const { data, error } = await supabase
                .from('user_settings')
                .select('timezone, preferred_theme, notification_preferences, updated_at')
                .eq('user_id', currentUser.id)
                .maybeSingle();
            if (error) throw error;
            return data;
        },

        async saveSettings(partial) {
            await init();
            if (!currentUser) return null;
            const supabase = await requireClient();
            const payload = { user_id: currentUser.id, ...partial };
            const { data, error } = await supabase
                .from('user_settings')
                .upsert(payload, { onConflict: 'user_id' })
                .select()
                .single();
            if (error) throw error;
            return data;
        },

        async syncThemePreference(themeId) {
            const freeThemes = ['dark', 'white', 'purple'];
            if (!freeThemes.includes(themeId)) return;
            await init();
            if (!currentUser) return;
            try {
                await this.saveSettings({
                    preferred_theme: themeId,
                    timezone: getLocalTimezone()
                });
            } catch (e) {
                // Non-blocking: local preference still persists
            }
        },

        async loadProgress() {
            await init();
            if (!currentUser) return null;
            const supabase = await requireClient();
            const { data, error } = await supabase
                .from('user_progress')
                .select('total_xp, current_level, current_streak, longest_streak, last_activity_date')
                .eq('user_id', currentUser.id)
                .maybeSingle();
            if (error) throw error;
            return data;
        }
    };

    window.AuthService = AuthService;

    // Auto-init quietly so menu state updates without blocking page rendering
    document.addEventListener('DOMContentLoaded', () => {
        updateAccountMenuLinks();
        init();
    });
})();
