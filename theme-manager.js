// theme-manager.js – Central Global Theme Engine for Project 24
// Manages the 3 free themes (Dark, White, Purple) consistently across every page.
// Saves locally for all users and syncs with Supabase user_settings when signed in.

(function () {
    const THEME_CATALOG = [
        {
            id: 'dark',
            name: 'Dark',
            type: 'free',
            desc: 'The original stark, minimalist dark identity of Project 24.',
            colors: ['#050505', '#1a1a1a', '#e0e0e0']
        },
        {
            id: 'white',
            name: 'White',
            type: 'free',
            desc: 'Clean, high-clarity bright white interface for daytime focus.',
            colors: ['#f7f7f8', '#e0e0e4', '#111111']
        },
        {
            id: 'purple',
            name: 'Purple',
            type: 'free',
            desc: 'A rich, calm royal purple aesthetic with subtle lavender accents.',
            colors: ['#0d0714', '#2e1847', '#c77dff']
        }
    ];

    const STORAGE_KEY = 'p24_active_theme';
    const VALID_IDS = THEME_CATALOG.map(t => t.id);

    function resolveThemeId(themeId) {
        return VALID_IDS.includes(themeId) ? themeId : 'dark';
    }

    function getStoredTheme() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY) || 'dark';
            const resolved = resolveThemeId(raw);
            if (resolved !== raw) {
                localStorage.setItem(STORAGE_KEY, resolved);
            }
            return resolved;
        } catch (e) {
            return 'dark';
        }
    }

    function applyThemeToDOM(themeId) {
        const resolved = resolveThemeId(themeId);
        document.documentElement.setAttribute('data-theme', resolved);

        // Update mobile address bar color
        const metaThemeColor = document.querySelector('meta[name="theme-color"]');
        if (metaThemeColor) {
            const themeObj = THEME_CATALOG.find(t => t.id === resolved);
            if (themeObj && themeObj.colors && themeObj.colors[0]) {
                metaThemeColor.setAttribute('content', themeObj.colors[0]);
            }
        }
    }

    // Apply synchronously before CSS paints to prevent theme flash
    applyThemeToDOM(getStoredTheme());

    // Keep multiple open tabs synchronized automatically
    window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY) {
            const nextTheme = resolveThemeId(e.newValue);
            applyThemeToDOM(nextTheme);
            window.dispatchEvent(new CustomEvent('p24-theme-changed', { detail: { themeId: nextTheme } }));
        }
    });

    // Public Theme Manager API
    window.ThemeManager = {
        getCatalog() {
            return THEME_CATALOG.map(t => ({ ...t }));
        },

        getTheme(themeId) {
            return THEME_CATALOG.find(t => t.id === themeId) || THEME_CATALOG[0];
        },

        getCurrentTheme() {
            return getStoredTheme();
        },

        setTheme(themeId, options = {}) {
            const resolved = resolveThemeId(themeId);
            try {
                localStorage.setItem(STORAGE_KEY, resolved);
            } catch (e) {
                // Storage blocked — still apply in memory for this session
            }
            applyThemeToDOM(resolved);
            window.dispatchEvent(new CustomEvent('p24-theme-changed', { detail: { themeId: resolved } }));

            // Sync with logged-in user's Supabase user_settings when available
            if (!options.skipRemoteSync && window.AuthService && typeof window.AuthService.syncThemePreference === 'function') {
                window.AuthService.syncThemePreference(resolved);
            }
            return true;
        }
    };
})();
