// settings.js – Free Theme Selection UI for Project 24

document.addEventListener('DOMContentLoaded', () => {
    const themesGrid = document.getElementById('themesGrid');

    function renderThemes() {
        if (!themesGrid || !window.ThemeManager) return;
        const catalog = window.ThemeManager.getCatalog();
        const currentThemeId = window.ThemeManager.getCurrentTheme();

        themesGrid.innerHTML = '';

        for (const theme of catalog) {
            const isCurrent = theme.id === currentThemeId;

            const card = document.createElement('div');
            card.className = `theme-item-card ${isCurrent ? 'is-active' : ''}`;

            const actionBtnHtml = isCurrent
                ? `<button type="button" class="btn-theme-action active-badge" disabled>
                        <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                        Active
                   </button>`
                : `<button type="button" class="btn-theme-action apply" data-theme-id="${theme.id}">
                        Apply Theme
                   </button>`;

            card.innerHTML = `
                <div>
                    <div class="theme-card-top">
                        <span class="theme-item-title">${theme.name}</span>
                        <span class="theme-badge free">FREE</span>
                    </div>

                    <div class="theme-preview-box" style="background-color: ${theme.colors[0]}; color: ${theme.colors[2]}; border-color: ${theme.colors[1]}; margin: 12px 0;">
                        <div class="theme-preview-header">
                            <span class="theme-preview-logo" style="color: ${theme.colors[2]};">24</span>
                            <div class="theme-preview-dots">
                                <span style="background-color: ${theme.colors[2]};"></span>
                                <span style="background-color: ${theme.colors[2]};"></span>
                                <span style="background-color: ${theme.colors[2]};"></span>
                            </div>
                        </div>
                        <div class="theme-preview-timer" style="color: ${theme.colors[2]};">24:00:00</div>
                        <div style="height: 3px; background-color: ${theme.colors[1]}; border-radius: 2px;">
                            <div style="width: 65%; height: 100%; background-color: ${theme.colors[2]}; border-radius: 2px;"></div>
                        </div>
                    </div>

                    <div class="theme-item-body">
                        <p class="theme-item-desc">${theme.desc}</p>
                    </div>
                </div>

                <div class="theme-item-actions">
                    ${actionBtnHtml}
                </div>
            `;

            themesGrid.appendChild(card);
        }

        themesGrid.querySelectorAll('.btn-theme-action.apply').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.themeId;
                window.ThemeManager.setTheme(id);
                const applied = window.ThemeManager.getTheme(id);
                showToast(`Switched to ${applied.name} theme`);
            });
        });
    }

    function showToast(text) {
        const existing = document.querySelector('.p24-toast');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.className = 'p24-toast';
        toast.textContent = text;
        document.body.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 250);
        }, 2000);
    }

    renderThemes();

    window.addEventListener('p24-theme-changed', renderThemes);
    window.addEventListener('p24-auth-changed', renderThemes);
});
