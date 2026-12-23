import { $ } from './dom.js';

export function initTabs(onChange) {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panel = tab => $(tab.getAttribute('aria-controls'));
  const name = tab => tab.id.slice('tab-'.length);

  function activate(tab) {
    onChange();
    for (const item of tabs) {
      const active = item === tab;
      item.setAttribute('aria-selected', String(active));
      item.tabIndex = active ? 0 : -1;
      panel(item).hidden = !active;
    }
  }

  function openTab(id, focusPanel = false) {
    const tab = $('tab-' + id);
    const hash = '#' + id;
    if (location.hash !== hash) history.pushState(null, '', hash);
    activate(tab);
    window.scrollTo(0, 0);
    if (focusPanel) panel(tab).focus({ preventScroll: true });
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => openTab(name(tab)));
    tab.addEventListener('keydown', event => {
      const next = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (next == null) return;
      event.preventDefault();
      tabs[next].focus();
      openTab(name(tabs[next]));
    });
  });

  function restore() {
    const tab = tabs.find(item => name(item) === location.hash.slice(1)) || tabs[0];
    const focusHidden = document.activeElement.closest('[role="tabpanel"]');
    activate(tab);
    if (focusHidden?.hidden) tab.focus({ preventScroll: true });
  }
  window.addEventListener('hashchange', restore);
  restore();
  return openTab;
}
