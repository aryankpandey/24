// dayquest.js – DayQuest Client for Project 24
// Backed by Supabase PostgreSQL + strict RLS + trusted server-side XP RPC functions.
// Zero client-side XP tampering: all XP awards execute inside Postgres RPCs.

document.addEventListener('DOMContentLoaded', async () => {
    const SIDE_QUEST_IDEAS = [
        'Read for 15 minutes',
        'Organize your workspace',
        'Clean your room',
        'Review your schedule',
        'Learn something new'
    ];

    const CATEGORY_LABELS = {
        personal: 'Personal',
        study: 'Study',
        work: 'Work',
        health: 'Health',
        household: 'Household',
        finance: 'Finance',
        other: 'Other'
    };

    const state = {
        user: null,
        supabase: null,
        missions: [],
        challenges: [],
        progress: null,
        achievements: [],
        unlockedIds: new Set(),
        xpTransactions: [],
        xpPerLevel: 100
    };

    // DOM refs
    const alertEl = document.getElementById('dqAlert');
    const recoveryBanner = document.getElementById('recoveryBanner');
    const missionsList = document.getElementById('missionsList');
    const sideQuestsList = document.getElementById('sideQuestsList');
    const sideQuestIdeasEl = document.getElementById('sideQuestIdeas');
    const challengesList = document.getElementById('challengesList');
    const achievementsGrid = document.getElementById('achievementsGrid');

    const missionModal = document.getElementById('missionModal');
    const missionForm = document.getElementById('missionForm');
    const missionTypeEl = document.getElementById('missionType');
    const priorityField = document.getElementById('priorityField');
    const challengeModal = document.getElementById('challengeModal');
    const challengeForm = document.getElementById('challengeForm');

    // Escape user content to prevent XSS
    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function showAlert(msg, type = 'error') {
        alertEl.textContent = msg;
        alertEl.className = `auth-alert ${type}`;
        alertEl.style.display = 'block';
    }

    function hideAlert() {
        alertEl.style.display = 'none';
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
        }, 2400);
    }

    function getLocalDateStr(date = new Date()) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function daysBetweenLocal(isoDateStr, todayStr) {
        const a = new Date(isoDateStr + 'T00:00:00');
        const b = new Date(todayStr + 'T00:00:00');
        return Math.round((b - a) / (1000 * 60 * 60 * 24));
    }

    function formatDue(dueAt) {
        if (!dueAt) return '';
        const d = new Date(dueAt);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    }

    function toDatetimeLocalValue(isoStr) {
        if (!isoStr) return '';
        const d = new Date(isoStr);
        if (Number.isNaN(d.getTime())) return '';
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    // Require login for DayQuest
    const user = await window.AuthService.requireAuth('dayquest.html');
    if (!user) return;
    state.user = user;

    state.supabase = await window.SupabaseClient.getClient();
    if (!state.supabase) {
        showAlert('Could not reach Supabase right now. Check your internet connection and supabase-config.js.', 'warning');
        missionsList.innerHTML = '<div class="dq-empty">Database unavailable while offline.</div>';
        return;
    }

    // Load all DayQuest data for authenticated user
    async function loadAllData() {
        hideAlert();
        const sb = state.supabase;
        const uid = state.user.id;
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

        try {
            const [cfgRes, progRes, misRes, chgRes, achRes, uAchRes, txRes] = await Promise.all([
                sb.from('app_config').select('key, int_value').eq('key', 'xp_per_level').maybeSingle(),
                sb.from('user_progress').select('*').eq('user_id', uid).maybeSingle(),
                sb.from('missions').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
                sb.from('weekly_challenges').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
                sb.from('achievements').select('*').order('code', { ascending: true }),
                sb.from('user_achievements').select('achievement_id, unlocked_at').eq('user_id', uid),
                sb.from('xp_transactions').select('amount, reason, created_at').eq('user_id', uid).gte('created_at', sevenDaysAgo)
            ]);

            if (misRes.error) throw misRes.error;

            if (cfgRes.data && cfgRes.data.int_value > 0) {
                state.xpPerLevel = cfgRes.data.int_value;
            }
            state.progress = progRes.data || {
                total_xp: 0,
                current_level: 1,
                current_streak: 0,
                longest_streak: 0,
                last_activity_date: null
            };
            state.missions = misRes.data || [];
            state.challenges = chgRes.data || [];
            state.achievements = achRes.data || [];
            state.unlockedIds = new Set((uAchRes.data || []).map(a => a.achievement_id));
            state.xpTransactions = txRes.data || [];

            renderAll();
        } catch (err) {
            showAlert(`Could not load DayQuest data: ${err.message}. Ensure supabase/migrations/001_initial_schema.sql has been run.`, 'warning');
            missionsList.innerHTML = '<div class="dq-empty">Run the Phase 2 SQL migration to activate DayQuest.</div>';
        }
    }

    function renderStats() {
        const p = state.progress || {};
        const totalXp = p.total_xp || 0;
        const level = p.current_level || 1;
        const streak = p.current_streak || 0;
        const bestStreak = p.longest_streak || 0;

        const dailyPending = state.missions.filter(m => m.mission_type === 'daily' && m.status === 'pending').length;
        const dailyDone = state.missions.filter(m => m.mission_type === 'daily' && m.status === 'completed').length;

        document.getElementById('dqLevel').textContent = level;
        document.getElementById('dqXp').textContent = totalXp;
        document.getElementById('dqStreak').textContent = `${streak}d`;
        document.getElementById('dqCounts').textContent = `${dailyPending} / ${dailyDone}`;

        const xpInLevel = totalXp % state.xpPerLevel;
        const pct = Math.min(100, Math.round((xpInLevel / state.xpPerLevel) * 100));
        document.getElementById('dqXpBarText').textContent = `${xpInLevel} / ${state.xpPerLevel} XP`;
        document.getElementById('dqXpBar').style.width = `${pct}%`;

        // Weekly snapshot
        const weekAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
        const weekMissions = state.missions.filter(m => m.status === 'completed' && m.completed_at && new Date(m.completed_at).getTime() >= weekAgoMs).length;
        const weekXp = state.xpTransactions.reduce((sum, t) => sum + (t.amount || 0), 0);
        document.getElementById('dqWeekMissions').textContent = weekMissions;
        document.getElementById('dqWeekXp').textContent = weekXp;
        document.getElementById('dqBestStreak').textContent = `${bestStreak}d`;

        // Friendly Recovery Mode banner (non-punishing check if 2+ days since last activity)
        if (p.last_activity_date) {
            const gap = daysBetweenLocal(p.last_activity_date, getLocalDateStr());
            recoveryBanner.style.display = gap >= 2 ? 'flex' : 'none';
        } else {
            recoveryBanner.style.display = 'none';
        }
    }

    function buildMissionCard(m) {
        const card = document.createElement('div');
        card.className = `dq-item-card ${m.status === 'completed' ? 'is-completed' : ''}`;

        const isDone = m.status === 'completed';
        const catLabel = CATEGORY_LABELS[m.category] || 'Other';
        const dueStr = formatDue(m.due_at);

        const actionsHtml = isDone
            ? `<button type="button" class="dq-icon-btn danger" data-action="delete" data-id="${esc(m.id)}" title="Delete">Delete</button>`
            : `<button type="button" class="dq-btn-complete" data-action="complete" data-id="${esc(m.id)}">Complete</button>
               <button type="button" class="dq-icon-btn" data-action="edit" data-id="${esc(m.id)}">Edit</button>
               <button type="button" class="dq-icon-btn danger" data-action="delete" data-id="${esc(m.id)}">Delete</button>`;

        card.innerHTML = `
            <div class="dq-item-main">
                <div class="dq-item-badges">
                    <span class="dq-chip">${esc(catLabel)}</span>
                    ${m.mission_type === 'daily' ? `<span class="dq-chip prio-${esc(m.priority)}">${esc(m.priority)}</span>` : '<span class="dq-chip">Side Quest</span>'}
                    <span class="dq-chip xp">+${esc(m.xp_value)} XP</span>
                    ${isDone ? '<span class="dq-chip done">Completed</span>' : ''}
                </div>
                <h4 class="dq-item-title">${esc(m.title)}</h4>
                ${m.description ? `<p class="dq-item-desc">${esc(m.description)}</p>` : ''}
                ${dueStr ? `<div class="dq-item-meta">Due: ${esc(dueStr)}</div>` : ''}
            </div>
            <div class="dq-item-actions">${actionsHtml}</div>
        `;
        return card;
    }

    function renderMissions() {
        const search = document.getElementById('missionSearch').value.trim().toLowerCase();
        const statusFilter = document.getElementById('filterStatus').value;
        const catFilter = document.getElementById('filterCategory').value;
        const prioFilter = document.getElementById('filterPriority').value;

        const filtered = state.missions
            .filter(m => m.mission_type === 'daily')
            .filter(m => statusFilter === 'all' || m.status === statusFilter)
            .filter(m => catFilter === 'all' || m.category === catFilter)
            .filter(m => prioFilter === 'all' || m.priority === prioFilter)
            .filter(m => !search || (m.title || '').toLowerCase().includes(search) || (m.description || '').toLowerCase().includes(search));

        missionsList.innerHTML = '';
        if (filtered.length === 0) {
            missionsList.innerHTML = '<div class="dq-empty">No matching missions. Tap "+ New Mission" to create one.</div>';
            return;
        }
        filtered.forEach(m => missionsList.appendChild(buildMissionCard(m)));
    }

    function renderSideQuests() {
        // Quick-add idea chips
        sideQuestIdeasEl.innerHTML = '';
        SIDE_QUEST_IDEAS.forEach(idea => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'dq-idea-chip';
            btn.textContent = `+ ${idea}`;
            btn.addEventListener('click', () => quickAddSideQuest(idea));
            sideQuestIdeasEl.appendChild(btn);
        });

        const quests = state.missions.filter(m => m.mission_type === 'side_quest');
        sideQuestsList.innerHTML = '';
        if (quests.length === 0) {
            sideQuestsList.innerHTML = '<div class="dq-empty">No side quests yet. Pick an idea above or create your own.</div>';
            return;
        }
        quests.forEach(q => sideQuestsList.appendChild(buildMissionCard(q)));
    }

    function renderChallenges() {
        challengesList.innerHTML = '';
        if (state.challenges.length === 0) {
            challengesList.innerHTML = '<div class="dq-empty">No weekly challenges yet. Set a goal for the week!</div>';
            return;
        }
        state.challenges.forEach(c => {
            const pct = Math.min(100, Math.round(((c.current_count || 0) / Math.max(c.target_count || 1, 1)) * 100));
            const isDone = c.status === 'completed';
            const canFinish = !isDone && c.current_count >= c.target_count;
            const card = document.createElement('div');
            card.className = `dq-item-card ${isDone ? 'is-completed' : ''}`;
            card.innerHTML = `
                <div class="dq-item-main" style="width: 100%;">
                    <div class="dq-item-badges">
                        <span class="dq-chip xp">+100 XP</span>
                        ${isDone ? '<span class="dq-chip done">Completed</span>' : `<span class="dq-chip">Ends ${esc(c.ends_at)}</span>`}
                    </div>
                    <h4 class="dq-item-title">${esc(c.title)}</h4>
                    ${c.description ? `<p class="dq-item-desc">${esc(c.description)}</p>` : ''}
                    <div class="dq-row-between" style="margin-top: 8px;">
                        <span class="dq-mono-sm">${esc(c.current_count)} / ${esc(c.target_count)}</span>
                        <span class="dq-mono-sm">${pct}%</span>
                    </div>
                    <div class="progress-bar-wrapper" style="margin: 6px 0 0 0;">
                        <div class="progress-bar" style="width: ${pct}%;"></div>
                    </div>
                </div>
                <div class="dq-item-actions">
                    ${isDone ? '' : `
                        <button type="button" class="dq-icon-btn" data-chg-action="dec" data-id="${esc(c.id)}">-1</button>
                        <button type="button" class="dq-icon-btn" data-chg-action="inc" data-id="${esc(c.id)}">+1</button>
                        ${canFinish ? `<button type="button" class="dq-btn-complete" data-chg-action="complete" data-id="${esc(c.id)}">Claim 100 XP</button>` : ''}
                    `}
                    <button type="button" class="dq-icon-btn danger" data-chg-action="delete" data-id="${esc(c.id)}">Delete</button>
                </div>
            `;
            challengesList.appendChild(card);
        });
    }

    function renderAchievements() {
        achievementsGrid.innerHTML = '';
        if (state.achievements.length === 0) {
            achievementsGrid.innerHTML = '<div class="dq-empty">No badges loaded yet.</div>';
            return;
        }
        state.achievements.forEach(a => {
            const unlocked = state.unlockedIds.has(a.id);
            const card = document.createElement('div');
            card.className = `dq-badge-card ${unlocked ? 'unlocked' : 'locked'}`;
            card.innerHTML = `
                <div class="dq-badge-status">${unlocked ? 'UNLOCKED' : 'LOCKED'}</div>
                <div class="dq-badge-name">${esc(a.name)}</div>
                <div class="dq-badge-desc">${esc(a.description)}</div>
            `;
            achievementsGrid.appendChild(card);
        });
    }

    function renderAll() {
        renderStats();
        renderMissions();
        renderSideQuests();
        renderChallenges();
        renderAchievements();
    }

    // Mission Modal helpers
    function openMissionModal(mission = null, defaultType = 'daily') {
        document.getElementById('missionModalTitle').textContent = mission ? 'Edit Mission' : (defaultType === 'side_quest' ? 'New Side Quest' : 'New Mission');
        document.getElementById('missionId').value = mission ? mission.id : '';
        missionTypeEl.value = mission ? mission.mission_type : defaultType;
        document.getElementById('missionTitle').value = mission ? mission.title : '';
        document.getElementById('missionDesc').value = mission ? (mission.description || '') : '';
        document.getElementById('missionCategory').value = mission ? mission.category : 'personal';
        document.getElementById('missionPriority').value = mission ? mission.priority : 'medium';
        document.getElementById('missionDue').value = mission ? toDatetimeLocalValue(mission.due_at) : '';
        priorityField.style.display = missionTypeEl.value === 'side_quest' ? 'none' : 'flex';
        missionModal.classList.add('active');
    }

    function closeMissionModal() {
        missionModal.classList.remove('active');
    }

    missionTypeEl.addEventListener('change', () => {
        priorityField.style.display = missionTypeEl.value === 'side_quest' ? 'none' : 'flex';
    });

    async function quickAddSideQuest(title) {
        try {
            const { error } = await state.supabase.from('missions').insert({
                user_id: state.user.id,
                title,
                description: '',
                mission_type: 'side_quest',
                category: 'personal',
                priority: 'low'
            });
            if (error) throw error;
            showToast(`Added side quest: ${title}`);
            await loadAllData();
        } catch (err) {
            showAlert(err.message || 'Could not add side quest.');
        }
    }

    // Handle mission actions (complete / edit / delete) via delegation
    async function handleMissionClick(e) {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        const id = btn.dataset.id;
        const action = btn.dataset.action;
        const mission = state.missions.find(m => m.id === id);
        if (!mission) return;

        if (action === 'edit') {
            openMissionModal(mission);
        } else if (action === 'delete') {
            if (!confirm(`Delete "${mission.title}"?`)) return;
            try {
                const { error } = await state.supabase.from('missions').delete().eq('id', id).eq('user_id', state.user.id);
                if (error) throw error;
                showToast('Mission deleted');
                await loadAllData();
            } catch (err) {
                showAlert(err.message || 'Could not delete mission.');
            }
        } else if (action === 'complete') {
            btn.disabled = true;
            btn.textContent = '...';
            try {
                // Trusted server-side RPC awards XP atomically & blocks duplicates
                const { data, error } = await state.supabase.rpc('complete_mission', { p_mission_id: id });
                if (error) throw error;
                const xp = (data && data.xp_awarded) || mission.xp_value;
                const unlocked = (data && data.unlocked_achievements) || [];
                showToast(unlocked.length > 0 ? `+${xp} XP! Badge unlocked!` : `+${xp} XP earned!`);
                await loadAllData();
            } catch (err) {
                showAlert(err.message || 'Could not complete mission.');
                btn.disabled = false;
                btn.textContent = 'Complete';
            }
        }
    }

    missionsList.addEventListener('click', handleMissionClick);
    sideQuestsList.addEventListener('click', handleMissionClick);

    // Handle weekly challenge actions
    challengesList.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-chg-action]');
        if (!btn) return;
        const id = btn.dataset.id;
        const action = btn.dataset.chgAction;
        const chg = state.challenges.find(c => c.id === id);
        if (!chg) return;

        if (action === 'delete') {
            if (!confirm(`Delete weekly challenge "${chg.title}"?`)) return;
            const { error } = await state.supabase.from('weekly_challenges').delete().eq('id', id).eq('user_id', state.user.id);
            if (error) return showAlert(error.message);
            showToast('Challenge deleted');
            await loadAllData();
        } else if (action === 'inc' || action === 'dec') {
            const next = Math.max(0, Math.min(chg.target_count, chg.current_count + (action === 'inc' ? 1 : -1)));
            const { error } = await state.supabase.from('weekly_challenges').update({ current_count: next }).eq('id', id).eq('user_id', state.user.id);
            if (error) return showAlert(error.message);
            await loadAllData();
        } else if (action === 'complete') {
            btn.disabled = true;
            btn.textContent = '...';
            const { data, error } = await state.supabase.rpc('complete_weekly_challenge', { p_challenge_id: id });
            if (error) {
                btn.disabled = false;
                btn.textContent = 'Claim 100 XP';
                return showAlert(error.message);
            }
            const xp = (data && data.xp_awarded) || 100;
            showToast(`Weekly Challenge complete! +${xp} XP!`);
            await loadAllData();
        }
    });

    // Save Mission form
    missionForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const saveBtn = document.getElementById('saveMissionBtn');
        saveBtn.disabled = true;

        const id = document.getElementById('missionId').value;
        const dueRaw = document.getElementById('missionDue').value;
        const payload = {
            user_id: state.user.id,
            title: document.getElementById('missionTitle').value.trim(),
            description: document.getElementById('missionDesc').value.trim(),
            mission_type: missionTypeEl.value,
            category: document.getElementById('missionCategory').value,
            priority: missionTypeEl.value === 'side_quest' ? 'low' : document.getElementById('missionPriority').value,
            due_at: dueRaw ? new Date(dueRaw).toISOString() : null
        };

        try {
            if (id) {
                const { error } = await state.supabase.from('missions').update(payload).eq('id', id).eq('user_id', state.user.id);
                if (error) throw error;
                showToast('Mission updated');
            } else {
                const { error } = await state.supabase.from('missions').insert(payload);
                if (error) throw error;
                showToast('Mission created');
            }
            closeMissionModal();
            await loadAllData();
        } catch (err) {
            showAlert(err.message || 'Could not save mission.');
        } finally {
            saveBtn.disabled = false;
        }
    });

    // Save Weekly Challenge form
    challengeForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('saveChallengeBtn');
        btn.disabled = true;

        const todayStr = getLocalDateStr();
        const endStr = document.getElementById('challengeEnds').value || getLocalDateStr(new Date(Date.now() + 6 * 86400000));
        const payload = {
            user_id: state.user.id,
            title: document.getElementById('challengeTitle').value.trim(),
            description: document.getElementById('challengeDesc').value.trim(),
            target_count: Math.max(1, parseInt(document.getElementById('challengeTarget').value, 10) || 1),
            starts_at: todayStr,
            ends_at: endStr
        };

        try {
            const { error } = await state.supabase.from('weekly_challenges').insert(payload);
            if (error) throw error;
            challengeModal.classList.remove('active');
            challengeForm.reset();
            showToast('Weekly challenge created');
            await loadAllData();
        } catch (err) {
            showAlert(err.message || 'Could not create challenge.');
        } finally {
            btn.disabled = false;
        }
    });

    // Buttons & Tabs wiring
    document.getElementById('quickAddBtn').addEventListener('click', () => openMissionModal(null, 'daily'));
    document.getElementById('addCustomSideQuestBtn').addEventListener('click', () => openMissionModal(null, 'side_quest'));
    document.getElementById('recoveryQuickBtn').addEventListener('click', () => quickAddSideQuest('Review your schedule'));
    document.getElementById('closeMissionModal').addEventListener('click', closeMissionModal);
    missionModal.addEventListener('click', (e) => { if (e.target === missionModal) closeMissionModal(); });

    document.getElementById('newChallengeBtn').addEventListener('click', () => {
        const defaultEnd = getLocalDateStr(new Date(Date.now() + 6 * 86400000));
        document.getElementById('challengeEnds').value = defaultEnd;
        challengeModal.classList.add('active');
    });
    document.getElementById('closeChallengeModal').addEventListener('click', () => challengeModal.classList.remove('active'));
    challengeModal.addEventListener('click', (e) => { if (e.target === challengeModal) challengeModal.classList.remove('active'); });

    document.querySelectorAll('.dq-tab-btn').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.dq-tab-btn').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            const target = tab.dataset.tab;
            document.getElementById('panelMissions').style.display = target === 'missions' ? 'block' : 'none';
            document.getElementById('panelSidequests').style.display = target === 'sidequests' ? 'block' : 'none';
            document.getElementById('panelChallenges').style.display = target === 'challenges' ? 'block' : 'none';
            document.getElementById('panelAchievements').style.display = target === 'achievements' ? 'block' : 'none';
        });
    });

    ['missionSearch', 'filterStatus', 'filterCategory', 'filterPriority'].forEach(id => {
        const el = document.getElementById(id);
        el.addEventListener(id === 'missionSearch' ? 'input' : 'change', renderMissions);
    });

    // Initial load
    await loadAllData();
});
