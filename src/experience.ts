const searchable = 'onbeforematch' in HTMLElement.prototype
const milestones = Array.from(document.querySelectorAll<HTMLAnchorElement>('.career-chart a'), link => ({
  link,
  entry: document.getElementById(link.hash.slice(1))!,
}))

function selectRole(hash: string) {
  for (const { link, entry } of milestones) {
    if (link.hash === hash) {
      link.setAttribute('aria-current', 'location')
      entry.removeAttribute('hidden')
    } else {
      link.removeAttribute('aria-current')
      if (searchable) entry.setAttribute('hidden', 'until-found')
    }
  }
}

// Find in page can reveal a role without following a milestone link.
if (searchable) {
  document.getElementById('experience')!.dataset.searchable = ''
  for (const { link, entry } of milestones) {
    entry.addEventListener('beforematch', () => {
      selectRole(link.hash)
      window.history.replaceState(window.history.state, '', link.hash)
    })
  }
}
selectRole(window.location.hash)
window.addEventListener('hashchange', () => selectRole(window.location.hash))
