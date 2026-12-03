// Fills the pending access-request count on the Users tab of every admin page.
window.refreshAdminTabCount = async function () {
    const el = document.querySelector('[data-access-count]');
    if (!el) return;
    try {
        const res = await fetch('/api/admin/access-requests');
        if (!res.ok) return;
        const data = await res.json();
        const n = (data.pending || []).length;
        el.textContent = n;
        el.hidden = n === 0;
    } catch { /* the tab just shows no count */ }
};
document.addEventListener('DOMContentLoaded', () => window.refreshAdminTabCount());
