// supabase-client.js – Shared Supabase v2 Client for Project 24
// Static HTML architecture: loads @supabase/supabase-js via pinned CDN URL.
// Strictly offline-safe: failures never break the 24-hour countdown or free themes.

(function () {
    const SUPABASE_CDN_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';

    let clientPromise = null;
    let cachedClient = null;
    let lastError = null;

    function getConfig() {
        const cfg = window.SUPABASE_CONFIG || {};
        const url = String(cfg.url || '').trim();
        const key = String(cfg.anonKey || '').trim();

        const validUrl = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url);
        const keyDuplicated = key.startsWith('sb_publishable_') && key.indexOf('sb_publishable_', 15) !== -1;

        return {
            url: url.replace(/\/+$/, ''),
            key,
            validUrl,
            keyDuplicated,
            isConfigured: Boolean(url && key && validUrl && !keyDuplicated)
        };
    }

    async function getSupabaseClient() {
        if (cachedClient) return cachedClient;
        if (clientPromise) return clientPromise;

        const cfg = getConfig();
        if (!cfg.url || !cfg.key) {
            lastError = new Error('Supabase is not configured yet. Add your Project URL and Publishable key to supabase-config.js.');
            return null;
        }
        if (!cfg.validUrl) {
            lastError = new Error('Supabase Project URL looks invalid. It should look like https://your-project.supabase.co');
            return null;
        }
        if (cfg.keyDuplicated) {
            lastError = new Error('The Publishable key in supabase-config.js appears to be pasted twice. Please keep only one copy.');
            return null;
        }

        clientPromise = (async () => {
            try {
                const mod = await import(SUPABASE_CDN_URL);
                if (!mod || typeof mod.createClient !== 'function') {
                    throw new Error('Could not initialize Supabase SDK.');
                }
                cachedClient = mod.createClient(cfg.url, cfg.key, {
                    auth: {
                        persistSession: true,
                        autoRefreshToken: true,
                        detectSessionInUrl: true,
                        storageKey: 'p24_supabase_auth'
                    }
                });
                lastError = null;
                return cachedClient;
            } catch (err) {
                lastError = err;
                clientPromise = null; // allow retry when back online
                console.warn('[Project 24] Supabase client unavailable (offline or blocked):', err && err.message ? err.message : err);
                return null;
            }
        })();

        return clientPromise;
    }

    window.SupabaseClient = {
        getConfig,
        getClient: getSupabaseClient,
        getLastError() {
            return lastError;
        },
        isReady() {
            return Boolean(cachedClient);
        }
    };
})();
