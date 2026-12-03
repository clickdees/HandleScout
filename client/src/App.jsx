import React, { useEffect, useMemo, useRef, useState } from 'react';

const FILTERS = [
  { id: 'all', label: 'All results' },
  { id: 'available', label: 'Available' },
  { id: 'taken', label: 'Taken' },
  { id: 'manual', label: 'Needs review' },
  { id: 'other', label: 'Other' }
];

const NAME_PREFIXES = [
  'The', 'My', 'Your', 'Top', 'Best', 'Pro', 'Super', 'Ultra', 'Mega', 'Epic', 'Prime', 'Elite', 'Global',
  'Next', 'First', 'One', 'New', 'True', 'Digital', 'Smart', 'Bright', 'Clear', 'Free', 'Future', 'Grand',
  'High', 'Hyper', 'Main', 'Major', 'Master', 'Modern', 'Perfect', 'Power', 'Pure', 'Royal', 'Safe', 'Solid',
  'Sound', 'Sure', 'Total', 'Trendy', 'Trusted', 'Unique', 'Ultimate', 'Universal', 'Vital', 'Vivid', 'Wide',
  'Zenith', 'All', 'Alpha', 'Beta', 'Central', 'Dynamic', 'Efficient', 'Essential', 'Expert', 'Key', 'Leading'
];

const NAME_SUFFIXES = [
  'TV', 'Central', 'Hub', 'Zone', 'Life', 'Daily', 'Vibes', 'Nation', 'Society', 'Network', 'Media', 'World',
  'Stream', 'Broadcast', 'Channel', 'Studio', 'Show', 'Station', 'Buzz', 'Pulse', 'Arena', 'Empire', 'Junction',
  'Spot', 'Base', 'Field', 'Path', 'Circle', 'Point', 'Front', 'Realm', 'Sphere', 'Core', 'Drive', 'Edge',
  'Space', 'Link', 'Cast', 'Blend', 'Spectrum', 'Cove', 'Tower', 'Domain', 'Forge', 'Gate', 'Nexus', 'Portal',
  'Source', 'Vista', 'Wave', 'Grid', 'Matrix', 'Beacon', 'Galaxy', 'Verse', 'Horizon', 'Frontier', 'Rise'
];

const statusMeta = {
  TAKEN: { label: 'Taken', className: 'taken', icon: '●' },
  AVAILABLE_CONFIRMED: { label: 'Available · confirmed', className: 'available', icon: '✓' },
  NOT_FOUND_UNCONFIRMED: { label: 'Not found · unconfirmed', className: 'unknown', icon: '?' },
  MANUAL_REQUIRED: { label: 'Needs browser review', className: 'manual', icon: '↗' },
  UNKNOWN: { label: 'Unclear', className: 'unknown', icon: '?' },
  RATE_LIMITED: { label: 'Rate limited', className: 'warning', icon: 'Ⅱ' },
  ACCESS_DENIED: { label: 'Access denied', className: 'error', icon: '!' },
  ERROR: { label: 'Error', className: 'error', icon: '!' },
  UNSUPPORTED: { label: 'Unsupported', className: 'muted', icon: '–' },
  INVALID: { label: 'Invalid username', className: 'error', icon: '!' },
  PENDING: { label: 'Queued', className: 'muted', icon: '…' },
  CHECKING: { label: 'Checking', className: 'checking', icon: '◌' },
  CANCELLED: { label: 'Cancelled', className: 'muted', icon: '×' }
};

function StatusBadge({ status }) {
  const meta = statusMeta[status] || statusMeta.UNKNOWN;
  return <span className={`status-badge ${meta.className}`}><span aria-hidden="true">{meta.icon}</span>{meta.label}</span>;
}

