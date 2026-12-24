(() => {
  const tabs = [...document.querySelectorAll('.tab')];
  const panels = tabs.map(t => document.getElementById(t.getAttribute('aria-controls')));
  function choose(i, focus) {
    tabs.forEach((t, n) => {
      t.setAttribute('aria-selected', String(i === n));
      t.tabIndex = i === n ? 0 : -1;
      panels[n].hidden = i !== n;
    });
    if (focus) tabs[i].focus();
  }
  function selectHash() {
    const index = panels.findIndex(p => '#' + p.id === location.hash);
    if (index !== -1) choose(index, false);
  }
  tabs.forEach((t, i) => {
    t.setAttribute('role', 'tab');
    panels[i].setAttribute('role', 'tabpanel');
    t.addEventListener('click', e => {
      e.preventDefault();
      choose(i, false);
      history.replaceState(null, '', t.getAttribute('href'));
    });
    t.addEventListener('keydown', e => {
      let next;
      if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') next = (i + tabs.length - 1) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      else return;
      e.preventDefault();
      choose(next, true);
      history.replaceState(null, '', tabs[next].getAttribute('href'));
    });
  });
  choose(0, false);
  selectHash();
  window.addEventListener('hashchange', selectHash);
})();
