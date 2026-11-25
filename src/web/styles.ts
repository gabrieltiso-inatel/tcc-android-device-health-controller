export const webStyles = `
:root {
  color-scheme: light;
  --ink: #172033;
  --muted: #536178;
  --blue: #255fdb;
  --line: #dce3ee;
  --background: #f5f7fb;
}

* {
  box-sizing: border-box;
}

html {
  scroll-padding-top: 20px;
}

body {
  margin: 0;
  background: var(--background);
  color: var(--ink);
  font-family: system-ui,-apple-system,sans-serif;
  line-height: 1.5;
}

main {
  max-width: 1160px;
  margin: auto;
  padding: 24px;
}

a {
  color: var(--blue);
  text-decoration: none;
}

a:hover {
  text-decoration: underline;
}

a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible {
  outline: 3px solid #789ef0;
  outline-offset: 3px;
}

[hidden] {
  display: none !important;
}

.app-bar {
  display: flex;
  align-items: center;
  gap: 16px;
  padding-bottom: 24px;
  margin-bottom: 28px;
  border-bottom: 1px solid var(--line);
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 750;
  color: var(--ink);
  margin-right: auto;
}

.brand-mark {
  display: grid;
  place-items: center;
  background: var(--blue);
  color: white;
  width: 36px;
  height: 36px;
  border-radius: 11px;
  font-size: .8rem;
}

.page-header,.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.page-header {
  margin: 20px 0;
}

.eyebrow {
  color: var(--blue);
  text-transform: uppercase;
  font-weight: 750;
  font-size: .7rem;
  letter-spacing: .12em;
  margin: 0 0 6px;
}

h1 {
  font-size: clamp(1.8rem,4vw,2.4rem);
  letter-spacing: -.04em;
  margin: 0 0 6px;
}

h2 {
  font-size: 1.1rem;
  margin: 0 0 12px;
  letter-spacing: -.02em;
}

p {
  margin: 8px 0 14px;
}

.hint,.subtext {
  color: var(--muted);
  font-size: .86rem;
}

.subtext {
  display: block;
  margin-top: 4px;
  overflow-wrap: anywhere;
}

.device-link {
  font-weight: 700;
}

.back-link {
  font-size: .88rem;
}

.section-nav {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin: 22px 0;
}

.section-nav a {
  padding: 8px 14px;
  border-radius: 9px;
  background: white;
  border: 1px solid var(--line);
  font-size: .85rem;
  font-weight: 650;
}

.dashboard-grid {
  display: grid;
  grid-template-columns: repeat(2,minmax(0,1fr));
  gap: 20px;
}

.card {
  min-width: 0;
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 24px;
  background: white;
  box-shadow: 0 4px 18px #18334a05;
}

.wide {
  grid-column: 1/-1;
}

.metric {
  font-size: 2.6rem;
  letter-spacing: -.05em;
  font-weight: 720;
  margin: 12px 0 0;
}

.metric span {
  font-size: 1rem;
  letter-spacing: 0;
  color: var(--muted);
  margin-left: 8px;
}

.metric.compact {
  font-size: 2rem;
}

dl {
  display: flex;
  gap: 28px;
  flex-wrap: wrap;
}

dt {
  font-size: .78rem;
  color: var(--muted);
}

dd {
  margin: 3px 0;
  font-size: .92rem;
}

progress {
  display: block;
  width: 100%;
  height: 10px;
  accent-color: var(--blue);
  border: 0;
  border-radius: 20px;
  overflow: hidden;
}

progress::-webkit-progress-bar {
  background: #edf1f7;
}

progress::-webkit-progress-value {
  background: var(--blue);
}

button {
  font: inherit;
  font-size: .84rem;
  font-weight: 650;
  border: 1px solid transparent;
  border-radius: 9px;
  padding: 10px 15px;
  background: var(--blue);
  color: white;
  cursor: pointer;
  min-height: 42px;
}

button:hover {
  filter: brightness(.96);
}

button.secondary {
  background: #fff;
  color: var(--blue);
  border-color: #cbd8f1;
}

button.danger {
  background: #fff6f5;
  color: #a33027;
  border-color: #f0d1ce;
}

button:disabled {
  opacity: .55;
  cursor: default;
}

.status-pill,.count-pill,.source-label {
  display: inline-flex;
  align-items: center;
  padding: 5px 10px;
  border-radius: 999px;
  background: #edf1f7;
  color: var(--muted);
  font-size: .75rem;
  font-weight: 650;
  white-space: nowrap;
}

.status-pill.online,.status-pill.completed {
  background: #e5f6ed;
  color: #17633a;
}

.status-pill.pending,.status-pill.delivered,.status-pill.awaiting_approval {
  background: #fff3d6;
  color: #785300;
}

.status-pill.failed,.status-pill.expired {
  background: #fde9e7;
  color: #9a2c22;
}

.status-pill.stale,.status-pill.cancelled {
  background: #edf1f7;
  color: #536178;
}

.source-list {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin: 14px 0;
}

.source-label {
  font-weight: 500;
}

table {
  border-collapse: collapse;
  width: 100%;
  font-size: .9rem;
  table-layout: fixed;
}

th,td {
  text-align: left;
  padding: 16px 10px;
  border-bottom: 1px solid #e7ecf3;
  overflow-wrap: anywhere;
}

th {
  font-size: .7rem;
  text-transform: uppercase;
  letter-spacing: .07em;
  color: var(--muted);
  font-weight: 650;
}

th:first-child {
  width: 38%;
}

tbody tr:last-child td {
  border-bottom: 0;
}

tbody tr:hover {
  background: #fafbfe;
}

.list-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin: 18px 0;
}

.list-toolbar label {
  font-size: .8rem;
  color: var(--muted);
}

input,select {
  font: inherit;
  font-size: .87rem;
  padding: 10px 12px;
  border: 1px solid #cbd5e4;
  border-radius: 9px;
  background: white;
  color: var(--ink);
  max-width: 100%;
}

select {
  margin-left: 6px;
}

input {
  width: 280px;
}

.pagination {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 14px;
  border-top: 1px solid #e7ecf3;
  padding-top: 16px;
  margin-top: 12px;
}

.history-list,.pending-list {
  padding: 0;
  margin: 0;
  list-style: none;
}

.history-list li {
  border-bottom: 1px solid #e7ecf3;
  padding: 18px 0;
}

.history-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.history-list p {
  margin: 6px 0 0;
}

.target-name {
  font-weight: 600;
}

.pending-list li {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  padding: 12px 0;
  border-bottom: 1px solid #e7ecf3;
}

.empty-state {
  padding: 20px 0;
  color: var(--muted);
}

.empty-state strong {
  color: var(--ink);
  font-weight: 600;
}

.notice {
  background: #eaf0ff;
  color: #183d8b;
  border: 1px solid #cad8f8;
  border-radius: 12px;
  padding: 14px 18px;
  font-size: .9rem;
}

.notice.error {
  background: #fff0ee;
  color: #9a2c22;
  border-color: #f0d1ce;
}

.pairing-card {
  margin-bottom: 24px;
}

.pairing-code {
  font-variant-numeric: tabular-nums;
  font-size: 2.4rem;
  letter-spacing: .2em;
  font-weight: 750;
  margin: 8px 0;
}

footer {
  margin-top: 28px;
  padding: 14px 0;
}

@media(max-width:680px) {
  main {
    padding: 16px;
  }
  .dashboard-grid {
    grid-template-columns: 1fr;
    gap: 16px;
  }
  .wide {
    grid-column: auto;
  }
  .card {
    padding: 18px;
    border-radius: 14px;
  }
  .page-header,.section-heading {
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 10px;
  }
  .app-bar {
    gap: 10px;
    margin-bottom: 20px;
  }
  .app-bar>.hint {
    display: none;
  }
  .section-nav {
    gap: 6px;
  }
  .section-nav a {
    padding: 7px 10px;
  }
  table,tbody,tr,td {
    display: block;
    width: 100%;
  }
  thead {
    display: none;
  }
  tbody tr {
    padding: 12px 0;
    border-bottom: 1px solid #e7ecf3;
  }
  td {
    border: 0;
    padding: 5px 0;
    display: grid;
    grid-template-columns: 90px minmax(0,1fr);
    gap: 10px;
  }
  td:before {
    content: attr(data-label);
    font-size: .75rem;
    color: var(--muted);
    padding-top: 3px;
  }
  td .subtext {
    grid-column: 2;
  }
  td strong,td a,td button,td span,td time {
    min-width: 0;
    justify-self: start;
  }
  .history-title {
    align-items: flex-start;
  }
  .history-title strong {
    font-size: .9rem;
  }
  .pagination {
    justify-content: space-between;
    gap: 6px;
  }
  .pagination button {
    padding: 8px 10px;
  }
  .list-toolbar {
    gap: 8px;
  }
  input {
    width: 100%;
  }
  .metric {
    font-size: 2.3rem;
  }
}

`;