function countsFor(batch) {
  const checks = batch?.results?.flatMap((row) => row.checks) || [];
  return {
    total: checks.length,
    available: checks.filter((c) => c.status === 'AVAILABLE_CONFIRMED').length,
    taken: checks.filter((c) => c.status === 'TAKEN').length,
    manual: checks.filter((c) => ['MANUAL_REQUIRED', 'NOT_FOUND_UNCONFIRMED'].includes(c.status)).length,
    other: checks.filter((c) => !['AVAILABLE_CONFIRMED', 'TAKEN', 'MANUAL_REQUIRED', 'NOT_FOUND_UNCONFIRMED'].includes(c.status)).length
  };
}

function App() {
  const [platforms, setPlatforms] = useState([]);
  const [maxUsernames, setMaxUsernames] = useState(20);
  const [selected, setSelected] = useState([]);
  const [query, setQuery] = useState('');
  const [usernames, setUsernames] = useState('');
  const [ideaKeyword, setIdeaKeyword] = useState('');
  const [ideaCount, setIdeaCount] = useState(12);
  const [ideaStyles, setIdeaStyles] = useState({ prefix: true, suffix: true, combined: true });
  const [generatedIdeas, setGeneratedIdeas] = useState([]);
  const [reuseHistory, setReuseHistory] = useState(true);
  const [promptMessage, setPromptMessage] = useState('');
  const [batch, setBatch] = useState(null);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [browserMessage, setBrowserMessage] = useState('');
  const eventSourceRef = useRef(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/platforms')
      .then((res) => {
        if (!res.ok) throw new Error('Could not connect to the local HandleScout server.');
        return res.json();
      })
      .then((data) => {
        if (!alive) return;
        setPlatforms(data.platforms || []);
        setSelected([]);
        setMaxUsernames(data.maxUsernames || 20);
      })
      .catch((err) => alive && setError(err.message));
    return () => { alive = false; };
  }, []);

  useEffect(() => () => eventSourceRef.current?.close(), []);

  const filteredPlatforms = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return platforms;
    return platforms.filter((p) => `${p.name} ${p.group}`.toLowerCase().includes(needle));
  }, [platforms, query]);

  const counts = useMemo(() => countsFor(batch), [batch]);
  const parsedNames = useMemo(() => usernames.split(/\r?\n/).map((v) => v.trim().replace(/^@/, '')).filter(Boolean), [usernames]);
  const uniqueNames = useMemo(() => [...new Set(parsedNames.map((v) => v.toLowerCase()))], [parsedNames]);
  const promptNames = useMemo(() => [...new Map(parsedNames.map((name) => [name.toLowerCase(), name])).values()], [parsedNames]);
  const chatGptPrompt = useMemo(() => {
    const lines = [
      'Help me brainstorm distinctive social media usernames and channel names.',
      ideaKeyword.trim() ? `Seed keyword: ${ideaKeyword.trim()}` : '',
      promptNames.length ? `Names I have already entered:\n${promptNames.map((name) => `- ${name}`).join('\n')}` : '',
      selected.length ? `Platforms I may use: ${platforms.filter((platform) => selected.includes(platform.id)).map((platform) => platform.name).join(', ')}` : '',
      'Create 30 fresh variations based on these inputs. Mix concise prefix and suffix ideas, keep them easy to spell and remember, avoid duplicates and special characters, and output one suggestion per line without claiming that any username is available.'
    ].filter(Boolean);
    return lines.join('\n\n');
  }, [ideaKeyword, promptNames, selected, platforms]);

  function togglePlatform(id) {
    setSelected((current) => current.includes(id) ? current.filter((v) => v !== id) : [...current, id]);
  }

  async function generateNameIdeas() {
    const keywords = [...new Set(ideaKeyword.split(',')
      .map((value) => value.trim().replace(/^@/, '').replace(/\s+/g, ''))
      .filter(Boolean))];
    if (!keywords.length) {
      setError('Enter one or more comma-separated keywords to generate name ideas.');
      return;
    }
    if (!ideaStyles.prefix && !ideaStyles.suffix && !ideaStyles.combined) {
      setError('Select at least one prefix or suffix style.');
      return;
    }
    setError('');
    const candidates = keywords.flatMap((keyword) => {
      const word = `${keyword.charAt(0).toUpperCase()}${keyword.slice(1)}`;
      return [
        ...(ideaStyles.combined ? NAME_PREFIXES.flatMap((prefix) => NAME_SUFFIXES.map((suffix) => ({ handle: `${prefix}${word}${suffix}`, tokens: [prefix, word, suffix] }))) : []),
        ...(ideaStyles.prefix ? NAME_PREFIXES.map((prefix) => ({ handle: `${prefix}${word}`, tokens: [prefix, word] })) : []),
        ...(ideaStyles.suffix ? NAME_SUFFIXES.map((suffix) => ({ handle: `${word}${suffix}`, tokens: [word, suffix] })) : [])
      ];
    }).filter((candidate) => candidate.handle.length <= 64);
    const unique = [...new Map(candidates.map((candidate) => [candidate.handle.toLowerCase(), candidate])).values()];
    for (let i = unique.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [unique[i], unique[j]] = [unique[j], unique[i]];
    }
    let estimateTakenProbability;
    try {
      ({ estimateTakenProbability } = await import('./name-estimator.js'));
    } catch {
      setError('The name estimator could not be loaded. Refresh the app and try again.');
      return;
    }
    setGeneratedIdeas(unique.slice(0, Math.max(1, Math.min(50, Number(ideaCount) || 12)))
      .map((candidate) => ({
        ...candidate,
        takenProbability: estimateTakenProbability(candidate.handle, candidate.tokens)
      })));
  }

  function addIdeasToList(ideas) {
    const newIdeas = ideas.map((idea) => typeof idea === 'string' ? idea : idea.handle)
      .filter((idea) => !uniqueNames.includes(idea.toLowerCase()));
    const remaining = Math.max(0, maxUsernames - uniqueNames.length);
    if (!remaining) {
      setError(`The check limit is ${maxUsernames} unique names. Remove a name before adding ideas.`);
      return;
    }
    const toAdd = newIdeas.slice(0, remaining);
    if (!toAdd.length) {
      setError('Those ideas are already in the username list.');
      return;
    }
    setError('');
    setUsernames((current) => `${current.trimEnd()}${current.trim() ? '\n' : ''}${toAdd.join('\n')}`);
  }

  async function copyChatGptPrompt() {
    try {
      await navigator.clipboard.writeText(chatGptPrompt);
      setPromptMessage('Prompt copied. Paste it into ChatGPT when you’re ready.');
    } catch {
      setPromptMessage('Clipboard access was unavailable. Select and copy the prompt text above.');
    }
  }

  async function startBatch(event) {
    event.preventDefault();
    setError('');
    setBrowserMessage('');
    if (!parsedNames.length) return setError('Add at least one username, with one username per line.');
    if (uniqueNames.length > maxUsernames) return setError(`This local starter supports up to ${maxUsernames} unique usernames per batch.`);
    if (!selected.length) return setError('Select at least one platform.');

    setLoading(true);
    try {
      const response = await fetch('/api/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usernames: parsedNames, platforms: selected, reuseHistory })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not start this batch.');
      setBatch(data);
      setFilter('all');
      eventSourceRef.current?.close();
      const stream = new EventSource(`/api/batches/${data.id}/events`);
      eventSourceRef.current = stream;
      stream.addEventListener('batch', (message) => {
        try {
          const next = JSON.parse(message.data);
          setBatch(next);
          if (['COMPLETED', 'CANCELLED', 'ERROR'].includes(next.state)) stream.close();
        } catch {
          setError('A live progress update could not be read. Refresh the page to reconnect.');
        }
      });
      stream.onerror = () => {
        // The batch remains available from the returned ID; the UI can reconnect by polling.
        stream.close();
      };
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function refreshBatch() {
    if (!batch?.id) return;
    try {
      const response = await fetch(`/api/batches/${batch.id}`);
      const data = await response.json();
      if (response.ok) setBatch(data);
    } catch {
      setError('Could not refresh batch results.');
    }
  }

  async function openProfile(username, platform) {
    setError('');
    const check = batch?.results.find((row) => row.username === username)?.checks.find((item) => item.platform === platform);
    const profileUrl = check?.profileUrl;
    if (!profileUrl) return setError('No profile link is available for this result.');

    let target;
    try {
      target = new URL(profileUrl);
      if (target.protocol !== 'https:') throw new Error('The profile link is not secure.');
    } catch (err) {
      return setError(err.message || 'The profile link is invalid.');
    }

    const reviewTab = window.open(target.href, '_blank');
    if (!reviewTab) {
      setBrowserMessage('Your browser blocked the new tab. Allow popups for HandleScout, then open the profile again.');
      return;
    }
    reviewTab.opener = null;
    setBrowserMessage('Profile opened in a new tab in your regular browser. Review it there, then record your result below.');
    try {
      const response = await fetch(`/api/batches/${batch.id}/open-profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, platform })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not open the profile.');
      setBatch(data.batch);
    } catch (err) {
      setError(err.message);
    }
  }

  async function confirmResult(username, platform, choice) {
    setError('');
    try {
      const response = await fetch(`/api/batches/${batch.id}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, platform, choice })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save your confirmation.');
      setBatch(data);
    } catch (err) {
      setError(err.message);
    }
  }

  function exportCsv() {
    if (!batch) return;
    const rows = [['username', 'platform', 'status', 'method', 'checked_at', 'profile_url', 'message']];
    for (const item of batch.results) {
      for (const check of item.checks) {
        rows.push([
          item.username,
          check.platform,
          check.status,
          check.confirmedByUser ? 'user-confirmed' : check.mode,
          check.checkedAt || '',
          check.profileUrl || '',
          check.message || ''
        ]);
      }
    }
    const csv = rows.map((row) => row.map((value) => {
      let text = String(value ?? '');
      // Prevent spreadsheet formula injection when CSVs are opened in Excel or similar tools.
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return `"${text.replaceAll('"', '""')}"`;
    }).join(',')).join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `handlescout-${batch.id.slice(0, 8)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function cancelBatch() {
    if (!batch?.id) return;
    try {
      const response = await fetch(`/api/batches/${batch.id}/cancel`, { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not cancel batch.');
      setBatch(data);
      eventSourceRef.current?.close();
    } catch (err) {
      setError(err.message);
    }
  }

  function visibleRows() {
    if (!batch) return [];
    return batch.results.map((row) => ({
      ...row,
      checks: row.checks.filter((check) => {
        if (filter === 'all') return true;
        if (filter === 'available') return check.status === 'AVAILABLE_CONFIRMED';
        if (filter === 'taken') return check.status === 'TAKEN';
        if (filter === 'manual') return ['MANUAL_REQUIRED', 'NOT_FOUND_UNCONFIRMED'].includes(check.status);
        return !['AVAILABLE_CONFIRMED', 'TAKEN', 'MANUAL_REQUIRED'].includes(check.status);
      })
    })).filter((row) => row.checks.length);
  }

  const progress = batch?.progress || { completed: 0, total: 0, percent: 0 };
  const running = batch && ['RUNNING'].includes(batch.state);

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="HandleScout home">
          <span className="brand-mark">@</span>
          <span>Handle<span className="brand-scout">Scout</span></span>
        </a>
        <div className="topbar-right">
          <span className="local-pill"><span className="local-dot" />Runs on this computer</span>
          <button className="icon-button" type="button" title="Refresh batch" onClick={refreshBatch} disabled={!batch}>↻</button>
        </div>
      </header>

      <main id="top" className="main-content">
        <nav className="stepper" aria-label="HandleScout workflow">
          <div className="step done"><span className="step-number">✓</span><span><b>Channel pitch</b><small>Describe your idea</small></span></div>
          <span className="step-line active-line" />
          <div className="step active"><span className="step-number">2</span><span><b>Names & socials</b><small>Check your handles</small></span></div>
          <span className="step-line" />
          <div className="step upcoming"><span className="step-number">3</span><span><b>Domain finder</b><small>Coming next</small></span></div>
        </nav>

        <section className="intro">
          <div className="eyebrow"><span className="eyebrow-line" />CREATOR NAME WORKSPACE</div>
          <h1>Find your name<br /><span>across the web.</span></h1>
          <p>Check a username across your selected platforms. HandleScout checks profiles in sequence and opens only uncertain results for browser review.</p>
        </section>

        <form className="workspace-card" onSubmit={startBatch}>
          <div className="section-heading">
            <div>
              <span className="section-kicker">01 / YOUR NAMES</span>
              <h2>Which usernames should we check?</h2>
            </div>
            <span className="soft-tag">{uniqueNames.length} unique {uniqueNames.length === 1 ? 'name' : 'names'}</span>
          </div>
          <label className="field-label" htmlFor="username-list">USERNAME LIST <span>One username per line</span></label>
          <textarea
            id="username-list"
            className="username-input"
            rows={5}
            value={usernames}
            onChange={(e) => setUsernames(e.target.value)}
            placeholder={'cremacraft\ncremacraftofficial\ngetcremacraft'}
            spellCheck="false"
          />
          <div className="input-footer"><span>Enter names with or without @. Duplicates are removed automatically.</span><span>{uniqueNames.length}/{maxUsernames}</span></div>

          <details className="name-tools">
            <summary className="name-tool-summary"><b>Need more ideas?</b><span>Enter comma-separated keywords and choose how to combine them.</span></summary>
            <div className="idea-controls">
              <label className="idea-keyword">Keyword
                <input value={ideaKeyword} onChange={(event) => setIdeaKeyword(event.target.value)} placeholder="e.g. crema, craft, studio" maxLength={180} />
              </label>
              <label className="idea-count">Ideas
                <input type="number" value={ideaCount} onChange={(event) => setIdeaCount(event.target.value)} min="1" max="50" />
              </label>
              <button type="button" className="outline-button" onClick={generateNameIdeas}>Generate ideas</button>
            </div>
            <div className="idea-styles" aria-label="Name idea styles">
              <label><input type="checkbox" checked={ideaStyles.prefix} onChange={(event) => setIdeaStyles((current) => ({ ...current, prefix: event.target.checked }))} /> Prefix + keyword</label>
              <label><input type="checkbox" checked={ideaStyles.suffix} onChange={(event) => setIdeaStyles((current) => ({ ...current, suffix: event.target.checked }))} /> Keyword + suffix</label>
              <label><input type="checkbox" checked={ideaStyles.combined} onChange={(event) => setIdeaStyles((current) => ({ ...current, combined: event.target.checked }))} /> Prefix + keyword + suffix</label>
            </div>
            {generatedIdeas.length > 0 && (
              <div className="idea-results">
                <div className="idea-results-head">
                  <span>{generatedIdeas.length} ideas · click one to add it</span>
                  <button type="button" className="text-button" onClick={() => addIdeasToList(generatedIdeas)}>Add all that fit</button>
                </div>
                <p className="idea-estimate-note">Estimated taken percentage is a rough guessability model, not a live availability check. It assumes a large platform with 1 billion users.</p>
                <div className="idea-chips">
                  {generatedIdeas.map((idea) => <button type="button" key={idea.handle} title="Heuristic estimate only; check the selected platforms for real results." onClick={() => addIdeasToList([idea])}>+ {idea.handle}<span>{idea.takenProbability}% estimated taken</span></button>)}
                </div>
              </div>
            )}
            <details className="chatgpt-prompt">
              <summary>Make a ChatGPT prompt from my inputs</summary>
              <textarea aria-label="ChatGPT naming prompt" rows={5} readOnly value={chatGptPrompt} />
              <button type="button" className="text-button" onClick={copyChatGptPrompt}>Copy prompt</button>
              {promptMessage && <span className="prompt-message" role="status">{promptMessage}</span>}
            </details>
          </details>

          <label className="history-option">
            <input type="checkbox" checked={reuseHistory} onChange={(event) => setReuseHistory(event.target.checked)} />
            <span><b>Reuse saved checks</b><small>Previously checked names are loaded from local history. Uncheck to run fresh checks.</small></span>
          </label>

          <div className="section-heading platform-heading">
            <div>
              <span className="section-kicker">02 / PLATFORMS</span>
              <h2>Where should we look?</h2>
              <p>Select the platforms you want to check. None are selected by default.</p>
            </div>
            <div className="selection-actions">
              <button type="button" className="text-button" onClick={() => setSelected(platforms.map((p) => p.id))}>Select all</button>
              <span className="action-separator">·</span>
              <button type="button" className="text-button" onClick={() => setSelected([])}>Clear</button>
            </div>
          </div>

          <div className="platform-tools">
            <label className="search-box">
              <span aria-hidden="true">⌕</span>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search platforms" aria-label="Search platforms" />
            </label>
            <span className="selected-count">{selected.length} selected</span>
          </div>

          <div className="platform-grid">
            {filteredPlatforms.map((platform) => {
              const isSelected = selected.includes(platform.id);
              return (
                <label key={platform.id} className={`platform-option ${isSelected ? 'selected' : ''}`}>
                  <input type="checkbox" checked={isSelected} onChange={() => togglePlatform(platform.id)} />
                  <span className={`platform-logo platform-${platform.id}`}>{platform.short}</span>
                  <span className="platform-copy"><b>{platform.name}</b><small>Automatic check with browser fallback</small></span>
                  <span className={`checkbox-mark ${isSelected ? 'checked' : ''}`}>{isSelected ? '✓' : ''}</span>
                </label>
              );
            })}
            {!filteredPlatforms.length && <div className="no-platforms">No platforms match “{query}”.</div>}
          </div>

          <div className="mode-note">
            <span className="note-icon">i</span>
            <p><b>How checking works:</b> HandleScout checks profiles one at a time. Clear profile matches are marked taken; missing or uncertain results are sent to browser review. A missing profile never confirms availability.</p>
          </div>

          {error && <div className="alert error-alert" role="alert">{error}</div>}
          <div className="form-actions">
            <span className="privacy-note"><span className="lock-icon">▣</span> History stays local; checks contact selected platforms.</span>
            <button className="primary-button" type="submit" disabled={loading || !platforms.length}>
              {loading ? <><span className="button-spinner" /> Starting…</> : <>Check selected platforms <span>→</span></>}
            </button>
          </div>
        </form>

        {batch && (
          <section className="results-section" aria-live="polite">
            <div className="results-header">
              <div>
                <span className="section-kicker">03 / RESULTS</span>
                <h2>Your username report</h2>
                <p>{batch.usernames.length} names · {batch.platforms.length} platforms · {counts.total} checks</p>
              </div>
              <div className="batch-state"><span className={`state-dot ${batch.state.toLowerCase()}`} />{stateLabel(batch.state)}</div>
            </div>

            <div className="progress-card">
              <div className="progress-top"><b>Check progress</b><span>{progress.completed} of {progress.total} checks returned</span></div>
              <div className="progress-track"><div className="progress-fill" style={{ width: `${progress.percent}%` }} /></div>
              <div className="stat-grid">
                <div><b className="green-text">{counts.available}</b><span>Available</span></div>
                <div><b>{counts.taken}</b><span>Taken</span></div>
                <div><b className="blue-text">{counts.manual}</b><span>Needs review</span></div>
                <div><b>{counts.other}</b><span>Other</span></div>
              </div>
            </div>

            {browserMessage && <div className="alert info-alert">{browserMessage}</div>}
            {error && <div className="alert error-alert" role="alert">{error}</div>}
            {batch.githubPause && <div className="alert warning-alert">GitHub checks paused until {new Date(batch.githubPause.until).toLocaleString()}. {batch.githubPause.reason}</div>}

            <div className="result-toolbar">
              <div className="filter-tabs" role="tablist" aria-label="Filter results">
                {FILTERS.map((item) => <button key={item.id} className={filter === item.id ? 'filter-tab active' : 'filter-tab'} type="button" onClick={() => setFilter(item.id)}>{item.label}{item.id === 'manual' && counts.manual > 0 ? <em>{counts.manual}</em> : null}</button>)}
              </div>
              <div className="result-actions">
                <button type="button" className="text-button" onClick={exportCsv}>Export CSV ↓</button>
                {running && <button type="button" className="text-button danger-text" onClick={cancelBatch}>Stop batch</button>}
                <button type="button" className="text-button" onClick={refreshBatch}>Refresh</button>
              </div>
            </div>

            <div className="result-list">
              {visibleRows().map((row) => (
                <article className="username-result" key={row.username}>
                  <div className="username-result-head">
                    <span className="handle-chip">@{row.username}</span>
                    <span className="row-progress">{row.checks.filter((c) => !['MANUAL_REQUIRED', 'PENDING', 'CHECKING'].includes(c.status)).length}/{row.checks.length} resolved</span>
                  </div>
                  <div className="check-list">
                    {row.checks.map((check) => {
                      const platform = platforms.find((p) => p.id === check.platform);
                      return (
                        <div className="check-row" key={check.platform}>
                          <div className="check-platform">
                            <span className={`platform-logo small platform-${check.platform}`}>{platform?.short || check.platform.slice(0, 2).toUpperCase()}</span>
                            <div><b>{platform?.name || check.platform}</b><small>{check.message || 'Awaiting result'}</small></div>
                          </div>
                          <div className="check-controls">
                            <StatusBadge status={check.status} />
                            {(check.status === 'MANUAL_REQUIRED' || check.status === 'NOT_FOUND_UNCONFIRMED') && (
                              <div className="manual-actions">
                                <button type="button" className="outline-button" onClick={() => openProfile(row.username, check.platform)}>Open in browser ↗</button>
                                {check.opened && <div className="confirm-actions">
                                  <span>After review:</span>
                                  <button type="button" onClick={() => confirmResult(row.username, check.platform, 'taken')}>Taken</button>
                                  <button type="button" onClick={() => confirmResult(row.username, check.platform, 'available')}>Available</button>
                                  <button type="button" onClick={() => confirmResult(row.username, check.platform, 'unclear')}>Unclear</button>
                                </div>}
                              </div>
                            )}
                            {check.status === 'NOT_FOUND_UNCONFIRMED' && <span className="check-footnote">Profile not found ≠ available</span>}
                            {check.status === 'RATE_LIMITED' && check.retryAt && <span className="check-footnote">Retry after {new Date(check.retryAt).toLocaleTimeString()}</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              ))}
              {!visibleRows().length && <div className="empty-state">No results match this filter yet.</div>}
            </div>
            <div className="results-footer"><span>Results are saved in memory while this local server is running. Confirmed profile matches are cached locally.</span><button type="button" className="text-button" onClick={() => { setBatch(null); setBrowserMessage(''); setFilter('all'); }}>Start a new batch</button></div>
          </section>
        )}

        <footer className="footer"><span>HandleScout · Personal local tool</span><span>Nothing is sent to a HandleScout cloud service.</span></footer>
      </main>
    </div>
  );
}

function stateLabel(state) {
  return ({ RUNNING: 'Checking', AWAITING_MANUAL: 'Waiting for your review', COMPLETED: 'Complete', CANCELLED: 'Stopped', ERROR: 'Error' })[state] || state;
}

export default App;
