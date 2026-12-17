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
// turbo:load comes after the first load and after every Turbo page change (a Users tab is new each time).
document.addEventListener('turbo:load', () => window.refreshAdminTabCount());
